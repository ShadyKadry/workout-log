import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trainerReport, trainerPrompt } from '../js/trainer.js';

// Made-up workouts only.
const ex = (name, key, group, weight, reps, note = '') => ({ name, key, kind: 'strength', group, note, sets: [1, 2, 3].map(() => ({ weight, reps, unit: 'kg' })) });
const w = (date, exercises, notes = []) => ({ id: date, date, title: 'Test', type: 'push', exercises, notes });
const days = ['2026-09-20', '2026-10-04', '2026-10-18', '2026-11-01', '2026-11-25', '2026-12-02', '2026-12-09', '2026-12-16'];
const bench = (i) => ex('Bench Press', 'bench press', 'chest', i < 4 ? 50 : 55, 10);
const curl = () => ex('Curl', 'curl', 'biceps', 12, 10);
const workouts = days.map((d, i) => w(d, [bench(i), curl()]));

test('trends: up, plateau; balance and consistency', () => {
  const r = trainerReport(workouts, '2026-12-20', 3);
  const b = r.trends.find((x) => x.name === 'Bench Press');
  assert.equal(b.status, 'up');
  assert.ok(b.change > 9 && b.change < 11);
  assert.equal(r.trends.find((x) => x.name === 'Curl').status, 'plateau');
  assert.equal(r.consistency.recent, 0.6); // 5 workouts in 8 weeks
  assert.ok(r.weaknesses.some((s) => s.includes('below your goal of 3')));
  assert.ok(r.weaknesses.some((s) => s.includes('Back') && s.includes('Legs')));
  assert.ok(r.directions.some((s) => s.includes('Curl')));
  assert.ok(r.strengths.some((s) => s.includes('Bench Press')));
});

test('pain in recent notes leads to a direction', () => {
  const r = trainerReport([...workouts, w('2026-12-18', [curl()], ['wrist pain on curls'])], '2026-12-20', 3);
  assert.ok(r.pain);
  assert.ok(r.directions.some((s) => s.includes('pain')));
});

test('no recent workouts: restart advice', () => {
  const r = trainerReport(workouts, '2027-06-01', 3);
  assert.ok(r.empty);
  assert.match(r.directions[0], /Restart gently/);
});

test('prompt: trends, table and recent workouts', () => {
  const state = { workouts, settings: { weeklyGoal: 3 } };
  const p = trainerPrompt(state, '2026-12-20', trainerReport(workouts, '2026-12-20', 3));
  assert.match(p, /Act as my strength coach/);
  assert.match(p, /\| Bench Press \| Chest \|/);
  assert.match(p, /Trend Bench Press: 50kg × 10 → 55kg × 10/);
  assert.match(p, /4–8 weeks/);
});
