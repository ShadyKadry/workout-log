// Sample data for ?demo: made up, about a month of push/pull days.

import { addDays } from './dates.js';
import { defaultState } from './store.js';
import { parseJournal } from './parse.js';
import { typeOf } from './exercises.js';
import { journalDate } from './workouts.js';

export function demoState(today) {
  const days = [-27, -24, -22, -20, -17, -15, -13, -10, -8, -6, -3, -1];
  const text = days.map((d, i) => {
    const push = i % 2 === 0;
    const step = Math.floor(i / 2) * 2.5;
    return push
      ? `${journalDate(addDays(today, d))}:\n\nChest and Triceps (push):\n\nBike: 12 mins, 4.5km, 130 calories, avg bpm 135\n\nBench press: 3x10 at ${20 + step}kg\n\nShoulder press: 3x12 at 10kg per hand (okay)\n\nTriceps pushdown: 3x12 at (6, 7 and 8)\n\nPlank: 1 minute`
      : `${journalDate(addDays(today, d))}:\n\nBack and Biceps (pull):\n\nLat pulldown (wide grip): 3x12 at ${40 + step}kg\n\nCable row: 3x10 at 45kg${i === 9 ? ' (slow ending)' : ''}\n\nHammer curls: 3x12 at 10kg\n\nDead hang: 3 sets, 20 seconds each`;
  }).join('\n\n');
  const state = defaultState();
  state.workouts = parseJournal(text).workouts.map((w, i) => ({ ...w, id: `demo-${i}`, source: 'notes', type: typeOf(w) }));
  return state;
}
