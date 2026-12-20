import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternatives, comebackFactor, legsNudge, lighten, quickVersion, recentPain } from '../js/coach.js';

const strength = (name, sets) => ({ name, key: name.toLowerCase(), kind: 'strength', sets, note: '' });

test('start lighter after a break', () => {
  assert.equal(comebackFactor(5), 1);
  assert.equal(comebackFactor(20), 0.9);
  assert.equal(comebackFactor(41), 0.8);
  const bench = strength('Bench press', [{ reps: 10, weight: 17.5, unit: 'kg', perSide: true }, { reps: 10, weight: 5, unit: 'kg' }, { reps: 13, weight: 19, unit: 'level' }]);
  assert.deepEqual(lighten(bench, 0.8).sets.map((s) => s.weight), [15, 3.75, 17]);
  assert.deepEqual(lighten(bench, 0.9).sets.map((s) => s.weight), [15, 5, 18]);
  assert.equal(lighten(bench, 1), bench);
});

test('quick version: 4 exercises, 3 sets, short warm-up', () => {
  const ex = [{ name: 'Bike', kind: 'cardio', cardio: { minutes: 16, km: 6.9 } },
    ...['A', 'B', 'C', 'D', 'E'].map((n) => strength(n, [{}, {}, {}, {}]))];
  const q = quickVersion(ex);
  assert.equal(q.length, 5);
  assert.equal(q[0].cardio.minutes, 5);
  assert.ok(q.slice(1).every((e) => e.sets.length === 3));
  assert.deepEqual(q.slice(1).map((e) => e.name), ['A', 'B', 'C', 'D']);
});

test('swaps: same muscles, joint-friendly first when notes mention pain', () => {
  const index = [{ key: 'bench press', name: 'Bench press', group: 'chest', count: 80 }, { key: 'incline dumbbell press', name: 'Incline Dumbbell press', group: 'chest', count: 50 }];
  const alts = alternatives({ key: 'bench press', kind: 'strength', name: 'Bench press' }, index, { pain: true });
  assert.ok(alts.every((a) => a.key !== 'bench press'));
  assert.equal(alts[0].easy, true);
  const calm = alternatives({ key: 'bench press', kind: 'strength', name: 'Bench press' }, index);
  assert.equal(calm[0].key, 'incline dumbbell press');
  const recent = [{ date: '2026-12-17', notes: ['Feeling pain in both wrists today'], exercises: [] }];
  assert.equal(recentPain(recent, '2026-12-20'), true);
  assert.equal(recentPain(recent, '2027-02-01'), false);
});

test('legs nudge', () => {
  const w = [{ date: '2026-12-17', exercises: [strength('Bench press', [{}, {}, {}])] }];
  assert.deepEqual(legsNudge(w, '2026-12-20'), { sets: 0, nudge: true });
  w.push({ date: '2026-12-18', exercises: [{ ...strength('Leg press', [{}, {}, {}]), key: 'leg press' }, { ...strength('Calf raise', [{}, {}, {}]), key: 'calf raise' }] });
  assert.equal(legsNudge(w, '2026-12-20').nudge, false);
});
