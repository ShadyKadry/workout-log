import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durationOf, exerciseKey, parseDateLine, parseExerciseLine, parseJournal } from '../js/parse.js';

test('date lines in English, German and numbers', () => {
  assert.equal(parseDateLine('17th December 2026:').date, '2026-12-17');
  assert.equal(parseDateLine('3rd June 2022').date, '2022-06-03');
  assert.equal(parseDateLine('9. Mai 2025:').date, '2025-05-09');
  assert.equal(parseDateLine('17.12.2026').date, '2026-12-17');
  assert.equal(parseDateLine('2026-12-17').date, '2026-12-17');
  assert.equal(parseDateLine('12th January:', '2025-12-28').date, '2026-01-12');
  assert.equal(parseDateLine('Bench press: 3x10 at 20kg'), null);
});

test('sets, reps and one weight per set', () => {
  const e = parseExerciseLine('Bench press: 2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side (slow ending)');
  assert.equal(e.key, 'bench press');
  assert.equal(e.note, 'slow ending');
  assert.deepEqual(e.sets.map((s) => [s.reps, s.weight, s.perSide]), [[13, 12.5, true], [13, 15, true], [10, 17.5, true]]);
});

test('"15x3" and "3 x 15" mean the same; "x 2" means both sides', () => {
  assert.equal(parseExerciseLine('Butterfly: 15x3 at 30kg').sets.length, 3);
  const r = parseExerciseLine('Rumpfrotation: 3 x 15 x 2 at 36kg (position setting 5)');
  assert.equal(r.key, 'torso rotation');
  assert.deepEqual(r.sets[0], { reps: 15, sides: 2, weight: 36, unit: 'kg' });
  assert.equal(r.note, '');
});

test('machine levels, bar only and "(twice, 2 sets)"', () => {
  const lvl = parseExerciseLine('Lat pulldowns (wide grip): 3x13 at (17, 18 and 19) (good)');
  assert.equal(lvl.key, 'lat pulldown (wide grip)');
  assert.deepEqual(lvl.sets.map((s) => `${s.weight}${s.unit}`), ['17level', '18level', '19level']);
  assert.equal(lvl.note, 'good');
  assert.equal(parseExerciseLine('Chest press: bar only, 3x15').sets[0].unit, 'bar');
  const twice = parseExerciseLine('Side raise: 4x12 at 7kg (twice, 2 sets), 8kg (twice, 2 sets)');
  assert.deepEqual(twice.sets.map((s) => s.weight), [7, 7, 8, 8]);
});

test('cardio and holds', () => {
  const bike = parseExerciseLine('Bike: 16 mins, 6.91km, 209 calories, avg bpm 143');
  assert.equal(bike.kind, 'cardio');
  assert.deepEqual(bike.cardio, { km: 6.91, minutes: 16, kcal: 209, bpm: 143 });
  const hang = parseExerciseLine('Hanging until failure – 3 set, 12 seconds each (good)');
  assert.equal(hang.kind, 'hold');
  assert.deepEqual(hang.sets, [{ seconds: 12 }, { seconds: 12 }, { seconds: 12 }]);
  assert.equal(parseExerciseLine('1 minute plank').sets[0].seconds, 60);
});

test('old names map to one exercise', () => {
  assert.equal(exerciseKey('Überkopf drücken'), 'shoulder press');
  assert.equal(exerciseKey('Rowing "machine 27"'), 'cable row');
  assert.equal(exerciseKey('Reverse butterfly'), 'reverse fly');
  assert.equal(exerciseKey('Butter fly'), 'chest fly');
  assert.equal(exerciseKey('Lat pulldown (close grip)'), 'lat pulldown (close grip)');
});

test('a whole journal: titles, notes, continued lines, duration', () => {
  const text = `Some heading before the first date

1st December 2026:

Back & Biceps (Pull)

Bike:
15 mins, 6km

Lat pulldown (close
grip): 3x12 at 40kg

Cable row: 1
x12 at 45kg

(About 75 minutes today)

Felt good.

3rd December 2026:
Chest and Triceps (push):
Bench press: 3x10 at 15kg per side`;
  const { workouts, skipped } = parseJournal(text);
  assert.equal(skipped, 1);
  assert.equal(workouts.length, 2);
  const [a, b] = workouts;
  assert.equal(a.title, 'Back & Biceps (Pull)');
  assert.equal(a.minutes, 75);
  assert.deepEqual(a.exercises.map((e) => e.key), ['bike', 'lat pulldown (close grip)', 'cable row']);
  assert.equal(a.exercises[0].cardio.km, 6);
  assert.equal(a.exercises[2].sets[0].reps, 12);
  assert.ok(a.notes.includes('Felt good.'));
  assert.equal(b.title, 'Chest and Triceps (push)');
});

test('durations in words', () => {
  assert.equal(durationOf('About 90 minutes today'), 90);
  assert.equal(durationOf('About an hour and a half'), 90);
  assert.equal(durationOf('About an hour and 15 mins'), 75);
  assert.equal(durationOf('nice'), null);
});
