// Categories: which muscle group an exercise trains, and what kind of day a
// workout was (push, pull, legs...). Worked out from the names, so imported
// notes get categories without you tagging anything. Pure functions.

export const GROUPS = [
  { id: 'chest', label: 'Chest', emoji: '🫁' },
  { id: 'back', label: 'Back', emoji: '🔙' },
  { id: 'shoulders', label: 'Shoulders', emoji: '🤷' },
  { id: 'biceps', label: 'Biceps', emoji: '💪' },
  { id: 'triceps', label: 'Triceps', emoji: '🦾' },
  { id: 'legs', label: 'Legs', emoji: '🦵' },
  { id: 'core', label: 'Core', emoji: '🧱' },
  { id: 'cardio', label: 'Cardio', emoji: '🚴' },
  { id: 'rehab', label: 'Mobility & rehab', emoji: '🩹' },
  { id: 'other', label: 'Other', emoji: '➕' },
];
export const GROUP = Object.fromEntries(GROUPS.map((g) => [g.id, g]));

// First match wins, so the specific names come before the general ones.
const RULES = [
  ['rehab', /balance|knee strength|kat+lebell pass|kettlebell pass|band(ed)?\b|physio|stretch|mobility|foam|step-?ups?|glute bridge|\bbridge\b|diagonal pull/],
  ['legs', /leg press|squat|lunge|calf|adduct|abduct|leg curl|hamstring|leg extension|deadlift|romanian|glute|hip thrust|step/],
  ['core', /plank|torso rotation|rotation|dead bug|pallof|crunch|sit-?up|\bcore\b|ab wheel|leg raise|russian twist/],
  ['triceps', /tricep|pushdown|push down|skull|dips?\b|arm extension|kickback|close[- ]grip bench/],
  ['biceps', /curl|chin-?up/],
  ['shoulders', /shoulder|military|overhead|lat(eral)? raise|front raise|reverse fly|rear delt|face pull|"w" raise|w raise|arnold|upright row/],
  ['chest', /bench|chest|fly|push-?up|pec|pin press|pullover|incline|dumbbell press|press machine/],
  ['back', /pull ?down|row|pull-?up|pullup|chin|lat\b|shrug|hang|t-?bar|back extension|hyperextension|grip/],
];

/** Muscle group for an exercise: 'chest', 'back', ... ('cardio' for cardio). */
export function groupOf(exercise) {
  if (exercise.kind === 'cardio') return 'cardio';
  const name = String(exercise.key || exercise.name || '').toLowerCase();
  for (const [group, re] of RULES) if (re.test(name)) return group;
  return 'other';
}

export const TYPES = [
  { id: 'push', label: 'Push', hint: 'chest, shoulders, triceps' },
  { id: 'pull', label: 'Pull', hint: 'back, biceps' },
  { id: 'legs', label: 'Legs', hint: 'legs, core' },
  { id: 'upper', label: 'Upper body', hint: 'push and pull' },
  { id: 'full', label: 'Full body', hint: 'upper and legs' },
  { id: 'cardio', label: 'Cardio', hint: 'bike, run, row' },
  { id: 'rehab', label: 'Rehab', hint: 'mobility, physio' },
  { id: 'other', label: 'Other', hint: 'sports, classes' },
];
export const TYPE = Object.fromEntries(TYPES.map((t) => [t.id, t]));

/** Sets per muscle group in a workout (cardio counts once per entry). */
export function groupSets(workout) {
  const out = {};
  for (const e of workout.exercises || []) {
    const g = groupOf(e);
    out[g] = (out[g] || 0) + (e.kind === 'cardio' ? 1 : Math.max(1, e.sets?.length || 0));
  }
  return out;
}

/** What kind of day: from the title if you wrote one ("Back & Biceps (Pull)"), else from the exercises. */
export function typeOf(workout) {
  const t = String(workout.title || '').toLowerCase();
  if (/\bpush\b/.test(t) && /\bpull\b/.test(t)) return 'upper';
  if (/\bpush\b/.test(t)) return 'push';
  if (/\bpull\b/.test(t)) return 'pull';
  if (/\blegs?\b|leg day|beine/.test(t) && !/upper|chest|back|shoulder|bicep|tricep/.test(t)) return 'legs';
  if (/full body|ganzkörper/.test(t)) return 'full';
  if (/upper body|oberkörper/.test(t)) return 'upper';
  if (/physio|rehab|surgery|acl|knee/.test(t) && !(workout.exercises || []).some((e) => groupOf(e) !== 'rehab' && groupOf(e) !== 'legs')) return 'rehab';
  if (/jiu|jitsu|bjj|class|volleyball|football|fußball|swim|climb|boulder/.test(t)) return 'other';

  const sets = groupSets(workout);
  const sum = (...gs) => gs.reduce((n, g) => n + (sets[g] || 0), 0);
  const push = sum('chest', 'shoulders', 'triceps');
  const pull = sum('back', 'biceps');
  const legs = sum('legs');
  const rehab = sum('rehab');
  const strength = push + pull + legs + sum('core', 'other');
  if (!strength && !rehab) return sets.cardio ? 'cardio' : 'other';
  if (rehab > strength) return 'rehab';
  const upper = push + pull;
  if (legs >= 3 && upper >= 3 && legs / (legs + upper) > 0.25) return legs > upper * 2 ? 'legs' : 'full';
  if (legs > upper) return 'legs';
  if (push && pull) {
    if (push >= pull * 2) return 'push';
    if (pull >= push * 2) return 'pull';
    return 'upper';
  }
  if (push) return 'push';
  if (pull) return 'pull';
  return strength ? 'other' : 'cardio';
}

/** The muscle groups a workout hit, most sets first: ['chest', 'triceps', ...]. */
export function groupsOf(workout) {
  return Object.entries(groupSets(workout)).sort((a, b) => b[1] - a[1]).map(([g]) => g);
}
