// Progress: weeks, months, muscle balance, and per-exercise charts and records.

import { esc, onAction, onForm, toast } from '../ui.js';
import { trainerReport, trainerPrompt } from '../trainer.js';
import { addDays, fmtDate } from '../dates.js';
import { GROUP, GROUPS, TYPE, typeOf } from '../exercises.js';
import {
  exerciseHistory, exerciseIndex, exerciseLine, groupBalance, nextHint, perWeek, recordsIn, weekOf, weekStreak,
} from '../workouts.js';

const stat = (value, label) => `<div class="stat"><div class="stat-value">${esc(value)}</div><div class="stat-label">${esc(label)}</div></div>`;
const short = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', year: '2-digit' });

/** Single-series columns with the value on top and a hover title. */
function columns(items, unit) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return `<div class="cols" role="img" aria-label="${esc(items.map((i) => `${i.title}: ${i.value} ${unit}`).join(', '))}">
    ${items.map((i) => `<div class="col${i.current ? ' col-today' : ''}" title="${esc(`${i.title}: ${i.value} ${unit}`)}">
      <span class="col-value">${i.value || ''}</span>
      <span class="col-track"><span class="col-fill" style="height:${(i.value / max) * 100}%"></span></span>
      <span class="col-label">${esc(i.label)}</span></div>`).join('')}
  </div>`;
}

/** Horizontal bars, one per row, value as text. */
function hbars(rows, unit) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<ul class="hbars">${rows.map((r) => `<li title="${esc(`${r.label}: ${r.value} ${unit}`)}">
    <span class="hb-label">${esc(r.label)}</span>
    <span class="hb-track"><span class="hb-fill${r.dim ? ' dim' : ''}" style="width:${(r.value / max) * 100}%"></span></span>
    <span class="hb-value">${r.value}</span></li>`).join('')}</ul>`;
}

/**
 * One line, one series: top weight per session. Points carry a hover title;
 * the table below has every number, so nothing depends on the picture.
 */
function lineChart(points, unitLabel) {
  if (points.length < 2) return '';
  const W = 640, H = 200, L = 40, R = 12, T = 12, B = 26;
  const xs = points.map((p) => new Date(`${p.date}T12:00:00Z`).getTime());
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const vs = points.map((p) => p.value);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const pad = (hi - lo) * 0.1;
  lo = Math.max(0, lo - pad); hi += pad;
  const X = (t) => L + ((t - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const Y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v * 2) / 2);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ');
  const years = [...new Set(points.map((p) => p.date.slice(0, 4)))];
  return `<svg class="line-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Top ${esc(unitLabel)} per session, ${esc(short(points[0].date))} to ${esc(short(points.at(-1).date))}: ${vs[0]} to ${vs.at(-1)}">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${years.map((y) => { const t = new Date(`${y}-01-01T12:00:00Z`).getTime(); return t >= x0 && t <= x1 ? `<line class="grid" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}"/><text class="axis" x="${X(t) + 3}" y="${H - 8}">${y}</text>` : ''; }).join('')}
    ${X(new Date(`${years[1] || '9999'}-01-01T12:00:00Z`).getTime()) - L > 60 || years.length === 1 ? `<text class="axis" x="${L + 3}" y="${H - 8}">${years[0]}</text>` : ''}
    <path class="line" d="${path}"/>
    ${points.map((p, i) => `<g class="pt"><circle class="hit" cx="${X(xs[i])}" cy="${Y(p.value)}" r="10"/><circle class="dot" cx="${X(xs[i])}" cy="${Y(p.value)}" r="${p.pr ? 5 : 3.5}"${p.pr ? ' data-pr' : ''}/><title>${esc(`${fmtDate(p.date)}: ${p.label}${p.pr ? ' 🏆' : ''}`)}</title></g>`).join('')}
  </svg>`;
}

function exerciseView(state, key) {
  const hist = exerciseHistory(state.workouts, key);
  if (!hist.length) return `<p class="empty">No history for that exercise. <a href="#/progress">Back</a></p>`;
  const last = hist.at(-1);
  const g = GROUP[(exerciseIndex(state.workouts).find((x) => x.key === key) || {}).group || 'other'];
  const unit = [...hist].reverse().find((h) => h.top)?.top.unit;
  const prKeys = new Set();
  for (const h of hist) if (recordsIn(state.workouts, state.workouts.find((w) => w.id === h.workoutId) || { exercises: [] }).some((r) => r.key === key)) prKeys.add(h.workoutId);
  const points = hist.filter((h) => h.top && h.top.unit === unit).map((h) => ({
    date: h.date, value: h.top.weight, pr: prKeys.has(h.workoutId),
    label: `${h.top.weight}${unit === 'level' ? ' (level)' : unit === 'lb' ? 'lb' : 'kg'} × ${h.top.reps}${h.top.perSide ? ' per side' : ''}`,
  }));
  const best = points.reduce((m, p) => (p.value > (m?.value ?? -1) ? p : m), null);
  const hint = nextHint(hist);
  const unitLabel = unit === 'level' ? 'machine level' : unit === 'lb' ? 'lb' : 'kg';
  return `
    <p><a href="#/progress">← All exercises</a></p>
    <h1>${esc(last.exercise.name)} <span class="pill">${g.emoji} ${esc(g.label)}</span></h1>
    <div class="stats">
      ${stat(hist.length, 'times done')}
      ${best ? stat(best.label, `best · ${short(best.date)}`) : ''}
      ${stat(short(hist[0].date), 'first time')}
      ${stat(short(last.date), 'last time')}
    </div>
    ${hint ? `<section class="card"><p class="hint hint-${hint.kind}">${hint.kind === 'up' ? '↑' : hint.kind === 'care' ? '⚠️' : '→'} Next time: ${esc(hint.text)}</p></section>` : ''}
    ${points.length > 1 ? `<section class="card"><h2>Top ${esc(unitLabel)} per session</h2>${lineChart(points, unitLabel)}<p class="muted small">Bigger dots are records 🏆. Hover a dot for the set.</p></section>` : ''}
    <section class="card"><h2>Every session</h2>
      <table class="table"><thead><tr><th>Date</th><th>What you did</th></tr></thead><tbody>
        ${[...hist].reverse().map((h) => `<tr><td>${esc(short(h.date))}${prKeys.has(h.workoutId) ? ' 🏆' : ''}</td><td class="left">${esc(exerciseLine(h.exercise).replace(/^[^:]*:\s*/, ''))}</td></tr>`).join('')}
      </tbody></table>
    </section>`;
}

/** The trainer's review: trends, strengths, weak spots, direction, and an AI trainer. */
function trainerCard(state, today) {
  if (!state.workouts.length) return '';
  const r = trainerReport(state.workouts, today, state.settings.weeklyGoal || 3);
  const list = (items) => (items.length ? `<ul class="list compact">${items.map((s) => `<li class="small">${esc(s)}</li>`).join('')}</ul>` : '<p class="small muted">Nothing stands out.</p>');
  const arrow = { up: '↑', down: '↓', plateau: '→', flat: '→' };
  const saved = state.trainer;
  return `<section class="card trainer">
    <h2>🧑‍🏫 Trainer review <span class="muted small">last 8 weeks</span></h2>
    <div class="trainer-cols">
      <div><h3>💪 Strengths</h3>${list(r.strengths)}</div>
      <div><h3>⚠️ Weak spots</h3>${list(r.weaknesses)}</div>
      <div><h3>🧭 Direction</h3>${list(r.directions)}</div>
    </div>
    ${r.trends.length ? `<details><summary>Trends per exercise (${r.trends.length})</summary>
      <table class="table"><thead><tr><th class="left">Exercise</th><th>8–12 weeks ago</th><th>Last 4 weeks</th><th>Change</th></tr></thead><tbody>
      ${r.trends.map((x) => `<tr><td class="left"><a href="#/progress?k=${encodeURIComponent(x.key)}">${esc(x.name)}</a></td><td>${esc(x.from)}</td><td>${esc(x.to)}</td>
        <td class="trend-${x.status}">${arrow[x.status]} ${x.change > 0 ? '+' : ''}${x.change} %${x.status === 'plateau' ? ' (stuck)' : ''}</td></tr>`).join('')}
      </tbody></table><p class="small muted">Change in your best estimated 1-rep max (or machine level). Up from +2.5 %, down from −5 %.</p></details>` : ''}
    <h3>🤖 Ask an AI trainer</h3>
    <p class="small">A detailed question with your trends, balance and the last 8 weeks of workouts (your own notes included). Paste it into ChatGPT or Claude for a full trainer’s review and a plan for the next 4–8 weeks.</p>
    <div class="buttons">
      <button class="btn btn-primary" data-action="ai-ask" data-to="https://chatgpt.com/">Copy question, open ChatGPT</button>
      <button class="btn" data-action="ai-ask" data-to="https://claude.ai/new">…or Claude</button>
    </div>
    <details class="ai-q"><summary>See the question</summary><textarea class="ai-prompt" rows="10" readonly>${esc(trainerPrompt(state, today, r))}</textarea></details>
    <form class="form" data-form="trainer-ai">
      <label>Paste the answer here to keep it${saved?.date ? ` <span class="muted small">(saved ${esc(short(saved.date))})</span>` : ''}
        <textarea name="answer" rows="${saved?.ai ? 8 : 3}" placeholder="The AI trainer's answer">${esc(saved?.ai || '')}</textarea></label>
      <div class="buttons"><button class="btn">Save answer</button></div>
    </form>
  </section>`;
}

function overview(state, today) {
  const goal = state.settings.weeklyGoal || 3;
  const wk = weekStreak(state.workouts, today, goal);
  const ws = state.workouts;
  const year = ws.filter((w) => w.date.startsWith(today.slice(0, 4))).length;

  // Last 12 months.
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i);
    const m = d.toISOString().slice(0, 7);
    months.push({ label: fmtDate(`${m}-01`, { month: 'narrow' }), title: fmtDate(`${m}-01`, { month: 'long', year: 'numeric' }), value: ws.filter((w) => w.date.startsWith(m)).length, current: i === 0 });
  }
  // Last 12 weeks, as dots: met the goal or not.
  const weeks = perWeek(ws);
  const weekDots = [];
  for (let i = 11; i >= 0; i--) {
    const w = addDays(weekOf(today), -7 * i);
    const n = weeks[w] || 0;
    weekDots.push(`<span class="wdot${n >= goal ? ' met' : n ? ' some' : ''}" title="Week of ${esc(fmtDate(w))}: ${n} workout${n === 1 ? '' : 's'}">${n || ''}</span>`);
  }
  const bal = groupBalance(ws, today, 28);
  const balRows = GROUPS.filter((g) => g.id !== 'other').map((g) => ({ label: `${g.emoji} ${g.label}`, value: bal[g.id] || 0 }));
  const zero = balRows.filter((r) => !r.value && !/Cardio|rehab/.test(r.label)).map((r) => r.label.replace(/^\S+ /, ''));
  const types = {};
  for (const w of ws.filter((x) => x.date > addDays(today, -90))) types[w.type || typeOf(w)] = (types[w.type || typeOf(w)] || 0) + 1;
  const idx = exerciseIndex(ws);
  const recent = ws.filter((w) => w.date > addDays(today, -60)).flatMap((w) => recordsIn(ws, w).map((r) => ({ ...r, date: w.date }))).reverse().slice(0, 6);

  return `
    <h1>Progress</h1>
    <div class="stats">
      ${stat(`${wk.done}/${goal}`, 'this week')}
      ${stat(`🔥 ${wk.current}`, `weeks in a row · best ${wk.best}`)}
      ${stat(year, `workouts in ${today.slice(0, 4)}`)}
      ${stat(ws.length, 'workouts in total')}
    </div>
    ${trainerCard(state, today)}
    <section class="card"><h2>Last 12 weeks</h2><div class="wdots">${weekDots.join('')}</div>
      <p class="muted small">Green: ${goal}+ workouts (your weekly goal). Number: workouts that week.</p></section>
    ${recent.length ? `<section class="card"><h2>🏆 Recent records</h2><ul class="list">${recent.map((r) => `<li class="small"><a href="#/progress?k=${encodeURIComponent(r.key)}">${esc(r.text)}</a> <span class="muted">· ${esc(short(r.date))}</span></li>`).join('')}</ul></section>` : ''}
    <div class="grid">
      <section class="card"><h2>Workouts per month</h2>${columns(months, 'workouts')}</section>
      <section class="card"><h2>Sets per muscle group, last 4 weeks</h2>${hbars(balRows, 'sets')}
        ${zero.length && ws.length ? `<p class="small muted">Nothing for ${esc(zero.join(', '))} lately${zero.includes('Legs') ? ' (fine if that’s on purpose for your knee)' : ''}.</p>` : ''}</section>
    </div>
    ${Object.keys(types).length ? `<section class="card"><h2>Kinds of workout, last 90 days</h2>${hbars(Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ label: TYPE[t]?.label ?? t, value: n })), 'workouts')}</section>` : ''}
    <h2>Exercises</h2>
    ${GROUPS.map((g) => ({ g, items: idx.filter((x) => x.group === g.id) })).filter((x) => x.items.length).map(({ g, items }) => `
      <section class="card"><h2>${g.emoji} ${esc(g.label)} <span class="muted small">${items.length}</span></h2>
        <ul class="list ex-index">${items.map((x) => {
          const h = exerciseHistory(ws, x.key);
          const top = [...h].reverse().find((y) => y.top)?.top;
          return `<li><a class="row" href="#/progress?k=${encodeURIComponent(x.key)}">
            <span>${esc(x.name)} <span class="muted small">· ${x.count}×</span></span>
            <span class="muted small">${top ? `${top.weight}${top.unit === 'level' ? ' lvl' : top.unit === 'bar' ? ' bar' : 'kg'} × ${top.reps} · ` : ''}${esc(short(x.last))}</span></a></li>`;
        }).join('')}</ul></section>`).join('') || '<p class="empty">Log or import workouts to see your progress.</p>'}`;
}

export function render(root, ctx) {
  const key = ctx.params().get('k');
  root.innerHTML = key ? exerciseView(ctx.state, key) : overview(ctx.state, ctx.today());
  onAction(root, {
    async 'ai-ask'(el) {
      const box = root.querySelector('.ai-prompt');
      try {
        await navigator.clipboard.writeText(box.value);
        toast('Question copied: paste it into the chat');
      } catch {
        root.querySelector('.ai-q').open = true;
        box.select();
        toast('Copy the question from the box, then paste it into the chat');
      }
      window.open(el.dataset.to, '_blank', 'noopener');
    },
  });
  onForm(root, {
    'trainer-ai': (v) => ctx.update((s) => { s.trainer = { ai: String(v.answer || '').trim(), date: ctx.today() }; }, 'Trainer’s answer saved'),
  });
}
