// Reads a free-text workout journal (the way you'd write it in a notes app)
// into workouts. Nothing is thrown away: every line is kept as written, and
// the parsed numbers sit next to it. Pure functions, tested.
//
// Understands, for example:
//   17th December 2026:                      a new workout (English or German month)
//   12th January:                            no year: the one after the previous workout
//   Chest and Triceps (push):                its title (first line without numbers)
//   Bench press: 2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side (slow ending)
//   Butterfly: 15 x 1, 12 x 1, 10 x 1 at 25kg
//   Rumpfrotation: 3 x 15 x 2 at 31.5kg        (x 2 = both sides)
//   Lat pulldowns (wide grip): 3x13 at (17, 18 and 19)   (machine levels)
//   Bike: 16 mins, 6.91km, 209 calories, avg bpm 143   (or the numbers on the next line)
//   1 minute plank · Hanging until failure – 3 set, 12 seconds each
//   (About 90 minutes today)                 a note; the length of the workout

const MONTHS = {
  jan: 1, january: 1, januar: 1, feb: 2, february: 2, februar: 2, mar: 3, march: 3, 'märz': 3, maerz: 3, mrz: 3,
  apr: 4, april: 4, may: 5, mai: 5, jun: 6, june: 6, juni: 6, jul: 7, july: 7, juli: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, okt: 10, oktober: 10, nov: 11, november: 11,
  dec: 12, december: 12, dez: 12, dezember: 12,
};
const WEEKDAY = String.raw`(?:mon|tue|wed|thu|fri|sat|sun|mo|di|mi|do|fr|sa|so)[a-z]*,?\s+`;
const DAY_MONTH = String.raw`(\d{1,2})(?:st|nd|rd|th|\.)?\s+(?:of\s+)?([a-zäö]+)\.?`;
const DATE_WORDS = new RegExp(String.raw`^(?:${WEEKDAY})?${DAY_MONTH},?\s+(\d{4})\b\s*:?\s*(.*)$`, 'i');
const DATE_NOYEAR = new RegExp(String.raw`^(?:${WEEKDAY})?${DAY_MONTH}\s*:?\s*$`, 'i');
const DATE_NUM = /^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?!\d)\s*:?\s*(.*)$/;
const DATE_ISO = /^(\d{4})-(\d{2})-(\d{2})\s*:?\s*(.*)$/;

const pad = (n) => String(n).padStart(2, '0');

/**
 * A date line -> { date: 'YYYY-MM-DD', rest } or null. Without a year
 * ("12th January:"), the year comes from `after` (the previous workout's date).
 */
export function parseDateLine(line, after = null) {
  const s = line.trim();
  let m = s.match(DATE_WORDS);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    const day = Number(m[1]);
    if (month && day >= 1 && day <= 31) return { date: `${m[3]}-${pad(month)}-${pad(day)}`, rest: m[4].trim() };
  }
  m = s.match(DATE_NOYEAR);
  if (m && after && MONTHS[m[2].toLowerCase()]) {
    let year = Number(after.slice(0, 4));
    const md = `${pad(MONTHS[m[2].toLowerCase()])}-${pad(Number(m[1]))}`;
    if (`${year}-${md}` < after) year += 1;
    return { date: `${year}-${md}`, rest: '' };
  }
  m = s.match(DATE_ISO);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, rest: m[4].trim() };
  m = s.match(DATE_NUM);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return { date: `${year}-${pad(month)}-${pad(day)}`, rest: m[4].trim() };
  }
  return null;
}

// Names you used over the years -> one name per exercise, so progress lines up.
const ALIASES = [
  [/^(überkopf ?drücken|ueberkopf ?druecken|overhead (dumbbell )?press|shoulder press|seated (dumbbell )?shoulder press)/, 'shoulder press'],
  [/^(rumpfrotation|torso rotation)/, 'torso rotation'],
  [/^(single leg leg press)/, 'single leg press'],
  [/^(beinepresse|leg press)/, 'leg press'],
  [/^(brustdrucken|brustdrücken|brustpresse|chest press|seated chest press)/, 'chest press'],
  [/^reverse (butter ?fly|fly|flyes|flies)|^butter ?fly reverse/, 'reverse fly'],
  [/^(butter ?fly|chest fly|chest flyes|chest flies|pec deck)/, 'chest fly'],
  [/^(adduktion|adduction)/, 'adduction'],
  [/^(abduktion|abduction)/, 'abduction'],
  [/^(rowing "?machine 27"?|cable rows?|seated (cable )?rows?)/, 'cable row'],
  [/^standing military press/, 'standing military press'],
  [/^military press/, 'military press'],
  [/^triceps? push ?downs?/, 'triceps pushdown'],
  [/^triceps? extensions?/, 'triceps extension'],
  [/^(side )?lat(eral)? raises?/, 'side lateral raise'],
  [/^front lat(eral)? raises?|^front raises?/, 'front raise'],
  [/^((seated )?swervey bar bicep curls?|barbell curls?|ez[- ]?bar curls?)/, 'barbell curl'],
  [/^(concentration curls?|bicep curls \(dumbbell concentration)/, 'concentration curl'],
  [/^hammer curls?/, 'hammer curl'],
  [/^pull ?down reverse curls?/, 'rope reverse curl'],
  [/^bicep curls? double handed machine/, 'biceps curl machine'],
  [/^biceps? curls?/, 'biceps curl'],
  [/^bench press/, 'bench press'],
  [/^incline (dumbbell|db) press/, 'incline dumbbell press'],
  [/^straight arm pull ?downs?/, 'straight arm pulldown'],
  [/^(shoulder )?shrugs?/, 'shrug'],
  [/^kat+lebell passes/, 'kettlebell pass'],
  [/^kat+lebell squats?/, 'kettlebell squat'],
  [/^lunges?/, 'lunge'],
  [/^squats?/, 'squat'],
  [/^calf raises?/, 'calf raise'],
  [/^leg extensions?/, 'leg extension'],
  [/^planks?/, 'plank'],
  [/^hanging/, 'dead hang'],
];

const singular = (w) => w.replace(/^(curl|row|raise|pulldown|pushdown|press|fly|lunge|squat|extension|shrug|flye)(e?s)$/i, '$1').replace(/^flye$/, 'fly');

/** One name per exercise: "Lat pulldowns (close grip)" -> "lat pulldown (close grip)". */
export function exerciseKey(name) {
  const n = String(name || '').toLowerCase().replace(/[•*·]/g, ' ').replace(/\s+/g, ' ').trim();
  const grip = n.match(/\b(close|wide|narrow|neutral)[ -]grip\b/)?.[1];
  const base = n.replace(/\([^)]*\)?/g, ' ').replace(/^[^(]*\)/, ' ').replace(/[“”]/g, '"').replace(/\s+/g, ' ').replace(/[,:\-–—]+$/, '').trim();
  const withGrip = (key) => (grip && !key.includes('grip') ? `${key} (${grip} grip)` : key);
  for (const [re, key] of ALIASES) if (re.test(base)) return withGrip(key);
  return withGrip(base.split(' ').map(singular).join(' ').trim());
}

const CARDIO = /\b(bikes?|bicycle|cycling|ergometer|fahrrad|treadmill|laufband|running|run|jog|walk|walking|elliptical|crosstrainer|cross trainer|stair|stepper|swim|swimming|rowing|rudern|hiit)\b/i;
const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const num = (s) => Number(String(s).replace(',', '.'));

function cardioOf(t) {
  const km = t.match(new RegExp(String.raw`${NUM}\s*(?:km|kilometers?|kilometres?|kilos?\b)`));
  const clock = t.match(/\b(\d{1,2}):(\d{2})\b/);
  const minutes = t.match(new RegExp(String.raw`${NUM}\s*(?:mins?|minutes?|minuten)\b`));
  const kcal = t.match(new RegExp(String.raw`${NUM}\s*(?:calories|kcal|cal)\b`));
  const bpm = t.match(/bpm\s*(\d{2,3})|(\d{2,3})\s*bpm/);
  return {
    km: km ? num(km[1]) : null,
    minutes: minutes ? num(minutes[1]) : clock ? Number(clock[1]) + Number(clock[2]) / 60 : null,
    kcal: kcal ? num(kcal[1]) : null,
    bpm: bpm ? Number(bpm[1] || bpm[2]) : null,
  };
}

/** "3x15", "15 x 3", "3 x 15 x 2" -> [{ sets, reps, sides }] in order. */
function setGroups(text) {
  const out = [];
  const re = /(\d{1,3})\s*[x×]\s*(\d{1,3})(?:\s*[x×]\s*(\d)\b)?/gi;
  let m;
  while ((m = re.exec(text))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    // Sets are the small number (usually 1–6), reps the bigger one.
    const [sets, reps] = a <= 6 && b > 6 ? [a, b] : b <= 6 && a > 6 ? [b, a] : a <= b ? [a, b] : [b, a];
    out.push({ sets, reps, sides: m[3] ? Number(m[3]) : 1 });
  }
  return out;
}

/** Weights in order: "at 12.5kg, 15kg and 17.5kg per side", "(twice, 2 sets)", "at (17, 18 and 19)". */
function weightsOf(text) {
  const t = text.toLowerCase();
  const perSide = /per (side|hand|arm|leg)|each side|pro seite/.test(t);
  const out = [];
  const kg = new RegExp(String.raw`${NUM}\s*(kg|kilo(?:s|gram)?|lbs?)\b([^,;\d]*)`, 'g');
  let m;
  while ((m = kg.exec(t))) {
    const times = /twice|2 sets\)/.test(m[3]) ? 2 : /three times|3 times/.test(m[3]) ? 3 : 1;
    for (let i = 0; i < times; i++) out.push({ weight: num(m[1]), unit: m[2].startsWith('lb') ? 'lb' : 'kg' });
  }
  if (!out.length) {
    // Machine levels: "at (17, 18 and 19)", "at 6, 7 and 8", "weight setting 3".
    const setting = t.match(/weight setting\s*(\d+)/);
    const levels = t.match(/(?:\bat|@)\s*\(?\s*(\d+(?:[.,]\d+)?(?:\s*(?:,|and|&)\s*\d+(?:[.,]\d+)?)*)\s*\)?/);
    if (setting) out.push({ weight: Number(setting[1]), unit: 'level' });
    else if (levels) for (const n of levels[1].split(/\s*(?:,|and|&)\s*/)) out.push({ weight: num(n), unit: 'level' });
  }
  if (!out.length && /bar only|just the bar|empty bar|nur stange/.test(t)) out.push({ weight: 0, unit: 'bar' });
  return { weights: out, perSide };
}

/** Notes in brackets at the end, if they're words (not numbers or a machine setting). */
function splitNote(text) {
  let rest = text;
  const notes = [];
  for (;;) {
    const m = rest.match(/\(([^()]*)\)?\s*$/);
    if (!m || m.index === 0) break;
    const inside = m[1].trim();
    const isWords = /[a-zäöü]{3,}/i.test(inside) && !/^[\d\s.,]*(?:and|&|und)[\d\s.,]*$/i.test(inside)
      && !/^(position setting|setting \d|twice|three times|machine \d|metal|rope|long bar|\d+ sets?\b)/i.test(inside);
    if (!isWords) break;
    notes.unshift(inside);
    rest = rest.slice(0, m.index).trim();
  }
  return { rest, note: notes.join(' · ') };
}

const looksLikeExercise = (line) => /\d\s*[x×]\s*\d|\b\d+(?:[.,]\d+)?\s*(?:kg|km|kilos?|mins?|minutes?|minuten|sec(?:ond)?s?|sekunden|calories|kcal|bpm|reps)\b|\bplank\b|\bbar only\b/i.test(line);

/** One line of a workout -> an exercise, or null if it's not one. */
export function parseExerciseLine(line) {
  const raw = line.trim();
  const clean = raw.replace(/^[•*·\-–]\s*/, '').trim();
  if (!clean || !looksLikeExercise(clean)) return null;
  const { rest, note } = splitNote(clean);
  // Name: before ":" or a dash; else the words before the first number.
  let name;
  let body;
  const sep = rest.match(/^([^:–—]{2,90}?)\s*(?::|\s[–—-]\s|–|—)\s*(.*)$/);
  if (sep && /[a-zäöü]/i.test(sep[1]) && !/^\d+(?:[.,]\d+)?\s*(min|minute|sec|km|kilo)/i.test(sep[1])) {
    [name, body] = [sep[1], sep[2]];
  } else {
    const firstNum = rest.search(/\d/);
    name = firstNum > 0 ? rest.slice(0, firstNum) : '';
    body = firstNum > 0 ? rest.slice(firstNum) : rest;
  }
  name = name.replace(/[\s,]*(at|@|completed)?[\s,]*$/i, '').trim();
  // No real name ("and 5kg per side", "16 mins, 6.91km"): it continues the line before.
  const unnamed = !name.replace(/\b(and|at|per|side|hand|completed|only|then|plus)\b/gi, '').replace(/[^a-zäöüß]/gi, '');
  const lower = clean.toLowerCase();
  const groups = setGroups(body);

  // Held for time: plank, hanging, wall sit.
  const timedSets = /\d\s*sets?\b/.test(lower) && /(sec(?:ond)?s?|min(?:ute)?s?) (each|per)/.test(lower);
  if ((/plank|hang|hanging|wall sit|\bhold\b/.test(lower) || timedSets) && !groups.length) {
    const secs = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:sec(?:ond)?s?|sekunden|s\b)/);
    const mins = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:min(?:ute)?s?|minuten)\b/);
    const seconds = secs ? num(secs[1]) : mins ? num(mins[1]) * 60 : null;
    const count = Number(lower.match(/(\d)\s*sets?\b/)?.[1] || 1);
    const label = unnamed ? (lower.includes('plank') ? 'Plank' : 'Hold') : name;
    return { unnamed: unnamed && !lower.includes('plank'), raw, name: label, key: exerciseKey(label), kind: 'hold', sets: Array.from({ length: count }, () => ({ seconds })), note };
  }

  // Cardio: a machine and distance or time, no sets.
  if (!groups.length && (CARDIO.test(lower) || /\bkm\b|\bbpm\b/.test(lower))) {
    const type = (lower.match(CARDIO)?.[1] ?? 'cardio').replace(/^bikes$/, 'bike');
    const key = /bike|bicycle|cycling|ergometer|fahrrad/.test(type) ? 'bike'
      : /treadmill|laufband|run|jog|walk/.test(type) ? 'treadmill' : /row|rudern/.test(type) ? 'rowing machine' : type;
    return { unnamed: unnamed && !CARDIO.test(lower), raw, name: unnamed ? key : name, key, kind: 'cardio', cardio: cardioOf(lower), sets: [], note };
  }

  if (!groups.length) {
    const reps = lower.match(/(\d+)\s*(?:reps|wdh|wiederholungen)/);
    if (reps) groups.push({ sets: 1, reps: Number(reps[1]), sides: 1 });
  }
  if (!groups.length) return { unnamed, raw, name: name || clean, key: exerciseKey(name || clean), kind: 'other', sets: [], note };

  const { weights, perSide } = weightsOf(body);
  const sets = [];
  for (const g of groups) for (let i = 0; i < g.sets; i++) sets.push({ reps: g.reps, ...(g.sides > 1 ? { sides: g.sides } : {}) });
  // Weights go to the sets in order; if there are fewer, the last one repeats.
  sets.forEach((s, i) => {
    const w = weights[Math.min(i, weights.length - 1)];
    if (w) { s.weight = w.weight; s.unit = w.unit; }
    if (perSide && s.unit === 'kg') s.perSide = true;
  });
  return { unnamed, raw, name, key: exerciseKey(name), kind: 'strength', sets, note };
}

/** "About 90 minutes", "an hour and 15 mins", "hour and a half" -> minutes, or null. */
export function durationOf(text) {
  const t = text.toLowerCase();
  if (!/(min|hour|stunde)/.test(t)) return null;
  const hours = /hour and a half|1\.5 hours|anderthalb/.test(t) ? 90 : /\b(an|one|1) hour\b/.test(t) ? 60 : /\b(two|2) hours\b/.test(t) ? 120 : 0;
  const mins = t.match(/(\d{1,3})\s*(?:min|mins|minutes|minuten)\b/);
  if (hours && mins && /hour and \d/.test(t)) return hours + Number(mins[1]);
  if (mins) return Number(mins[1]);
  return hours || null;
}

/**
 * The whole journal -> { workouts: [{ date, title, minutes, exercises, notes, raw }], skipped }.
 * Lines before the first date are skipped (and counted).
 */
export function parseJournal(text) {
  // A bracket left open at the end of a line continues on the next one.
  const lines = [];
  // So does a line that starts mid-set ("x16 at 45kg" after "...: 1").
  let lastText = -1;
  for (const l of String(text || '').replace(/\r/g, '').split('\n')) {
    const prev = lastText >= 0 ? lines[lastText] : '';
    const open = (prev.match(/\(/g) || []).length - (prev.match(/\)/g) || []).length;
    const t = l.trim();
    if (t && prev && !parseDateLine(t) && (open > 0 || /^[x×]\s*\d/i.test(t))) {
      lines[lastText] = `${prev.trimEnd()}${/^[x×]/i.test(t) ? '' : ' '}${t}`;
      continue;
    }
    lines.push(l);
    if (t) lastText = lines.length - 1;
  }
  const workouts = [];
  let current = null;
  let skipped = 0;
  for (const rawLine of lines) {
    const line = rawLine.replace(/ /g, ' ').trim();
    if (!line) continue;
    const d = parseDateLine(line, current?.date ?? null);
    if (d) {
      current = { date: d.date, title: '', minutes: null, exercises: [], notes: [], raw: [line] };
      workouts.push(current);
      if (d.rest) {
        const ex = parseExerciseLine(d.rest);
        if (ex) current.exercises.push(ex); else current.title = d.rest.replace(/:$/, '');
      }
      continue;
    }
    if (!current) { skipped += 1; continue; }
    current.raw.push(line);
    // A whole line in brackets is a note ("(About 90 minutes today)").
    if (/^\(.*\)\.?$/.test(line)) {
      const words = line.replace(/^\(|\)\.?$/g, '').trim();
      current.notes.push(words);
      current.minutes ??= durationOf(words);
      continue;
    }
    const ex = parseExerciseLine(line);
    const prev = current.exercises.at(-1);
    if (ex && ex.unnamed && prev && prev.raw.length < 600) {
      // Continues the line before ("Bike:" then "16 mins, 6.91km"; a weight list split over two lines).
      const merged = parseExerciseLine(`${prev.raw.replace(/:?\s*$/, ':')} ${line}`);
      if (merged) {
        current.exercises[current.exercises.length - 1] = { ...merged, unnamed: false };
        continue;
      }
    }
    if (ex) {
      current.exercises.push(ex);
      continue;
    }
    const words = line.replace(/:$/, '').trim();
    if (/:$/.test(line) && words.split(/\s+/).length <= 7) {
      // A heading: the workout title, or an exercise whose numbers follow on the next line.
      current.exercises.push({ raw: line, name: words, key: exerciseKey(words), kind: 'strength', sets: [], note: '' });
    } else if (!current.title && !current.exercises.length && words.split(/\s+/).length <= 8 && !/[.!?]$/.test(words)) {
      current.title = words;
    } else {
      current.notes.push(line);
      current.minutes ??= /^\(?(about|a little|around|ca\.?|roughly|quick)/i.test(line) ? durationOf(line) : null;
    }
  }
  // Headings that never got numbers become the title or notes.
  for (const w of workouts) {
    w.exercises = w.exercises.filter((e) => {
      const empty = e.kind === 'strength' && !e.sets.length;
      if (empty && !w.title) w.title = e.name;
      else if (empty && e.name !== w.title) w.notes.push(e.raw);
      return !empty;
    }).map(({ unnamed, ...e }) => e);
  }
  // The same day written twice: merge.
  const byDate = new Map();
  for (const w of workouts) {
    const prev = byDate.get(w.date);
    if (prev) {
      prev.exercises.push(...w.exercises);
      prev.notes.push(...w.notes);
      prev.raw.push(...w.raw);
      prev.title ||= w.title;
      prev.minutes ??= w.minutes;
    } else byDate.set(w.date, w);
  }
  return { workouts: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), skipped };
}
