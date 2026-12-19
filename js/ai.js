// "For AI": one Markdown file you can give to Claude or any other assistant
// to analyse. A short explanation, a summary table per exercise, then every
// workout in your own journal format. Pure function.

import { GROUP, TYPE, groupOf, typeOf } from './exercises.js';
import { exerciseHistory, exerciseIndex, journalText, perWeek } from './workouts.js';

const fmtTop = (t) => (t ? `${t.weight}${t.unit === 'level' ? ' (machine level)' : t.unit === 'bar' ? ' (bar)' : t.unit === 'lb' ? 'lb' : 'kg'} × ${t.reps}${t.perSide ? ' per side' : ''}` : '–');

export function aiMarkdown(state, today) {
  const ws = [...state.workouts].sort((a, b) => a.date.localeCompare(b.date));
  const weeks = Object.values(perWeek(ws));
  const types = {};
  for (const w of ws) types[w.type || typeOf(w)] = (types[w.type || typeOf(w)] || 0) + 1;
  const rows = exerciseIndex(ws).map((x) => {
    const h = exerciseHistory(ws, x.key).filter((y) => y.top);
    return `| ${x.name} | ${GROUP[groupOf(x)].label} | ${x.count} | ${x.first} | ${fmtTop(h[0]?.top)} | ${x.last} | ${fmtTop(h.at(-1)?.top)} |`;
  });
  return `# My workout log (exported ${today})

Please analyse my training: progress per exercise, consistency, balance between muscle groups,
plateaus, and anything in my notes (pain, tiredness, injuries) that should change the plan.

About the data:
- ${ws.length} workouts from ${ws[0]?.date ?? '–'} to ${ws.at(-1)?.date ?? '–'}; ${weeks.length} weeks with at least one workout.
- Weekly goal: ${state.settings.weeklyGoal || 3} workouts.
- Kinds of workout: ${Object.entries(types).map(([t, n]) => `${TYPE[t]?.label ?? t} ${n}`).join(', ')}.
- Format: "3x15 at 30kg" = 3 sets of 15 reps; "2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side" = one weight per set, in order;
  "at (17, 18 and 19)" = machine levels, not kg; "x 2" after the reps = both sides; text in (brackets) = my notes.
- Some exercises have German or older names (Überkopf drücken = shoulder press, Rumpfrotation = torso rotation,
  Beinepresse = leg press, Butterfly = chest fly, "Rowing machine 27" = cable row).

## Exercises

| Exercise | Group | Times | First | First top set | Last | Last top set |
|---|---|---|---|---|---|---|
${rows.join('\n')}

## All workouts

${journalText(ws)}
`;
}
