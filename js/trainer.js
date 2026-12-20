// Trainer review: trends, strengths, weak spots and a direction, worked out
// from your own workouts like a trainer would, plus a detailed question for an
// AI chat (you paste the answer back). Pure functions, no DOM.
//
// Rules of thumb (deliberately simple and explainable):
// - Consistency: workouts per week over the last 8 weeks vs your goal and vs the 8 weeks before.
// - Trend per exercise: best estimated 1-rep max (or machine level) in the last 4 weeks
//   vs the 8 weeks before that. Up ≥ 2.5 %, down ≤ −5 %, otherwise flat;
//   flat with 4+ sessions is a plateau.
// - Balance: sets per muscle group over 8 weeks; push vs pull; legs share.

import { addDays } from './dates.js';
import { GROUP } from './exercises.js';
import { exerciseHistory, exerciseIndex, groupBalance, journalText, recordsIn } from './workouts.js';
import { recentPain } from './coach.js';

const MAIN = ['chest', 'back', 'shoulders', 'legs', 'core'];
const PUSH = ['chest', 'shoulders', 'triceps'];
const PULL = ['back', 'biceps'];
const round1 = (n) => Math.round(n * 10) / 10;

/** The number a trend is measured on: estimated 1RM in kg/lb, else the weight or level itself. */
const metric = (top) => (top ? (top.e1rm ?? top.weight) : null);
const fmtTop = (t) => (t ? `${t.weight}${t.unit === 'level' ? ' (level)' : t.unit === 'bar' ? ' (bar)' : t.unit === 'lb' ? 'lb' : 'kg'} × ${t.reps}` : '–');

function trends(workouts, today) {
  const recentFrom = addDays(today, -27);
  const baseFrom = addDays(today, -83);
  const out = [];
  for (const x of exerciseIndex(workouts)) {
    if (x.kind === 'cardio') continue;
    const h = exerciseHistory(workouts, x.key).filter((y) => y.top && y.date >= baseFrom && y.date <= today);
    const recent = h.filter((y) => y.date >= recentFrom);
    const base = h.filter((y) => y.date < recentFrom);
    if (!recent.length || !base.length || h.length < 3) continue;
    const unit = recent.at(-1).top.unit;
    const best = (list) => list.filter((y) => y.top.unit === unit).reduce((m, y) => (metric(y.top) > (m ? metric(m.top) : -1) ? y : m), null);
    const now = best(recent);
    const then = best(base);
    if (!now || !then || !metric(then.top)) continue;
    const change = round1(((metric(now.top) - metric(then.top)) / metric(then.top)) * 100);
    const status = change >= 2.5 ? 'up' : change <= -5 ? 'down' : h.length >= 4 ? 'plateau' : 'flat';
    out.push({ key: x.key, name: x.name, group: x.group, change, status, sessions: h.length, from: fmtTop(then.top), to: fmtTop(now.top) });
  }
  return out.sort((a, b) => b.change - a.change);
}

/** Exercises you did regularly before but not in the last 8 weeks. */
function dropped(workouts, today) {
  const cut = addDays(today, -55);
  return exerciseIndex(workouts).filter((x) => x.kind !== 'cardio' && x.count >= 4 && x.last < cut).slice(0, 4);
}

/**
 * The trainer's view of your training.
 * Returns { consistency, trends, balance, records, pain, dropped, strengths, weaknesses, directions }.
 */
export function trainerReport(workouts, today, goal = 3) {
  const from8 = addDays(today, -55);
  const from16 = addDays(today, -111);
  const recent = workouts.filter((w) => w.date >= from8 && w.date <= today);
  const before = workouts.filter((w) => w.date >= from16 && w.date < from8);
  const consistency = { recent: round1(recent.length / 8), before: round1(before.length / 8), goal };
  const t = trends(workouts, today);
  const bal = groupBalance(workouts, today, 56);
  const strengthSets = Object.entries(bal).filter(([g]) => !['cardio', 'rehab', 'other'].includes(g)).reduce((a, [, n]) => a + n, 0);
  const push = PUSH.reduce((a, g) => a + (bal[g] || 0), 0);
  const pull = PULL.reduce((a, g) => a + (bal[g] || 0), 0);
  const legsShare = strengthSets ? ((bal.legs || 0) + (bal.rehab || 0)) / strengthSets : null;
  const records = recent.flatMap((w) => recordsIn(workouts, w).map((r) => ({ ...r, date: w.date })));
  const pain = recentPain(workouts, today);
  const gone = dropped(workouts, today);

  const strengths = [];
  const weaknesses = [];
  const directions = [];
  const label = (g) => GROUP[g]?.label ?? g;

  if (!recent.length) {
    weaknesses.push('No workouts in the last 8 weeks.');
    directions.push(`Restart gently: ${Math.min(goal, 2)} short sessions a week on free days, about 80 % of your old weights (the Train screen does this for you after a break).`);
    return { consistency, trends: t, balance: bal, records, pain, dropped: gone, strengths, weaknesses, directions, empty: true };
  }

  // Consistency
  if (consistency.recent >= goal) strengths.push(`Consistent: ${consistency.recent} workouts a week over 8 weeks (goal ${goal}).`);
  else {
    weaknesses.push(`${consistency.recent} workouts a week over 8 weeks, below your goal of ${goal}.`);
    directions.push(`Consistency first: plan ${goal} sessions on your free days each week, and use the Quick session (about 45 min) when a day is short.`);
  }
  if (consistency.before && consistency.recent > consistency.before * 1.2) strengths.push(`Training more often than the 8 weeks before (${consistency.before} → ${consistency.recent} a week).`);
  if (consistency.before && consistency.recent < consistency.before * 0.7) weaknesses.push(`Training less than the 8 weeks before (${consistency.before} → ${consistency.recent} a week).`);

  // Progress per exercise
  const up = t.filter((x) => x.status === 'up');
  const plateaus = t.filter((x) => x.status === 'plateau');
  const down = t.filter((x) => x.status === 'down');
  if (up.length) strengths.push(`Getting stronger in ${up.slice(0, 3).map((x) => `${x.name} (+${x.change} %)`).join(', ')}.`);
  if (records.length) strengths.push(`${records.length} personal record${records.length === 1 ? '' : 's'} in the last 8 weeks.`);
  if (plateaus.length) {
    weaknesses.push(`Stuck: ${plateaus.slice(0, 3).map((x) => `${x.name} (${x.to})`).join(', ')}.`);
    directions.push(`Break the plateau on ${plateaus.slice(0, 2).map((x) => x.name).join(' and ')}: add one rep per set each session until the top of your range, then the smallest weight step. If that stalls twice, swap to a similar exercise for 4 weeks.`);
  }
  if (down.length) {
    weaknesses.push(`Weaker than before: ${down.slice(0, 3).map((x) => `${x.name} (${x.change} %)`).join(', ')}.`);
    directions.push(consistency.recent < goal / 2
      ? 'Lifts dropped mostly because you trained less: get the sessions back first, then the weights come back quickly (start about 10 % lighter).'
      : down.length >= 3
      ? 'Several lifts went down: take a lighter week (about 60–70 % of your weights), sleep on your free days, then build back up.'
      : `${down[0].name} dropped: check whether it was a night-shift week; if not, lower the weight 10 % and build back up.`);
  }

  // Balance
  const missing = MAIN.filter((g) => !(bal[g] > 0));
  if (missing.length) {
    weaknesses.push(`Nothing for ${missing.map(label).join(', ')} in 8 weeks.`);
    directions.push(`Add one ${missing.map(label).join(' / ').toLowerCase()} exercise to one workout a week.`);
  } else strengths.push('Every main muscle group trained in the last 8 weeks.');
  if (push && pull && push / pull > 1.5) {
    weaknesses.push(`More pushing than pulling (${push} vs ${pull} sets).`);
    directions.push('Balance it: add a row or pulldown, about as many pulling sets as pushing sets (good for shoulders and posture after long shifts at a desk).');
  } else if (push && pull && pull / push > 1.5) weaknesses.push(`More pulling than pushing (${pull} vs ${push} sets).`);
  if (legsShare !== null && strengthSets >= 30 && legsShare < 0.15 && !missing.includes('legs')) {
    weaknesses.push(`Legs are only ${Math.round(legsShare * 100)} % of your sets.`);
    directions.push('Give legs a fixed place: one leg day or two leg exercises a week (only what your physio is happy with).');
  }
  if (gone.length) weaknesses.push(`Dropped lately: ${gone.map((x) => x.name).join(', ')}.`);
  if (pain) directions.push('Your recent notes mention pain: use the easier-on-joints swaps on the Train screen and keep that movement light until it settles.');
  if (!directions.length) directions.push('Keep the plan: push the lifts that are moving, and add a set to one exercise per muscle group if you want more.');

  return { consistency, trends: t, balance: bal, records, pain, dropped: gone, strengths, weaknesses, directions, empty: false };
}

/** The question for an AI chat, with enough detail for a real trainer's review. */
export function trainerPrompt(state, today, report) {
  const from = addDays(today, -111);
  const recent = state.workouts.filter((w) => w.date >= addDays(today, -55) && w.date <= today);
  const ex = exerciseIndex(state.workouts.filter((w) => w.date >= from && w.date <= today)).filter((x) => x.kind !== 'cardio');
  const rows = ex.map((x) => {
    const h = exerciseHistory(state.workouts, x.key).filter((y) => y.top && y.date >= from && y.date <= today);
    return `| ${x.name} | ${GROUP[x.group]?.label ?? x.group} | ${x.count} | ${fmtTop(h[0]?.top)} (${h[0]?.date ?? '–'}) | ${fmtTop(h.at(-1)?.top)} (${h.at(-1)?.date ?? '–'}) |`;
  });
  const bal = Object.entries(report.balance).sort((a, b) => b[1] - a[1]).map(([g, n]) => `${GROUP[g]?.label ?? g} ${n}`).join(', ');
  return [
    'Act as my strength coach. I train in a gym around rotating shifts (early, late, night and 12-hour weekend shifts), so some weeks are much harder than others.',
    `Today is ${today}. My weekly goal is ${report.consistency.goal} workouts.`,
    '',
    '## What my app worked out',
    `- Workouts per week: ${report.consistency.recent} (last 8 weeks), ${report.consistency.before} (the 8 weeks before).`,
    `- Sets per muscle group, last 8 weeks: ${bal || 'none'}.`,
    ...report.strengths.map((s) => `- Strength: ${s}`),
    ...report.weaknesses.map((s) => `- Weak spot: ${s}`),
    ...report.trends.map((x) => `- Trend ${x.name}: ${x.from} → ${x.to} (${x.change > 0 ? '+' : ''}${x.change} %, ${x.status})`),
    '',
    '## Exercises, last 16 weeks (first and latest top set)',
    '',
    '| Exercise | Group | Times | First | Latest |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    '## My workouts of the last 8 weeks (my own notes format: "3x10 at 40kg"; text in brackets is my notes)',
    '',
    journalText(recent) || '(none)',
    '',
    '## Please give me',
    '1. Trends: what is improving, what is stuck or going backwards, with numbers.',
    '2. My strengths and my weaknesses (including muscle balance and consistency).',
    '3. A direction for the next 4–8 weeks: concrete changes to exercises, sets, reps and weekly structure that fit shift work.',
    '4. Anything in my notes (pain, tiredness, form) I should watch or change.',
    'Be specific and refer to my exercises and numbers. Short and direct, like a trainer, no generic advice.',
  ].join('\n');
}
