// App state: one versioned JSON document in localStorage.

import { parseJournal } from './parse.js';
import { typeOf } from './exercises.js';

const KEY = 'workout-log:v1';
export const SCHEMA_VERSION = 1;

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    settings: { weeklyGoal: 3, restSeconds: 90, theme: 'auto' },
    // { id, date, title, type, minutes, exercises: [{ name, key, kind, sets, cardio, note }],
    //   notes: [], source: 'notes' | 'app', raw: [lines as written], edited }
    workouts: [],
    planDays: {},  // days you planned (true) or ruled out (false) by hand: { 'YYYY-MM-DD': bool }
    active: null,  // the workout in progress: { id, date, title, type, startedAt, exercises, note }
    trainer: null, // the AI trainer's last answer you pasted back: { ai, date }
    updatedAt: 0,  // ms timestamp of the last change, for sync
  };
}

/** Validates an imported or stored document and fills in missing fields. */
export function migrate(doc) {
  if (!doc || typeof doc !== 'object' || doc.version !== SCHEMA_VERSION) {
    throw new Error('Not a Workout Log backup (unknown version).');
  }
  const base = defaultState();
  const merged = { ...base, ...doc, settings: { ...base.settings, ...doc.settings } };
  if (!Array.isArray(merged.workouts)) throw new Error('Backup field "workouts" is not a list.');
  if (merged.active && (typeof merged.active !== 'object' || !Array.isArray(merged.active.exercises))) merged.active = null;
  return merged;
}

export function load(storage = globalThis.localStorage) {
  const raw = storage.getItem(KEY);
  if (!raw) return defaultState();
  try {
    return migrate(JSON.parse(raw));
  } catch (err) {
    storage.setItem(`${KEY}:corrupt-${Date.now()}`, raw);
    console.error('Could not read saved data, starting fresh', err);
    return defaultState();
  }
}

export function save(state, storage = globalThis.localStorage) {
  storage.setItem(KEY, JSON.stringify(state));
}

export const exportJSON = (state) => JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);

export function importJSON(text) {
  const doc = JSON.parse(text);
  delete doc.exportedAt;
  return migrate(doc);
}

/**
 * Your notes text -> what importing would do, without changing anything:
 * { workouts (ready to store), added, replaced, kept, skipped }.
 * Days that came from your notes before are replaced by the new reading;
 * workouts you logged in the app are never touched.
 */
export function planImport(state, text) {
  const { workouts, skipped } = parseJournal(text);
  const appDays = new Set(state.workouts.filter((w) => w.source === 'app').map((w) => w.date));
  const notesDays = new Set(state.workouts.filter((w) => w.source !== 'app').map((w) => w.date));
  const incoming = workouts
    .filter((w) => !appDays.has(w.date))
    .map((w) => ({ ...w, id: uid(), source: 'notes', type: typeOf(w) }));
  return {
    workouts: incoming,
    added: incoming.filter((w) => !notesDays.has(w.date)).length,
    replaced: incoming.filter((w) => notesDays.has(w.date)).length,
    kept: workouts.length - incoming.length,
    skipped,
  };
}

export function applyImport(state, plan) {
  const days = new Set(plan.workouts.map((w) => w.date));
  state.workouts = [...state.workouts.filter((w) => w.source === 'app' || !days.has(w.date)), ...plan.workouts]
    .sort((a, b) => a.date.localeCompare(b.date));
}
