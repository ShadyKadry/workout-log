import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayFit, mondayOf, todayPlan, weekPlan } from '../js/plan.js';

const shift = {
  settings: { commute: 45 },
  templates: [
    { code: 'F', start: '06:00', end: '14:00' }, { code: 'S', start: '14:00', end: '22:00' },
    { code: 'Na', start: '22:00', end: '06:00' }, { code: 'LT', start: '06:00', end: '18:00' },
    { code: 'Ts', start: '09:00', end: '17:00', commute: 0 },
  ],
  // Mon 21 … Sun 27 Dec 2026
  roster: { '2026-12-21': 'F', '2026-12-22': 'S', '2026-12-23': 'Na', '2026-12-24': '', '2026-12-25': 'Ts', '2026-12-26': 'LT', '2026-12-27': 'F', '2026-12-28': 'F' },
};

test('how each kind of day fits', () => {
  assert.equal(mondayOf('2026-12-24'), '2026-12-21');
  assert.deepEqual([dayFit(shift, '2026-12-21').kind, dayFit(shift, '2026-12-21').why], ['after', 'after work, from 14:45']);
  assert.equal(dayFit(shift, '2026-12-22').kind, 'before');
  assert.equal(dayFit(shift, '2026-12-23').kind, 'skip');
  assert.equal(dayFit(shift, '2026-12-24').why, 'after a night: sleep first');
  assert.equal(dayFit(shift, '2026-12-25').kind, 'free');
  assert.equal(dayFit(shift, '2026-12-26').why, 'long day');
  assert.equal(dayFit(null, '2026-12-26').kind, 'unknown');
});

test('suggests the best days, spread out, and respects your choices', () => {
  const stars = (args, today = '2026-12-21') => weekPlan({ shift, goal: 3, ...args }, today).filter((d) => d.suggested || (d.planned && !d.done)).map((d) => d.date);
  assert.deepEqual(stars({}), ['2026-12-21', '2026-12-25', '2026-12-27']);
  assert.deepEqual(stars({ overrides: { '2026-12-25': false } }), ['2026-12-21', '2026-12-22', '2026-12-27']);
  assert.deepEqual(stars({ workoutDates: ['2026-12-21'] }, '2026-12-22'), ['2026-12-25', '2026-12-27']);
  assert.equal(todayPlan({ shift, goal: 3 }, '2026-12-21').due, true);
  assert.equal(todayPlan({ shift, goal: 3, workoutDates: ['2026-12-21'] }, '2026-12-21').due, false);
});
