# Workout Log

Log workouts set by set: each set shows what you did last time, a rest timer
starts when you tick it, and you get a 🏆 when you beat a record. It reads the
workout journal you already keep in your notes app and writes new workouts back
in the same format, so your note stays complete.

**Open it:** https://shadykadry.github.io/workout-log/ (add it to your home screen; works offline)
· **Demo with sample data:** https://shadykadry.github.io/workout-log/?demo

## What it does

- **Train.** Pick push, pull, legs, upper body, and so on. The exercises,
  sets and weights come from the last workout of that kind. Each set row shows
  *Previous* (tap it to copy), weight and reps. Tick ✓ when a set is done and
  the rest timer starts (90 s by default; +30 s or skip). The phone vibrates
  when rest is over.
- **Last time and next time.** Every exercise shows what you did last time
  and a hint: go up when you hit every rep twice or noted it felt light, stay
  when your note says *slow ending*, and ease off when your note mentions pain.
- **Coaching.** After 2+ weeks off, weights start 10–20% lighter. A *quick session* option (about 45 min) for short days. *Swap* any exercise for another one for the same muscles; if your recent notes mention pain, the ones usually easier on wrists and shoulders come first (🤲). A nudge when legs got almost nothing for weeks.
- **Records.** Heaviest weight, best set (estimated 1-rep max) and most reps
  at a weight. These are celebrated when you finish and marked 🏆 in History
  and on the charts.
- **Categories.** Every exercise belongs to a muscle group: chest, back,
  shoulders, biceps, triceps, legs, core, cardio, or mobility and rehab. Every
  workout is a kind of day: push, pull, legs, upper, full body, cardio, rehab
  or other. Both are worked out from the names, so imported notes are sorted
  without you tagging anything. Old names count as the same exercise
  (*Überkopf drücken* = shoulder press).
- **Week plan.** Reads your roster from Shift Rhythm and stars the best days to reach your weekly goal: days off and Ts first, then after an early or home-office shift, then mornings before a late shift. Long days, nights and the day after a night are skipped. Tap a day to plan it or rule it out; Home shows a Workout goal on those days and the evening reminder mentions it.
- **Trainer review.** At the top of Progress: strengths, weak spots and a direction from the last 8 weeks (consistency against your goal, lifts going up, stuck or down, muscle balance, push vs pull, dropped exercises, pain in your notes), trends per exercise, and **Ask an AI trainer**: one tap copies a detailed question (trends, balance, your last 8 weeks of workouts) and opens ChatGPT or Claude. Paste the answer back to keep it.
- **Progress.** Weekly goal and streak, the last 12 weeks, workouts per month,
  sets per muscle group, and a chart and full history for every exercise.
- **Your notes in, your notes out.** Settings → Import reads a `.docx` or
  `.txt` export, or pasted text. When you finish a workout you get it as text
  to paste under the others; History shows what isn't in your notes yet.
- **For AI.** One Markdown file (or the clipboard) with a summary table and
  every workout, ready to give to Claude for an analysis.

## The text format

```
17th December 2026:

Chest and Triceps (push):

Bike: 10 mins, 3.52km, 97 calories, avg bpm 126

Bench press: 2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side (slow ending)

Lat pulldowns (wide grip): 3x13 at (17, 18 and 19)

Hanging until failure: 3 sets, 12 seconds each

(About an hour today)
```

Dates can also be `17.12.2026`, `2026-12-17` or German (`9. Mai 2025`).
`15x3` and `3x15` both mean 3 sets of 15. `3 x 15 x 2` means both sides.
`at (17, 18 and 19)` are machine levels. One weight per set, in order. Text
in brackets is a note.

## Privacy

Everything stays in your browser. If Shift Rhythm's sync is set up on the
device, it is synced through the same secret gist, encrypted with the same
passphrase. Nothing is sent anywhere else.

## Development

```
npm start   # http://localhost:5174
npm test
```

Plain HTML, CSS and JavaScript modules, no build step and no dependencies.
MIT licensed.
