// Small coaching rules, from what your own log shows. Pure functions, tested.
//
// - Coming back after a break: start lighter, so the first sessions don't hurt.
// - A quick version of a workout for short days around shifts.
// - Swaps: other exercises for the same muscles, with the ones that are
//   usually easier on wrists and shoulders first when your notes mention pain.
// - A nudge when legs have had almost nothing for weeks.
// None of this is medical advice: pain that keeps coming back is for a physio.

import { groupOf } from './exercises.js';
import { exerciseKey } from './parse.js';
import { groupBalance } from './workouts.js';

/** How much lighter to start after `days` without training: 1 (no change), 0.9 or 0.8. */
export const comebackFactor = (days) => (days == null || days < 14 ? 1 : days < 28 ? 0.9 : 0.8);

const roundTo = (x, step) => Math.max(0, Math.round(x / step) * step);

/** An exercise with lighter weights for a comeback. Machine levels drop 1 or 2. */
export function lighten(exercise, factor) {
  if (factor >= 1 || exercise.kind !== 'strength') return exercise;
  return {
    ...exercise,
    sets: exercise.sets.map((s) => {
      if (s.weight == null || !s.weight) return { ...s };
      if (s.unit === 'level') return { ...s, weight: Math.max(1, s.weight - (factor <= 0.8 ? 2 : 1)) };
      const step = s.weight >= 10 ? 2.5 : 1.25;
      return { ...s, weight: Math.min(s.weight, roundTo(s.weight * factor, step)) };
    }),
  };
}

/** A quick version (about 45 minutes): the first 4 strength exercises, at most 3 sets each, a short warm-up. */
export function quickVersion(exercises) {
  const out = [];
  let strength = 0;
  for (const e of exercises) {
    if (e.kind === 'cardio') {
      if (!out.some((x) => x.kind === 'cardio')) out.push({ ...e, cardio: { ...e.cardio, minutes: Math.min(e.cardio?.minutes ?? 5, 5), km: null, kcal: null, bpm: null } });
    } else if (strength < 4) {
      out.push({ ...e, sets: e.sets.slice(0, 3) });
      strength += 1;
    }
  }
  return out;
}

// Alternatives per muscle group. `easy` = usually easier on wrists and shoulders
// (neutral grip, cables or a machine that guides the movement).
export const LIBRARY = {
  chest: [['Chest press machine (neutral grip)', true], ['Dumbbell bench press (palms facing)', true], ['Cable fly', true], ['Push-ups on handles', true], ['Bench press', false], ['Incline dumbbell press', false]],
  back: [['Lat pulldown (neutral grip)', true], ['Seated cable row (V-handle)', true], ['Chest-supported row machine', true], ['Straight arm pulldown (rope)', true], ['Lat pulldown (wide grip)', false], ['Bent over row', false]],
  shoulders: [['Landmine press', true], ['Machine shoulder press (neutral handles)', true], ['Cable lateral raise', true], ['Reverse fly machine', true], ['Face pull (rope)', true], ['Standing military press', false]],
  biceps: [['Hammer curl', true], ['Rope cable curl', true], ['Biceps curl machine', true], ['Barbell curl', false], ['Concentration curl', false]],
  triceps: [['Triceps pushdown (rope)', true], ['Overhead cable extension (rope)', true], ['Dip machine', true], ['Triceps pushdown (straight bar)', false]],
  legs: [['Leg press', true], ['Leg curl machine', true], ['Glute bridge', true], ['Step-ups (low box)', true], ['Leg extension (light, if your knee allows)', true], ['Calf raise', true]],
  core: [['Dead bug', true], ['Pallof press', true], ['Forearm plank', true], ['Cable crunch', true]],
};

const PAIN = /pain|hurt|discomfort|strain|ache|felt (my |the )?(left |right |both )?(wrist|shoulder|elbow)|wrist|shoulder|elbow/i;

/** Did your recent notes (last 3 weeks) mention joint pain? */
export function recentPain(workouts, today) {
  const from = new Date(`${today}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 21);
  const cut = from.toISOString().slice(0, 10);
  return workouts.filter((w) => w.date >= cut && w.date <= today)
    .some((w) => [...(w.notes || []), ...(w.exercises || []).map((e) => e.note || '')].some((n) => PAIN.test(n)));
}

/**
 * Other exercises for the same muscles: [{ name, key, easy, done }] — ones you've
 * done before first (with history), easier-on-joints first when `pain`.
 */
export function alternatives(exercise, index, { pain = false, exclude = [] } = {}) {
  const group = groupOf(exercise);
  const skip = new Set([exercise.key, ...exclude]);
  const lib = (LIBRARY[group] || []).map(([name, easy]) => ({ name, key: exerciseKey(name), easy }));
  const mine = index.filter((x) => x.group === group).map((x) => ({ name: x.name, key: x.key, easy: lib.find((l) => l.key === x.key)?.easy ?? /neutral|rope|machine|cable|hammer|v-handle/i.test(x.name), done: x.count }));
  const seen = new Set();
  return [...mine, ...lib]
    .filter((x) => !skip.has(x.key) && !seen.has(x.key) && seen.add(x.key))
    .sort((a, b) => (pain ? b.easy - a.easy : 0) || (b.done || 0) - (a.done || 0))
    .slice(0, 8);
}

/** Sets for legs in the last 4 weeks, and whether to nudge (fewer than 6). */
export function legsNudge(workouts, today) {
  const bal = groupBalance(workouts, today, 28);
  const sets = (bal.legs || 0) + (bal.rehab || 0);
  return { sets, nudge: workouts.length > 0 && sets < 6 };
}
