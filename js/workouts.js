// Workout maths and the text format. Pure functions, tested.
//
// The text format is the one you already write in your notes app, so a
// workout logged here can be pasted under the others and read back in:
//
//   17th December 2026:
//
//   Chest and Triceps (push):
//
//   Bench press: 2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side (slow ending)

import { addDays, dayIndex, weekdayMon0 } from './dates.js';
import { durationOf, exerciseKey } from './parse.js';
import { groupOf, typeOf } from './exercises.js';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  return `${n}${s}`;
}

/** '2026-12-17' -> '17th December 2026' */
export const journalDate = (iso) => `${ordinal(Number(iso.slice(8)))} ${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

const fmtNum = (n) => String(Math.round(n * 100) / 100);
const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

function weightText(s) {
  if (s.weight == null) return '';
  if (s.unit === 'level') return fmtNum(s.weight);
  if (s.unit === 'bar') return 'bar only';
  return `${fmtNum(s.weight)}${s.unit === 'lb' ? 'lb' : 'kg'}`;
}

/** Sets -> "2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side". */
export function setsText(sets) {
  if (!sets.length) return '';
  // Runs of the same reps: 2x13 and 1x10.
  const runs = [];
  for (const s of sets) {
    const last = runs.at(-1);
    if (last && last.reps === s.reps && (last.sides || 1) === (s.sides || 1)) last.n += 1;
    else runs.push({ n: 1, reps: s.reps, sides: s.sides || 1 });
  }
  const reps = list(runs.map((r) => (r.sides > 1 ? `${r.n} x ${r.reps} x ${r.sides}` : `${r.n}x${r.reps}`)));
  const weights = sets.map(weightText);
  const units = new Set(sets.map((s) => s.unit).filter(Boolean));
  if (!weights.some(Boolean)) return reps;
  if (units.has('bar') && units.size === 1) return `${reps}, bar only`;
  const same = weights.every((w) => w === weights[0]);
  const shown = same ? [weights[0]] : weights.map((w) => w || '0');
  const at = units.has('level') && units.size === 1 ? `at (${list(shown)})` : `at ${list(shown)}`;
  const perSide = sets.some((s) => s.perSide) ? ' per side' : '';
  return `${reps} ${at}${perSide}`;
}

function cardioText(c = {}) {
  const parts = [];
  if (c.minutes != null) parts.push(`${fmtNum(c.minutes)} mins`);
  if (c.km != null) parts.push(`${fmtNum(c.km)}km`);
  if (c.kcal != null) parts.push(`${fmtNum(c.kcal)} calories`);
  if (c.bpm != null) parts.push(`avg bpm ${c.bpm}`);
  return parts.join(', ');
}

function holdText(sets) {
  const secs = sets.map((s) => s.seconds).filter((s) => s != null);
  if (!secs.length) return `${sets.length} set${sets.length === 1 ? '' : 's'}`;
  const same = secs.every((s) => s === secs[0]);
  const each = same ? `${fmtNum(secs[0])} seconds each` : `${list(secs.map(fmtNum))} seconds`;
  return `${sets.length} set${sets.length === 1 ? '' : 's'}, ${each}`;
}

/** One exercise as a line of your journal. */
export function exerciseLine(e) {
  const body = e.kind === 'cardio' ? cardioText(e.cardio) : e.kind === 'hold' ? holdText(e.sets) : setsText(e.sets || []);
  const note = e.note ? ` (${e.note})` : '';
  return body ? `${e.name}: ${body}${note}` : `${e.name}${note}`;
}

/**
 * A workout as journal text. Imported workouts you haven't changed come back
 * exactly as you wrote them.
 */
export function workoutText(w) {
  if (w.raw?.length && !w.edited) return w.raw.join('\n\n');
  const out = [`${journalDate(w.date)}:`];
  if (w.title) out.push(`${w.title}:`);
  for (const e of w.exercises || []) out.push(exerciseLine(e));
  if (w.minutes && !(w.notes || []).some((n) => durationOf(n))) out.push(`(About ${Math.round(w.minutes)} minutes today)`);
  for (const n of w.notes || []) out.push(`(${n.replace(/^\(|\)$/g, '')})`);
  return out.join('\n\n');
}

export const journalText = (workouts) => [...workouts].sort((a, b) => a.date.localeCompare(b.date)).map(workoutText).join('\n\n\n');

// ---- Numbers ----

/** The load of one set in kg (both sides counted), or null if it's not in kg. */
export function setKg(s) {
  if (s.unit === 'lb') return s.weight * 0.4536 * (s.perSide ? 2 : 1);
  if (s.unit !== 'kg' || s.weight == null) return null;
  return s.weight * (s.perSide ? 2 : 1);
}

/** Estimated one-rep max (Epley). */
export const oneRepMax = (weight, reps) => (reps > 1 ? weight * (1 + reps / 30) : weight);

/** Total kg moved: reps × weight over the sets. */
export function volume(exercise) {
  let v = 0;
  for (const s of exercise.sets || []) {
    const kg = setKg(s);
    if (kg != null && s.reps) v += kg * s.reps * (s.sides || 1);
  }
  return v;
}

/**
 * The best set of a session: the heaviest, in the unit you used.
 * { weight, reps, unit, perSide, e1rm } or null.
 */
export function topSet(exercise) {
  let best = null;
  for (const s of exercise.sets || []) {
    if (s.weight == null || !s.reps) continue;
    if (!best || s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)) best = s;
  }
  if (!best) return null;
  const kg = setKg(best);
  return { weight: best.weight, reps: best.reps, unit: best.unit, perSide: Boolean(best.perSide), e1rm: kg == null ? null : oneRepMax(kg, best.reps) };
}

/** Every time you did an exercise: [{ date, exercise, top, volume }] oldest first. */
export function exerciseHistory(workouts, key) {
  const out = [];
  for (const w of [...workouts].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of w.exercises || []) {
      if (e.key === key) out.push({ date: w.date, workoutId: w.id, exercise: e, top: topSet(e), volume: volume(e) });
    }
  }
  return out;
}

/** All exercises you've done: [{ key, name, group, count, last, first }] most recent first. */
export function exerciseIndex(workouts) {
  const map = new Map();
  for (const w of workouts) {
    for (const e of w.exercises || []) {
      if (!e.key) continue;
      const cur = map.get(e.key) || { key: e.key, name: e.name, group: groupOf(e), kind: e.kind, count: 0, first: w.date, last: w.date };
      cur.count += 1;
      if (w.date < cur.first) cur.first = w.date;
      if (w.date >= cur.last) { cur.last = w.date; cur.name = e.name; }
      map.set(e.key, cur);
    }
  }
  return [...map.values()].sort((a, b) => b.last.localeCompare(a.last) || b.count - a.count);
}

const HARD = /slow|rough|tough|hard|difficult|fail|couldn'?t|only did|struggl|max|barely|not easy|motherf/i;
const PAIN = /pain|hurt|injur|knee|wrist|shoulder|elbow|back|discomfort|felt (my|the)|strain|ache/i;
const EASY = /easy|easily|light|actually did (1[0-9]|[2-9]\d)|weight increase|increase needed|too light|more weight/i;

/**
 * What to do next time, from the last session or two. Returns
 * { kind: 'up' | 'hold' | 'care', text } or null.
 */
export function nextHint(history) {
  const last = history.at(-1);
  if (!last || last.exercise.kind !== 'strength' || !last.top) return null;
  const note = last.exercise.note || '';
  const sets = last.exercise.sets;
  const step = last.top.unit === 'level' ? 1 : last.top.weight >= 10 ? 2.5 : 1.25;
  const unit = last.top.unit === 'level' ? '' : last.top.unit === 'lb' ? 'lb' : 'kg';
  const next = `${fmtNum(last.top.weight + step)}${unit}`;
  if (PAIN.test(note) && /pain|hurt|discomfort|strain|ache|felt/i.test(note)) {
    return { kind: 'care', text: `Last time: “${note}”. Keep the weight, or go lighter, until it feels fine.` };
  }
  if (EASY.test(note) && !HARD.test(note)) return { kind: 'up', text: `You noted it felt light: try ${next} on the last set.` };
  const allReps = sets.every((s) => s.reps >= sets[0].reps);
  const prev = history.at(-2);
  const sameAgain = prev?.top && prev.top.weight === last.top.weight && prev.top.reps <= last.top.reps;
  if (HARD.test(note) || !allReps) return { kind: 'hold', text: `Stay at ${weightText(last.top) || 'this weight'} until every set feels solid.` };
  if (sameAgain) return { kind: 'up', text: `Same top weight twice with all reps: try ${next} next time.` };
  return { kind: 'hold', text: `Repeat ${weightText(last.top)} and aim for all reps again.` };
}

// ---- Weeks and streaks ----

/** Monday of the week an ISO date is in. */
export const weekOf = (iso) => addDays(iso, -weekdayMon0(iso));

/** Workouts per week (Monday keys). */
export function perWeek(workouts) {
  const out = {};
  for (const w of workouts) out[weekOf(w.date)] = (out[weekOf(w.date)] || 0) + 1;
  return out;
}

/**
 * Weekly streak: weeks in a row that reached the goal. The current week only
 * counts once it's reached, and doesn't break the streak while it's still going.
 */
export function weekStreak(workouts, today, goal = 3) {
  const weeks = perWeek(workouts);
  const thisWeek = weekOf(today);
  const done = weeks[thisWeek] || 0;
  let current = done >= goal ? 1 : 0;
  for (let w = addDays(thisWeek, -7); (weeks[w] || 0) >= goal; w = addDays(w, -7)) current += 1;
  let best = 0;
  let run = 0;
  const keys = Object.keys(weeks).sort();
  if (keys.length) {
    for (let w = keys[0]; w <= thisWeek; w = addDays(w, 7)) {
      run = (weeks[w] || 0) >= goal ? run + 1 : 0;
      best = Math.max(best, run);
    }
  }
  return { current, best, done, goal, left: Math.max(0, goal - done), daysLeft: 6 - weekdayMon0(today) };
}

export const daysSince = (workouts, today) => {
  const last = workouts.reduce((m, w) => (w.date <= today && w.date > m ? w.date : m), '');
  return last ? dayIndex(today) - dayIndex(last) : null;
};

/** Sets per muscle group over the last `days` days. */
export function groupBalance(workouts, today, days = 28) {
  const from = addDays(today, -days + 1);
  const out = {};
  for (const w of workouts) {
    if (w.date < from || w.date > today) continue;
    for (const e of w.exercises || []) {
      const g = groupOf(e);
      out[g] = (out[g] || 0) + (e.kind === 'cardio' ? 1 : Math.max(1, e.sets?.length || 0));
    }
  }
  return out;
}

// ---- Building workouts ----

/** A copy of an exercise to do again: same sets, nothing ticked, no note. */
export function planFrom(exercise) {
  return {
    name: exercise.name,
    key: exercise.key || exerciseKey(exercise.name),
    kind: exercise.kind,
    sets: (exercise.sets || []).map((s) => ({ ...s, done: false })),
    ...(exercise.kind === 'cardio' ? { cardio: { ...exercise.cardio } } : {}),
    note: '',
  };
}

/** The most recent workout of a type, or null. */
export const lastOfType = (workouts, type) =>
  [...workouts].filter((w) => (w.type || typeOf(w)) === type).sort((a, b) => b.date.localeCompare(a.date))[0] || null;

/** The finished workout from the one in progress: only ticked sets, empty exercises dropped. */
export function finishWorkout(active, minutes) {
  const exercises = [];
  for (const e of active.exercises) {
    const { done, ...rest } = e;
    if (e.kind === 'cardio') {
      if (e.done) exercises.push({ ...rest, key: e.key || exerciseKey(e.name) });
      continue;
    }
    const sets = (e.sets || []).filter((s) => s.done).map(({ done: _d, ...s }) => s);
    if (sets.length) exercises.push({ ...rest, key: e.key || exerciseKey(e.name), sets });
  }
  const w = {
    id: active.id, date: active.date, title: active.title || '', type: active.type,
    minutes: minutes ?? null, exercises, notes: active.note ? [active.note] : [], source: 'app', edited: true,
  };
  w.type ||= typeOf(w);
  return w;
}

// ---- Personal records ----

/**
 * New records set in a workout, compared with everything before it:
 * heaviest weight (same unit), best estimated 1-rep max, most reps at a weight
 * you've used before. [{ key, name, kind: 'weight' | 'e1rm' | 'reps', text }]
 */
export function recordsIn(workouts, workout) {
  const before = workouts.filter((w) => w.id !== workout.id && w.date < workout.date);
  const out = [];
  for (const e of workout.exercises || []) {
    if (e.kind !== 'strength') continue;
    const top = topSet(e);
    if (!top) continue;
    const past = exerciseHistory(before, e.key).filter((h) => h.top && h.top.unit === top.unit);
    if (!past.length) continue;
    const unit = top.unit === 'level' ? ' (level)' : top.unit === 'lb' ? 'lb' : top.unit === 'bar' ? '' : 'kg';
    const maxW = Math.max(...past.map((h) => h.top.weight));
    if (top.weight > maxW) {
      out.push({ key: e.key, name: e.name, kind: 'weight', text: `${e.name}: heaviest ever, ${fmtNum(top.weight)}${unit} × ${top.reps}` });
      continue;
    }
    const pastE = past.map((h) => h.top.e1rm).filter((v) => v != null);
    if (top.e1rm != null && pastE.length && top.e1rm > Math.max(...pastE) + 0.01) {
      out.push({ key: e.key, name: e.name, kind: 'e1rm', text: `${e.name}: best set ever, ${fmtNum(top.weight)}${unit} × ${top.reps}` });
      continue;
    }
    const repsAt = Math.max(0, ...past.flatMap((h) => h.exercise.sets.filter((s) => s.unit === top.unit && s.weight === top.weight).map((s) => s.reps || 0)));
    const bestReps = Math.max(...e.sets.filter((s) => s.weight === top.weight).map((s) => s.reps || 0));
    if (repsAt && bestReps > repsAt) out.push({ key: e.key, name: e.name, kind: 'reps', text: `${e.name}: most reps at ${fmtNum(top.weight)}${unit} (${bestReps})` });
  }
  return out;
}
