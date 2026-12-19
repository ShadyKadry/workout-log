// History: every workout, by month, filterable by kind of day. Each one can
// be copied as text for your notes, done again, edited or deleted.

import { esc, onAction, toast } from '../ui.js';
import { fmtDate } from '../dates.js';
import { GROUP, TYPE, TYPES, groupOf, groupsOf, typeOf } from '../exercises.js';
import { exerciseLine, journalText, recordsIn, workoutText } from '../workouts.js';
import { copyText } from './copy.js';
import { editWorkout, repeatWorkout } from './train.js';

let filter = 'all';
let shown = 40;

const typeOfW = (w) => w.type || typeOf(w);
const setCount = (w) => w.exercises.reduce((n, e) => n + (e.kind === 'cardio' ? 0 : e.sets.length), 0);
const notInNotes = (state) => state.workouts.filter((w) => w.source === 'app' && !w.copiedAt);

function item(w, all) {
  const prs = recordsIn(all, w);
  const t = TYPE[typeOfW(w)];
  const groups = groupsOf(w).slice(0, 4).map((g) => GROUP[g].emoji).join(' ');
  const bits = [`${w.exercises.length} exercise${w.exercises.length === 1 ? '' : 's'}`, `${setCount(w)} sets`];
  if (w.minutes) bits.push(`${Math.round(w.minutes)} min`);
  return `<li><details>
    <summary class="w-sum">
      <span class="w-date">${esc(fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span>
      <span class="pill type-${t?.id}">${esc(t?.label ?? '')}</span>
      <span class="w-title">${esc(w.title || '')}${prs.length ? ` <span title="${esc(prs.map((p) => p.text).join('\n'))}">🏆${prs.length > 1 ? prs.length : ''}</span>` : ''}</span>
      <span class="muted small w-meta">${groups} ${bits.join(' · ')}${w.source === 'app' && !w.copiedAt ? ' · <span class="pill pill-warn">not in notes</span>' : ''}</span>
    </summary>
    <ul class="ex-list">
      ${w.exercises.map((e) => `<li><span class="g-dot" title="${esc(GROUP[groupOf(e)].label)}">${GROUP[groupOf(e)].emoji}</span>
        <a href="#/progress?k=${encodeURIComponent(e.key)}">${esc(e.name)}</a>${esc(exerciseLine(e).slice(e.name.length))}${prs.some((p) => p.key === e.key) ? ' 🏆' : ''}</li>`).join('')}
    </ul>
    ${(w.notes || []).map((n) => `<p class="small muted">“${esc(n.replace(/^\(|\)$/g, ''))}”</p>`).join('')}
    <div class="buttons">
      <button class="btn btn-small" data-action="copy" data-id="${w.id}">Copy as text</button>
      <button class="btn btn-small" data-action="again" data-id="${w.id}">Do again</button>
      <button class="btn btn-small btn-ghost" data-action="edit" data-id="${w.id}">Edit</button>
      <button class="btn btn-small btn-ghost btn-danger" data-action="delete" data-id="${w.id}">Delete</button>
    </div>
  </details></li>`;
}

export function render(root, ctx) {
  const { state } = ctx;
  const all = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date));
  const list = filter === 'all' ? all : all.filter((w) => typeOfW(w) === filter);
  const counts = {};
  for (const w of all) counts[typeOfW(w)] = (counts[typeOfW(w)] || 0) + 1;
  const pending = notInNotes(state);
  const months = new Map();
  for (const w of list.slice(0, shown)) {
    const m = w.date.slice(0, 7);
    if (!months.has(m)) months.set(m, []);
    months.get(m).push(w);
  }

  root.innerHTML = `
    <h1>History</h1>
    ${pending.length ? `<section class="card card-warn">
      <div class="row"><p class="small"><strong>${pending.length} workout${pending.length === 1 ? '' : 's'}</strong> logged here ${pending.length === 1 ? 'isn’t' : 'aren’t'} in your notes yet.</p>
      <button class="btn btn-small btn-primary" data-action="copy-pending">Copy for your notes</button></div>
    </section>` : ''}
    <div class="chips filter" role="group" aria-label="Filter by kind of workout">
      <button class="chip${filter === 'all' ? ' on' : ''}" data-action="filter" data-type="all" aria-pressed="${filter === 'all'}">All ${all.length}</button>
      ${TYPES.filter((t) => counts[t.id]).map((t) => `<button class="chip${filter === t.id ? ' on' : ''}" data-action="filter" data-type="${t.id}" aria-pressed="${filter === t.id}">${esc(t.label)} ${counts[t.id]}</button>`).join('')}
    </div>
    ${list.length ? [...months].map(([m, ws]) => `<section class="card">
        <h2>${esc(fmtDate(`${m}-01`, { month: 'long', year: 'numeric' }))} <span class="muted small">${ws.length}</span></h2>
        <ul class="list">${ws.map((w) => item(w, all)).join('')}</ul>
      </section>`).join('')
      : `<p class="empty">No workouts yet. Start one on <a href="#/train">Train</a> or import your notes in <a href="#/settings">Settings</a>.</p>`}
    ${list.length > shown ? `<div class="buttons center"><button class="btn" data-action="more">Show older (${list.length - shown} more)</button></div>` : ''}
    <textarea class="sr-only" data-copy-buffer aria-hidden="true" tabindex="-1"></textarea>
  `;

  const byId = (el) => state.workouts.find((w) => w.id === el.dataset.id);
  const buffer = root.querySelector('[data-copy-buffer]');
  const copy = async (text, ids, message) => {
    buffer.value = text;
    if (await copyText(text, buffer)) {
      ctx.update((s) => { for (const w of s.workouts) if (ids.includes(w.id)) w.copiedAt = Date.now(); }, message);
    }
  };
  onAction(root, {
    filter: (el) => { filter = el.dataset.type; shown = 40; ctx.render(); },
    more: () => { shown += 60; ctx.render(); },
    copy: (el) => { const w = byId(el); copy(workoutText(w), [w.id], 'Copied. Paste it into your note.'); },
    'copy-pending': () => copy(journalText(pending), pending.map((w) => w.id), `Copied ${pending.length}. Paste them at the end of your note.`),
    again: (el) => {
      if (state.active && !confirm('A workout is already in progress. Replace it?')) return;
      repeatWorkout(ctx, byId(el));
    },
    edit: (el) => {
      if (state.active && !confirm('A workout is already in progress. Replace it?')) return;
      editWorkout(ctx, byId(el));
    },
    delete: (el) => {
      const w = byId(el);
      if (confirm(`Delete the workout from ${fmtDate(w.date)}?`)) ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); }, 'Deleted');
    },
  });
  if (!list.length && filter !== 'all') { filter = 'all'; toast('Showing all'); }
}
