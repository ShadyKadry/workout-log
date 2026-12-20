// Train: start a workout (prefilled from the last one of that kind), tick sets
// off as you go, see last time and what to try, finish and copy it to your notes.

import { esc, onAction, onForm, toast } from '../ui.js';
import { fmtDate } from '../dates.js';
import { uid } from '../store.js';
import { exerciseKey } from '../parse.js';
import { GROUP, GROUPS, TYPE, TYPES, groupOf, typeOf } from '../exercises.js';
import {
  daysSince, exerciseHistory, exerciseIndex, exerciseLine, finishWorkout, lastOfType, nextHint,
  planFrom, recordsIn, weekStreak, workoutText,
} from '../workouts.js';
import { copyText } from './copy.js';
import { mondayOf, weekPlan } from '../plan.js';
import { alternatives, comebackFactor, legsNudge, lighten, quickVersion, recentPain } from '../coach.js';

let quick = false;

/** Shift Rhythm's saved roster on this site (read only), or null. */
function readShift() {
  try { return JSON.parse(localStorage.getItem('shift-rhythm:v1')); } catch { return null; }
}
const addDaysIso = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);

function planStrip(state, today, label, from) {
  const shift = readShift();
  const days = weekPlan({ shift, workoutDates: state.workouts.map((w) => w.date), goal: state.settings.weeklyGoal || 3, overrides: state.planDays || {} }, from);
  const star = (d) => !d.done && (d.planned || d.suggested);
  const picks = days.filter((d) => star(d) && d.date >= today);
  const cell = (d) => {
    const icon = d.done ? '💪' : star(d) ? '⭐' : d.fit.kind === 'skip' ? '·' : '';
    const cls = ['pday', d.date === today && 'today', d.done && 'done', star(d) && 'star', d.past && 'past', d.fit.kind === 'skip' && 'skip'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-action="plan-day" data-date="${d.date}" ${d.past ? 'disabled' : ''} aria-pressed="${star(d)}"
      title="${esc(`${fmtDate(d.date)}: ${d.fit.code ? `${d.fit.code}, ` : ''}${d.fit.why}${d.done ? ' · done' : star(d) ? (d.planned ? ' · planned' : ' · suggested') : ''}`)}">
      <span class="pd-w">${esc(fmtDate(d.date, { weekday: 'short' }).slice(0, 2))}</span><span class="pd-c">${esc(d.fit.code || '–')}</span><span class="pd-i">${icon}</span></button>`;
  };
  return `<div class="plan">
    <p class="muted small plan-label">${esc(label)}${shift ? '' : ' · open Shift Rhythm once to plan around your shifts'}</p>
    <div class="pdays">${days.map(cell).join('')}</div>
    ${picks.length ? `<p class="small">⭐ ${picks.map((d) => `<strong>${esc(fmtDate(d.date, { weekday: 'short', day: 'numeric' }))}</strong> <span class="muted">(${esc(d.fit.why)})</span>`).join(', ')}</p>` : ''}
  </div>`;
}

let ticker = null;
let justFinished = null;

const typeLabel = (t) => TYPE[t]?.label ?? 'Workout';
const CHIPS = ['easy', 'good', 'slow ending', 'failed last set', 'pain'];

function mmss(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The type to suggest: what you usually do lately, but not what you did last time. */
function upNext(workouts, today) {
  const recent = workouts.filter((w) => w.date > fmtCut(today, 60) && w.date <= today);
  const last = [...workouts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const counts = {};
  for (const w of recent) counts[w.type || typeOf(w)] = (counts[w.type || typeOf(w)] || 0) + 1;
  const lastType = last ? last.type || typeOf(last) : null;
  return Object.entries(counts).filter(([t]) => t !== lastType && t !== 'other' && t !== 'cardio')
    .sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const fmtCut = (today, days) => {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

function weekCard(state, today) {
  const goal = state.settings.weeklyGoal || 3;
  const wk = weekStreak(state.workouts, today, goal);
  const since = daysSince(state.workouts, today);
  const dots = Array.from({ length: goal }, (_, i) => `<span class="dot${i < wk.done ? ' on' : ''}"></span>`).join('');
  const line = wk.done >= goal ? 'Week done. Anything more is a bonus.'
    : wk.left > wk.daysLeft + 1 ? `${wk.left} to go, ${wk.daysLeft + 1} day${wk.daysLeft ? 's' : ''} left: do what you can.`
      : `${wk.left} more this week to keep the streak.`;
  return `<section class="card week-card${wk.done >= goal ? ' met' : ''}">
    <div class="row">
      <div><div class="week-big">${wk.done}<span class="muted">/${goal}</span></div><div class="muted small">workouts this week</div></div>
      <div class="dots" aria-hidden="true">${dots}</div>
      <div class="right"><div class="week-big"><span class="${wk.current ? '' : 'flame-off'}">🔥</span> ${wk.current}</div>
        <div class="muted small">week${wk.current === 1 ? '' : 's'} in a row · best ${wk.best}</div></div>
    </div>
    <p class="small">${esc(line)}${since != null ? ` Last workout ${since === 0 ? 'today' : since === 1 ? 'yesterday' : `${since} days ago`}.` : ''}</p>
    ${planStrip(state, today, 'This week · tap a day to plan it or rule it out', today)}
    ${wk.daysLeft <= 1 ? planStrip(state, today, 'Next week', addDaysIso(mondayOf(today), 7)) : ''}
  </section>`;
}

function startCard(state, today) {
  const next = upNext(state.workouts, today);
  const order = TYPES.map((t) => ({ ...t, last: lastOfType(state.workouts, t.id) }));
  order.sort((a, b) => (b.id === next) - (a.id === next) || (b.last?.date || '').localeCompare(a.last?.date || ''));
  return `<section class="card">
    <h2>Start a workout</h2>
    <p class="muted small">Picks up the exercises, sets and weights from the last one of that kind. Change anything as you go.</p>
    ${comebackLine(state, today)}
    <label class="check quick"><input type="checkbox" data-quick${quick ? ' checked' : ''}> Quick session (about 45 min: 4 exercises, 3 sets, 5 min warm-up)</label>
    <div class="types">
      ${order.map((t) => `<button class="type-btn${t.id === next ? ' next' : ''}" data-action="start" data-type="${t.id}">
        <strong>${esc(t.label)}</strong>${t.id === next ? ' <span class="pill pill-ok">up next</span>' : ''}
        <span class="muted small">${t.last ? `like ${esc(fmtDate(t.last.date, { day: 'numeric', month: 'short' }))} · ${t.last.exercises.length} exercises` : esc(t.hint)}</span>
      </button>`).join('')}
    </div>
  </section>`;
}

function comebackLine(state, today) {
  const days = daysSince(state.workouts, today);
  const f = comebackFactor(days);
  return f < 1 ? `<p class="hint hint-care">Back after ${days} days: weights start about ${Math.round((1 - f) * 100)}% lighter so the first sessions don’t hurt. Build back over 2–3 workouts.</p>` : '';
}

/** The exercises to start with: quick version and comeback weights applied. */
function prepare(state, today, exercises, isQuick = quick) {
  const f = comebackFactor(daysSince(state.workouts, today));
  return (isQuick ? quickVersion(exercises) : exercises).map((e) => lighten(e, f));
}

function finishedCard(state) {
  const w = state.workouts.find((x) => x.id === justFinished);
  if (!w) return '';
  return `<section class="card done-card">
    <h2>Saved ✓ Paste it into your notes</h2>
    <textarea class="journal" readonly rows="8">${esc(workoutText(w))}</textarea>
    <div class="buttons"><button class="btn btn-primary" data-action="copy-done">Copy text</button>
      <button class="btn btn-ghost" data-action="close-done">Close</button></div>
  </section>`;
}

function lastTime(state, e) {
  const hist = exerciseHistory(state.workouts, e.key);
  const prev = hist.at(-1);
  if (!prev) return '<p class="muted small">New exercise: no history yet.</p>';
  const hint = nextHint(hist);
  return `<p class="muted small">Last time · ${esc(fmtDate(prev.date, { day: 'numeric', month: 'short', year: '2-digit' }))}: ${esc(exerciseLine(prev.exercise).replace(/^[^:]*:\s*/, ''))}</p>
    ${hint ? `<p class="hint hint-${hint.kind}">${hint.kind === 'up' ? '↑' : hint.kind === 'care' ? '⚠️' : '→'} ${esc(hint.text)}</p>` : ''}`;
}

function prevText(s, unit) {
  if (!s) return '–';
  if (s.seconds != null && s.reps == null) return `${s.seconds}s`;
  const w = s.weight == null ? '' : s.unit === 'bar' ? 'bar' : s.unit === 'level' ? `L${s.weight}` : `${s.weight}${s.unit === 'lb' ? 'lb' : ''}`;
  return w ? `${w} × ${s.reps ?? '?'}` : `${s.reps ?? '?'} reps`;
}

function setRows(state, e, i) {
  if (e.kind === 'cardio') {
    const c = e.cardio || {};
    const f = (name, label, step) => `<label>${label}<input type="number" inputmode="decimal" step="${step}" min="0" data-i="${i}" data-f="cardio.${name}" value="${c[name] ?? ''}"></label>`;
    return `<div class="cardio-grid">${f('minutes', 'Minutes', 1)}${f('km', 'km', 0.01)}${f('kcal', 'kcal', 1)}${f('bpm', 'Avg bpm', 1)}</div>
      <div class="buttons"><button class="btn btn-small tick-wide${e.done ? ' on' : ''}" data-action="tick-cardio" data-i="${i}" aria-pressed="${Boolean(e.done)}">✓ Done</button></div>`;
  }
  const hold = e.kind === 'hold';
  const unit = e.sets[0]?.unit || 'kg';
  // "Previous": the same set number last time you did this exercise. Tap it to copy.
  const prev = exerciseHistory(state.workouts, e.key).filter((h) => h.workoutId !== state.active.id).at(-1)?.exercise.sets || [];
  const wLabel = unit === 'level' ? 'Level' : unit === 'bar' ? '' : unit === 'lb' ? 'lb' : 'kg';
  return `<div class="sets${hold ? ' sets-hold' : ''}">
      <div class="set-row set-head"><span>Set</span><span>Previous</span>${hold ? '<span>Seconds</span>' : `<span>${wLabel}</span><span>Reps</span>`}<span></span></div>
      ${e.sets.map((s, j) => `<div class="set-row${s.done ? ' done' : ''}">
        <span class="set-n">${j + 1}${s.sides > 1 ? '<small>×2</small>' : ''}</span>
        <button class="prev" data-action="use-prev" data-i="${i}" data-j="${j}" ${prev[j] ? '' : 'disabled'} title="Use last time's numbers">${esc(prevText(prev[j], unit))}</button>
        ${hold
          ? `<input type="number" inputmode="numeric" min="0" data-i="${i}" data-j="${j}" data-f="seconds" value="${s.seconds ?? ''}" aria-label="Set ${j + 1} seconds">`
          : `${unit === 'bar' ? '<span class="muted small">bar</span>' : `<input type="number" inputmode="decimal" min="0" step="0.25" data-i="${i}" data-j="${j}" data-f="weight" value="${s.weight ?? ''}" aria-label="Set ${j + 1} weight">`}
             <input type="number" inputmode="numeric" min="0" data-i="${i}" data-j="${j}" data-f="reps" value="${s.reps ?? ''}" aria-label="Set ${j + 1} reps">`}
        <button class="tick" data-action="tick" data-i="${i}" data-j="${j}" aria-pressed="${Boolean(s.done)}" aria-label="Set ${j + 1} done">✓</button>
      </div>`).join('')}
    </div>
    <div class="ex-tools">
      <button class="btn btn-small" data-action="add-set" data-i="${i}">+ Set</button>
      ${e.sets.length > 1 ? `<button class="btn btn-small btn-ghost" data-action="drop-set" data-i="${i}">− Set</button>` : ''}
      ${hold ? '' : `<select data-i="${i}" data-f="unit" aria-label="Unit">
        ${[['kg', 'kg'], ['level', 'machine level'], ['bar', 'bar only'], ['lb', 'lb']].map(([v, l]) => `<option value="${v}"${unit === v ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
      <label class="check"><input type="checkbox" data-i="${i}" data-f="perSide"${e.sets.some((s) => s.perSide) ? ' checked' : ''}> per side</label>`}
    </div>`;
}

function exerciseCard(state, e, i) {
  const g = GROUP[groupOf(e)];
  return `<article class="card ex" id="ex-${i}">
    <div class="row ex-head">
      <h3>${esc(e.name)} <span class="pill">${g.emoji} ${esc(g.label)}</span></h3>
      <span class="ex-move">
        ${i > 0 ? `<button class="icon-btn" data-action="ex-up" data-i="${i}" aria-label="Move up">↑</button>` : ''}
        <button class="icon-btn" data-action="ex-remove" data-i="${i}" aria-label="Remove ${esc(e.name)}">✕</button>
      </span>
    </div>
    ${lastTime(state, e)}
    ${setRows(state, e, i)}
    ${swapBox(state, e, i)}
    <div class="note-row">
      <input data-i="${i}" data-f="note" value="${esc(e.note || '')}" placeholder="How did it go? (goes in brackets)" aria-label="Note for ${esc(e.name)}">
      <div class="chips">${CHIPS.map((c) => `<button class="chip" data-action="chip" data-i="${i}" data-v="${c}">${c}</button>`).join('')}</div>
    </div>
  </article>`;
}

function swapBox(state, e, i) {
  if (e.kind === 'cardio') return '';
  const pain = recentPain(state.workouts, state.active.date);
  const alts = alternatives(e, exerciseIndex(state.workouts), { pain, exclude: state.active.exercises.map((x) => x.key) });
  if (!alts.length) return '';
  return `<details class="swap"><summary>Swap for something else${pain ? ' (your notes mention pain lately: 🤲 = usually easier on wrists and shoulders)' : ''}</summary>
    <div class="chips">${alts.map((a) => `<button class="chip" data-action="swap" data-i="${i}" data-name="${esc(a.name)}">${a.easy ? '🤲 ' : ''}${esc(a.name)}${a.done ? ` <span class="muted">${a.done}×</span>` : ''}</button>`).join('')}</div>
  </details>`;
}

function addCard(state) {
  const a = state.active;
  const have = new Set(a.exercises.map((e) => e.key));
  const known = exerciseIndex(state.workouts).filter((x) => !have.has(x.key));
  // Usual for this kind of day: exercises from the last few workouts of this type.
  const usual = new Map();
  for (const w of [...state.workouts].filter((w) => (w.type || typeOf(w)) === a.type).slice(-6)) {
    for (const e of w.exercises) if (!have.has(e.key)) usual.set(e.key, (usual.get(e.key) || 0) + 1);
  }
  const usualList = known.filter((x) => usual.has(x.key)).sort((x, y) => usual.get(y.key) - usual.get(x.key)).slice(0, 8);
  const byGroup = GROUPS.map((g) => ({ g, items: known.filter((x) => x.group === g.id) })).filter((x) => x.items.length);
  const btn = (x) => `<button class="chip" data-action="add-ex" data-key="${esc(x.key)}" title="Done ${x.count}× · last ${esc(x.last)}">${esc(x.name)}</button>`;
  const legs = legsNudge(state.workouts, a.date);
  const legItems = known.filter((x) => x.group === 'legs' || x.group === 'rehab').slice(0, 6);
  return `<section class="card">
    <h2>Add an exercise</h2>
    ${legs.nudge && a.type !== 'legs' && !a.exercises.some((e) => ['legs', 'rehab'].includes(groupOf(e))) ? `<p class="hint hint-care">🦵 Legs: ${legs.sets} set${legs.sets === 1 ? '' : 's'} in 4 weeks. One leg or knee exercise at the end of each workout adds up${legItems.length ? ':' : '.'}</p>${legItems.length ? `<div class="chips">${legItems.map(btn).join('')}</div>` : ''}` : ''}
    ${usualList.length ? `<p class="muted small">Usual on ${esc(typeLabel(a.type).toLowerCase())} days</p><div class="chips">${usualList.map(btn).join('')}</div>` : ''}
    <details><summary>All your exercises, by muscle group</summary>
      ${byGroup.map(({ g, items }) => `<p class="group-title">${g.emoji} ${esc(g.label)}</p><div class="chips">${items.map(btn).join('')}</div>`).join('')}
    </details>
    <form class="inline-form add-form" data-form="add-new">
      <label>New exercise<input name="name" list="ex-names" placeholder="e.g. Cable fly" required></label>
      <button class="btn">Add</button>
    </form>
    <datalist id="ex-names">${known.map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist>
  </section>`;
}

function activeView(state) {
  const a = state.active;
  const ticked = a.exercises.reduce((n, e) => n + (e.kind === 'cardio' ? (e.done ? 1 : 0) : e.sets.filter((s) => s.done).length), 0);
  const total = a.exercises.reduce((n, e) => n + (e.kind === 'cardio' ? 1 : e.sets.length), 0);
  return `
    <section class="card active-head">
      <div class="row">
        <div><span class="pill">${esc(typeLabel(a.type))}</span> <span class="muted small">${esc(fmtDate(a.date))}</span></div>
        <div class="clock"><span data-clock>⏱ ${mmss(Date.now() - a.startedAt)}</span></div>
      </div>
      ${a.comeback ? `<p class="hint hint-care">Back after ${a.comeback} days: weights are set lighter than last time. Go by feel.</p>` : ''}
      ${a.quick ? '<p class="muted small">Quick session: 4 exercises, 3 sets each.</p>' : ''}
      <input class="title-input" data-f="title" value="${esc(a.title || '')}" placeholder="Title, e.g. Chest and Triceps (push)" aria-label="Workout title">
      <div class="bar"><span style="width:${total ? (ticked / total) * 100 : 0}%"></span></div>
      <p class="muted small">${ticked} of ${total} sets done. Tap ✓ after each set; change reps or weight first if they were different.</p>
    </section>
    ${a.exercises.map((e, i) => exerciseCard(state, e, i)).join('') || '<p class="empty">No exercises yet. Add some below.</p>'}
    ${addCard(state)}
    <section class="card">
      <label class="field">Note for the whole workout<textarea data-f="note" rows="2" placeholder="e.g. tired today, wrists a bit sore">${esc(a.note || '')}</textarea></label>
      <div class="buttons finish-row">
        <button class="btn btn-primary" data-action="finish">Finish workout</button>
        <button class="btn btn-danger btn-ghost" data-action="discard">Discard</button>
      </div>
    </section>
    <div class="rest-bar" data-restbar hidden role="timer" aria-live="off">
      <span data-rest></span>
      <span class="buttons"><button class="btn btn-small" data-action="rest-add">+30s</button><button class="btn btn-small btn-ghost" data-action="rest-skip">Skip</button></span>
    </div>`;
}

function newExercise(state, name) {
  const key = exerciseKey(name);
  const prev = exerciseHistory(state.workouts, key).at(-1);
  if (prev) return planFrom(prev.exercise);
  const lower = name.toLowerCase();
  if (/bike|treadmill|run|rowing machine|cross ?trainer|elliptical|swim|walk|stair/.test(lower)) return { name, key, kind: 'cardio', cardio: {}, sets: [], note: '' };
  if (/plank|hang|hold|wall sit/.test(lower)) return { name, key, kind: 'hold', sets: [1, 2, 3].map(() => ({ seconds: 30, done: false })), note: '' };
  return { name, key, kind: 'strength', sets: [1, 2, 3].map(() => ({ reps: 10, weight: null, unit: 'kg', done: false })), note: '' };
}

function startWorkout(ctx, type) {
  const last = lastOfType(ctx.state.workouts, type);
  ctx.update((s) => {
    s.active = {
      id: uid(), date: ctx.today(), type, startedAt: Date.now(), lastTickAt: null, note: '',
      title: last?.title || (type === 'other' ? '' : typeLabel(type)),
      exercises: last ? prepare(ctx.state, ctx.today(), last.exercises.map(planFrom)) : [],
      quick, comeback: comebackFactor(daysSince(ctx.state.workouts, ctx.today())) < 1 ? daysSince(ctx.state.workouts, ctx.today()) : null,
    };
  });
  window.scrollTo(0, 0);
}

/** Start from any past workout ("Do again" in History). */
export function repeatWorkout(ctx, workout) {
  ctx.update((s) => {
    s.active = {
      id: uid(), date: ctx.today(), type: workout.type || typeOf(workout), startedAt: Date.now(), lastTickAt: null, note: '',
      title: workout.title || '', exercises: prepare(ctx.state, ctx.today(), workout.exercises.map(planFrom), false),
    };
  });
  location.hash = '#/train';
}

/** Edit a saved workout: it opens here with every set ticked. */
export function editWorkout(ctx, workout) {
  ctx.update((s) => {
    s.active = {
      id: workout.id, date: workout.date, type: workout.type || typeOf(workout), startedAt: Date.now(), lastTickAt: null,
      editing: true, minutes: workout.minutes ?? null, note: (workout.notes || []).join(' · '), title: workout.title || '',
      exercises: workout.exercises.map((e) => ({ ...e, done: true, sets: (e.sets || []).map((x) => ({ ...x, done: true })) })),
    };
  });
  location.hash = '#/train';
}

function finish(ctx) {
  const { state } = ctx;
  const a = state.active;
  const minutes = a.editing ? a.minutes : Math.round((Date.now() - a.startedAt) / 60000);
  const w = finishWorkout(a, minutes > 0 && minutes <= 300 ? minutes : null);
  if (!w.exercises.length && !confirm('No sets are ticked, so this saves an empty workout. Save anyway?')) return;
  const goal = state.settings.weeklyGoal || 3;
  const before = weekStreak(state.workouts, ctx.today(), goal);
  justFinished = w.id;
  ctx.update((s) => {
    s.workouts = [...s.workouts.filter((x) => x.id !== w.id), w].sort((x, y) => x.date.localeCompare(y.date));
    s.active = null;
  });
  if (a.editing) { toast('Workout updated'); return; }
  const after = weekStreak(state.workouts, ctx.today(), goal);
  const prs = recordsIn(state.workouts, w);
  if (prs.length) ctx.celebrate(`🏆 ${prs.length}`, `New record${prs.length === 1 ? '' : 's'}! ${prs.map((p) => p.text).join(' · ')}`, true);
  else if (before.done < goal && after.done >= goal) ctx.celebrate(`🔥 ${after.current}`, after.current > 1 ? `Week done: ${after.current} weeks in a row!` : `Week done: ${goal} workouts!`, true);
  else ctx.celebrate('💪', `Workout ${after.done} of ${goal} this week${w.minutes ? ` · ${w.minutes} min` : ''}`);
  window.scrollTo(0, 0);
}

function startTicker(root, a) {
  clearInterval(ticker);
  if (!a) return;
  const tick = () => {
    const clock = root.querySelector('[data-clock]');
    if (!clock) { clearInterval(ticker); return; }
    clock.textContent = `⏱ ${mmss(Date.now() - a.startedAt)}`;
    const bar = root.querySelector('[data-restbar]');
    if (!bar) return;
    const left = a.restUntil ? a.restUntil - Date.now() : null;
    bar.hidden = left == null || left < -15000;
    if (left == null) return;
    bar.classList.toggle('over', left <= 0);
    bar.querySelector('[data-rest]').textContent = left > 0 ? `Rest ${mmss(left + 999)}` : 'Rest over: next set!';
    if (left <= 0 && !a.restBuzzed) {
      a.restBuzzed = true;
      navigator.vibrate?.([200, 100, 200]);
    }
  };
  tick();
  ticker = setInterval(tick, 1000);
}

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  const a = state.active;
  root.innerHTML = a
    ? `<h1>${a.editing ? 'Edit workout' : 'Training'}</h1>${activeView(state)}`
    : `<h1>Train</h1>${finishedCard(state)}${weekCard(state, today)}${startCard(state, today)}
       ${state.workouts.length ? '' : `<section class="card"><h2>Got workouts in your notes?</h2>
         <p class="small">Bring them in from <a href="#/settings">Settings → Import from your notes</a> (paste the text or open the .docx) to see your progress and get last time's numbers here.</p></section>`}`;
  startTicker(root, a);

  const ex = (el) => state.active.exercises[Number(el.dataset.i)];
  onAction(root, {
    start: (el) => startWorkout(ctx, el.dataset.type),
    swap(el) {
      const i = Number(el.dataset.i);
      const next = prepare(state, state.active.date, [newExercise(state, el.dataset.name)], false)[0];
      state.active.exercises[i] = next;
      ctx.save(); ctx.render();
      toast(`Swapped for ${next.name}`);
    },
    'plan-day': (el) => {
      const date = el.dataset.date;
      const starred = el.getAttribute('aria-pressed') === 'true';
      ctx.update((s) => {
        s.planDays ||= {};
        // Drop overrides from past weeks so the list stays small.
        for (const k of Object.keys(s.planDays)) if (k < mondayOf(today)) delete s.planDays[k];
        s.planDays[date] = !starred;
      });
    },
    'copy-done': () => {
      const w = state.workouts.find((x) => x.id === justFinished);
      copyText(workoutText(w), root.querySelector('.journal')).then((ok) => {
        if (ok) ctx.update((s) => { s.workouts.find((x) => x.id === w.id).copiedAt = Date.now(); }, 'Copied. Paste it into your note.');
      });
    },
    'close-done': () => { justFinished = null; ctx.render(); },
    tick(el) {
      const s = ex(el).sets[Number(el.dataset.j)];
      s.done = !s.done;
      if (s.done) {
        state.active.lastTickAt = Date.now();
        state.active.restUntil = Date.now() + (state.settings.restSeconds ?? 90) * 1000;
        state.active.restBuzzed = false;
      } else state.active.restUntil = null;
      ctx.save();
      ctx.render();
    },
    'use-prev'(el) {
      const e = ex(el);
      const j = Number(el.dataset.j);
      const prev = exerciseHistory(state.workouts, e.key).filter((h) => h.workoutId !== state.active.id).at(-1)?.exercise.sets?.[j];
      if (!prev) return;
      const { done: _d, ...numbers } = prev;
      Object.assign(e.sets[j], numbers);
      ctx.save(); ctx.render();
    },
    'rest-add'() { state.active.restUntil = Math.max(Date.now(), state.active.restUntil || 0) + 30000; state.active.restBuzzed = false; ctx.save(); },
    'rest-skip'() { state.active.restUntil = null; ctx.save(); root.querySelector('[data-restbar]').hidden = true; },
    'tick-cardio'(el) { const e = ex(el); e.done = !e.done; ctx.save(); ctx.render(); },
    'add-set'(el) {
      const e = ex(el);
      const last = e.sets.at(-1) || (e.kind === 'hold' ? { seconds: 30 } : { reps: 10, unit: 'kg' });
      e.sets.push({ ...last, done: false });
      ctx.save(); ctx.render();
    },
    'drop-set'(el) { ex(el).sets.pop(); ctx.save(); ctx.render(); },
    'ex-remove'(el) {
      const e = ex(el);
      if (e.sets?.some((s) => s.done) && !confirm(`Remove ${e.name}? Its ticked sets go too.`)) return;
      state.active.exercises.splice(Number(el.dataset.i), 1);
      ctx.save(); ctx.render();
    },
    'ex-up'(el) {
      const i = Number(el.dataset.i);
      const list = state.active.exercises;
      [list[i - 1], list[i]] = [list[i], list[i - 1]];
      ctx.save(); ctx.render();
    },
    chip(el) {
      const e = ex(el);
      e.note = e.note ? `${e.note}, ${el.dataset.v}` : el.dataset.v;
      ctx.save(); ctx.render();
    },
    'add-ex'(el) {
      const known = exerciseIndex(state.workouts).find((x) => x.key === el.dataset.key);
      state.active.exercises.push(newExercise(state, known?.name || el.dataset.key));
      ctx.save(); ctx.render();
      root.querySelector(`#ex-${state.active.exercises.length - 1}`)?.scrollIntoView({ block: 'center' });
    },
    finish: () => finish(ctx),
    discard: () => {
      if (confirm(state.active.editing ? 'Stop editing? Your changes are dropped.' : 'Throw away this workout?')) ctx.update((s) => { s.active = null; });
    },
  });
  onForm(root, {
    'add-new': (v) => {
      if (!v.name) return;
      state.active.exercises.push(newExercise(state, v.name));
      ctx.save(); ctx.render();
    },
  });
  // Typing: saved straight away, no re-render (so the keyboard stays up).
  const onField = (event) => {
    const el = event.target.closest('[data-f]');
    if (!el || !state.active) return;
    const f = el.dataset.f;
    const value = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
    if (el.dataset.i == null) { state.active[f] = value; ctx.save(); return; }
    const e = ex(el);
    if (f.startsWith('cardio.')) (e.cardio ||= {})[f.slice(7)] = value;
    else if (el.dataset.j != null) e.sets[Number(el.dataset.j)][f] = value;
    else if (f === 'unit') { for (const s of e.sets) { s.unit = value; if (value === 'bar') s.weight = 0; } ctx.save(); ctx.render(); return; }
    else if (f === 'perSide') for (const s of e.sets) s.perSide = value;
    else e[f] = value;
    ctx.save();
  };
  root.querySelector('[data-quick]')?.addEventListener('change', (event) => { quick = event.target.checked; });
  root.addEventListener('input', (event) => { if (!event.target.matches('select, [type=checkbox]')) onField(event); });
  root.addEventListener('change', (event) => { if (event.target.matches('select, [type=checkbox]')) onField(event); });
}
