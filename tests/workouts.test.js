import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJournal } from '../js/parse.js';
import { groupOf, typeOf } from '../js/exercises.js';
import {
  exerciseHistory, finishWorkout, journalDate, nextHint, planFrom, recordsIn, setsText, topSet, weekStreak, workoutText,
} from '../js/workouts.js';
import { applyImport, defaultState, planImport } from '../js/store.js';
import { aiMarkdown } from '../js/ai.js';
import { documentXmlToText } from '../js/docx.js';

const journal = `1st December 2026:
Back & Biceps (Pull)
Lat pulldown (wide grip): 3x12 at 40kg
Hammer curls: 3x12 at 10kg

3rd December 2026:
Chest and Triceps (push):
Bench press: 3x10 at 15kg per side
Triceps pushdown: 3x12 at (6, 7 and 8)

5th December 2026:
Back & Biceps (Pull)
Lat pulldown (wide grip): 3x12 at 40kg
Hammer curls: 3x12 at 10kg (felt my wrist a bit, some pain)

8th December 2026:
Chest and Triceps (push):
Bench press: 3x10 at 17.5kg per side`;
const ws = () => parseJournal(journal).workouts.map((w, i) => ({ ...w, id: `w${i}` }));

test('categories and kinds of day', () => {
  assert.equal(groupOf({ key: 'bench press' }), 'chest');
  assert.equal(groupOf({ key: 'lat pulldown (wide grip)' }), 'back');
  assert.equal(groupOf({ key: 'hammer curl' }), 'biceps');
  assert.equal(groupOf({ key: 'triceps pushdown' }), 'triceps');
  assert.equal(groupOf({ key: 'leg press' }), 'legs');
  assert.equal(groupOf({ key: 'bike', kind: 'cardio' }), 'cardio');
  const [a, b] = ws();
  assert.equal(typeOf(a), 'pull');
  assert.equal(typeOf(b), 'push');
  assert.equal(typeOf({ title: '', exercises: [{ key: 'bench press', kind: 'strength', sets: [{}, {}] }, { key: 'cable row', kind: 'strength', sets: [{}, {}] }] }), 'upper');
});

test('text export reads back the same', () => {
  assert.equal(journalDate('2026-12-01'), '1st December 2026');
  assert.equal(journalDate('2026-12-22'), '22nd December 2026');
  assert.equal(journalDate('2026-12-13'), '13th December 2026');
  assert.equal(setsText([{ reps: 13, weight: 12.5, unit: 'kg', perSide: true }, { reps: 13, weight: 15, unit: 'kg', perSide: true }, { reps: 10, weight: 17.5, unit: 'kg', perSide: true }]),
    '2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side');
  assert.equal(setsText([1, 2, 3].map((n) => ({ reps: 12, weight: 5 + n, unit: 'level' }))), '3x12 at (6, 7 and 8)');
  for (const w of ws()) {
    const text = workoutText({ ...w, edited: true });
    const back = parseJournal(text).workouts[0];
    assert.equal(back.date, w.date);
    assert.equal(back.title, w.title);
    assert.deepEqual(back.exercises.map((e) => e.sets), w.exercises.map((e) => e.sets));
  }
});

test('unchanged imports come back exactly as written', () => {
  const [a] = ws();
  assert.equal(workoutText(a).split('\n\n')[0], '1st December 2026:');
  assert.ok(workoutText(a).includes('Hammer curls: 3x12 at 10kg'));
});

test('top set, history, hints and records', () => {
  const all = ws();
  const bench = exerciseHistory(all, 'bench press');
  assert.equal(bench.length, 2);
  assert.deepEqual(topSet(bench[1].exercise).weight, 17.5);
  assert.equal(recordsIn(all, all[3])[0].kind, 'weight');
  assert.equal(recordsIn(all, all[2]).length, 0);
  assert.equal(nextHint(exerciseHistory(all, 'hammer curl')).kind, 'care');
  assert.equal(nextHint(exerciseHistory(all, 'lat pulldown (wide grip)')).kind, 'up');
});

test('weekly streak', () => {
  const day = (d) => ({ date: d, exercises: [] });
  const workouts = ['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09', '2026-12-11', '2026-12-14'].map(day);
  const w = weekStreak(workouts, '2026-12-16', 3);
  assert.equal(w.done, 1);
  assert.equal(w.current, 2);
  assert.equal(w.best, 2);
  assert.equal(w.left, 2);
});

test('finishing keeps only ticked sets', () => {
  const ex = planFrom(ws()[0].exercises[0]);
  ex.sets[0].done = true;
  ex.sets[1].done = true;
  const bike = { name: 'Bike', key: 'bike', kind: 'cardio', cardio: { minutes: 10 }, sets: [] };
  const w = finishWorkout({ id: 'x', date: '2026-12-19', exercises: [ex, bike, { ...planFrom(ws()[0].exercises[1]) }], note: 'tired' }, 50);
  assert.equal(w.exercises.length, 1);
  assert.equal(w.exercises[0].sets.length, 2);
  assert.ok(!('done' in w.exercises[0].sets[0]));
  assert.equal(w.type, 'pull');
  assert.deepEqual(w.notes, ['tired']);
});

test('importing again updates note days and keeps app days', () => {
  const state = defaultState();
  applyImport(state, planImport(state, journal));
  assert.equal(state.workouts.length, 4);
  state.workouts.find((w) => w.date === '2026-12-08').source = 'app';
  const plan = planImport(state, journal);
  assert.equal(plan.added, 0);
  assert.equal(plan.replaced, 3);
  assert.equal(plan.kept, 1);
  applyImport(state, plan);
  assert.equal(state.workouts.length, 4);
  assert.equal(state.workouts.filter((w) => w.source === 'app').length, 1);
});

test('AI export has the summary and every workout', () => {
  const state = defaultState();
  state.workouts = ws();
  const md = aiMarkdown(state, '2026-12-19');
  assert.match(md, /4 workouts from 2026-12-01 to 2026-12-08/);
  assert.match(md, /\| Bench press \| Chest \| 2 \|/);
  assert.match(md, /8th December 2026:/);
});

test('docx text: paragraphs, tabs, entities', () => {
  const xml = '<w:body><w:p><w:r><w:t>17th December 2026:</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Bench &amp; press: </w:t></w:r><w:r><w:t>3x10</w:t></w:r></w:p><wp:posOffset>-2400300</wp:posOffset></w:body>';
  assert.equal(documentXmlToText(xml), '17th December 2026:\nBench & press: 3x10\n');
});

test('fileText: a .docx without its ending is still read as Word; plain text stays text', async () => {
  const { fileText } = await import('../js/docx.js');
  const enc = new TextEncoder();
  const name = enc.encode('word/document.xml');
  const data = enc.encode('<w:document><w:body><w:p><w:r><w:t>Squat 3x5 60kg</w:t></w:r></w:p></w:body></w:document>');
  const local = new Uint8Array(30 + name.length + data.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true);
  local.set(name, 30); local.set(data, 30 + name.length);
  const central = new Uint8Array(46 + name.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true);
  central.set(name, 46);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true); ev.setUint32(12, central.length, true); ev.setUint32(16, local.length, true);
  const zip = new File([local, central, end], 'journal');
  assert.equal((await fileText(zip)).trim(), 'Squat 3x5 60kg');
  assert.equal(await fileText(new File(['Bench 3x8 40kg'], 'notes')), 'Bench 3x8 40kg');
});
