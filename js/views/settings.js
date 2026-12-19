// Settings: import from your notes, export (text, AI, backup), goals, sync.

import { download, esc, onAction, onForm, toast } from '../ui.js';
import { fmtDate } from '../dates.js';
import { applyImport, defaultState, exportJSON, importJSON, planImport } from '../store.js';
import { fileText } from '../docx.js';
import { journalText } from '../workouts.js';
import { aiMarkdown } from '../ai.js';
import { TYPE } from '../exercises.js';
import { copyText } from './copy.js';

let pending = null; // the import being previewed

function syncCard(ctx) {
  const s = ctx.syncStatus();
  const when = s.lastOk ? new Date(s.lastOk).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : null;
  return `<section class="card">
      <h2>Sync</h2>
      ${s.on ? `<p class="small">On, through Shift Rhythm's sync on this device: your workouts go into the same secret gist, encrypted with the same passphrase, and reach your other devices. Your home server backs it up every night. ${when ? `Last synced ${when}.` : ''}</p>
        ${s.error ? `<p class="small"><strong>Problem:</strong> ${esc(s.error)}</p>` : ''}
        <div class="buttons"><button class="btn" data-action="sync-now"${s.busy ? ' disabled' : ''}>Sync now</button></div>`
      : `<p class="small">Off. Workout Log syncs through Shift Rhythm: set up sync in <a href="../shift-rhythm/#/settings">Shift Rhythm → Settings → Sync</a> in this browser. There's nothing to enter here.</p>`}
    </section>`;
}

function previewCard() {
  if (!pending) return '';
  const p = pending;
  const ws = p.workouts;
  if (!ws.length) return `<section class="card card-warn"><p class="small">No workouts found. Each workout needs a date line like <code>17th December 2026:</code> or <code>17.12.2026</code>.</p></section>`;
  const sample = ws.at(-1);
  const types = {};
  for (const w of ws) types[w.type] = (types[w.type] || 0) + 1;
  return `<section class="card card-ok">
    <h2>Found ${ws.length} workouts</h2>
    <p class="small">${esc(fmtDate(ws[0].date, { day: 'numeric', month: 'short', year: 'numeric' }))} to ${esc(fmtDate(sample.date, { day: 'numeric', month: 'short', year: 'numeric' }))} ·
      ${ws.reduce((n, w) => n + w.exercises.length, 0)} exercises ·
      ${Object.entries(types).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${esc(TYPE[t]?.label ?? t)} ${n}`).join(', ')}</p>
    <p class="small">${p.added} new${p.replaced ? `, ${p.replaced} updated` : ''}${p.kept ? `, ${p.kept} skipped because you logged that day in the app` : ''}.</p>
    <details><summary>Check the newest one (${esc(sample.date)})</summary>
      <ul class="small">${sample.exercises.map((e) => `<li><strong>${esc(e.name)}</strong>: ${e.kind === 'cardio' ? esc(Object.entries(e.cardio).filter(([, v]) => v != null).map(([k, v]) => `${v} ${k}`).join(', ')) : esc(e.sets.map((s) => (s.seconds != null ? `${s.seconds}s` : `${s.reps}${s.weight != null ? ` @ ${s.weight}${s.unit === 'kg' ? 'kg' : ` ${s.unit}`}` : ''}`)).join(' · '))}${e.note ? ` <span class="muted">(${esc(e.note)})</span>` : ''}</li>`).join('')}</ul>
    </details>
    <div class="buttons"><button class="btn btn-primary" data-action="do-import">Import ${ws.length} workouts</button><button class="btn btn-ghost" data-action="cancel-import">Cancel</button></div>
  </section>`;
}

export function render(root, ctx) {
  const { state } = ctx;
  root.innerHTML = `
    <h1>Settings</h1>

    <section class="card" id="import">
      <h2>Import from your notes</h2>
      <p class="small">Open the file your notes app exports (.docx or .txt), or paste the text. Dates like <em>17th December 2026:</em> start a workout; lines like <em>Bench press: 2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side (slow ending)</em> become sets. Importing again later updates those days and keeps what you logged here.</p>
      <div class="buttons"><label class="btn">Open .docx or .txt<input type="file" accept=".docx,.txt,.md,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-notes-file hidden></label></div>
      <form class="form" data-form="paste">
        <label>Or paste<textarea name="text" rows="4" placeholder="17th December 2026:&#10;&#10;Chest and Triceps (push):&#10;&#10;Bench press: 2x13 and 1x10 at 12.5kg, 15kg and 17.5kg per side"></textarea></label>
        <div class="buttons"><button class="btn">Read it</button></div>
      </form>
    </section>
    ${previewCard()}

    <section class="card">
      <h2>Export</h2>
      <p class="small"><strong>As text</strong> uses the same format as your notes, so you can paste it back into the same note.
        <strong>For AI</strong> is one file with a summary and every workout. Give it to Claude and ask what to change.</p>
      <div class="buttons">
        <button class="btn" data-action="copy-all">Copy all as text</button>
        <button class="btn" data-action="txt">Download text (.txt)</button>
        <button class="btn" data-action="ai">Download for AI (.md)</button>
        <button class="btn" data-action="copy-ai">Copy for AI</button>
      </div>
    </section>

    <section class="card">
      <form class="form" data-form="prefs">
        <div class="form-row">
          <label>Workouts a week (goal)<input type="number" name="weeklyGoal" min="1" max="14" value="${state.settings.weeklyGoal ?? 3}"></label>
          <label>Rest timer (seconds)<input type="number" name="restSeconds" min="0" max="600" step="15" value="${state.settings.restSeconds ?? 90}"></label>
          <label>Theme<select name="theme">
            ${['auto', 'dark', 'light'].map((t) => `<option value="${t}"${state.settings.theme === t ? ' selected' : ''}>${t === 'auto' ? 'Same as device' : t[0].toUpperCase() + t.slice(1)}</option>`).join('')}
          </select></label>
        </div>
        <div class="buttons"><button class="btn btn-primary">Save</button></div>
      </form>
    </section>

    ${syncCard(ctx)}

    <section class="card">
      <h2>Backup</h2>
      <p class="small">Everything is saved in this browser${ctx.syncStatus().on ? ' and in your encrypted sync gist' : ''}. A backup file has everything, including what the text export leaves out.</p>
      <div class="buttons">
        <button class="btn" data-action="export">Export backup (.json)</button>
        <label class="btn">Restore backup<input type="file" accept="application/json,.json" data-import hidden></label>
        <button class="btn btn-danger" data-action="reset">Delete everything</button>
      </div>
      ${ctx.demo ? '<p class="small muted">Demo mode: changes here aren\'t saved.</p>' : ''}
    </section>

    <section class="card">
      <h2>About</h2>
      <p class="small">Workout Log v1.0. Reads the workout journal you keep in your notes, tracks new workouts set by set, and writes them back in the same format.
        <a href="https://github.com/ShadyKadry/workout-log">Source on GitHub</a> (MIT).</p>
    </section>
  `;
  textarea(root);

  const preview = (text) => {
    pending = planImport(state, text);
    ctx.render();
    document.querySelector('.card-ok, .card-warn')?.scrollIntoView({ block: 'center' });
  };
  onForm(root, {
    paste: (v) => (v.text ? preview(v.text) : toast('Paste your workouts first')),
    prefs: (v) => ctx.update((s) => {
      s.settings.weeklyGoal = Math.max(1, v.weeklyGoal || 3);
      s.settings.restSeconds = Math.max(0, v.restSeconds ?? 90);
      s.settings.theme = v.theme;
    }, 'Saved'),
  });
  const buffer = root.querySelector('[data-copy-buffer]');
  onAction(root, {
    'do-import': () => {
      const n = pending.workouts.length;
      ctx.update((s) => applyImport(s, pending), `Imported ${n} workouts`);
      pending = null;
      ctx.render();
    },
    'cancel-import': () => { pending = null; ctx.render(); },
    'copy-all': () => { buffer.value = journalText(state.workouts); copyText(buffer.value, buffer).then((ok) => ok && toast('Copied all workouts')); },
    txt: () => download(`workouts-${ctx.today()}.txt`, journalText(state.workouts), 'text/plain'),
    ai: () => download(`workouts-for-ai-${ctx.today()}.md`, aiMarkdown(state, ctx.today()), 'text/markdown'),
    'copy-ai': () => { buffer.value = aiMarkdown(state, ctx.today()); copyText(buffer.value, buffer).then((ok) => ok && toast('Copied. Paste it into a chat with Claude.')); },
    'sync-now': () => ctx.syncNow(),
    export: () => download(`workout-log-backup-${ctx.today()}.json`, exportJSON(state)),
    reset: () => {
      if (confirm('Delete all workouts on this device? Export a backup first if you might want them.')) ctx.replace(defaultState(), 'Everything deleted');
    },
  });
  root.querySelector('[data-notes-file]').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      preview(await fileText(file));
    } catch (err) {
      toast(`Couldn't read that file: ${err.message}`);
    }
  });
  root.querySelector('[data-import]').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const next = importJSON(await file.text());
      if (confirm(`Replace what's here with the backup (${next.workouts.length} workouts)?`)) ctx.replace(next, 'Backup restored');
    } catch (err) {
      toast(`Couldn't restore: ${err.message}`);
    }
  });
}

function textarea(root) {
  const t = document.createElement('textarea');
  t.className = 'sr-only';
  t.dataset.copyBuffer = '';
  t.setAttribute('aria-hidden', 'true');
  t.tabIndex = -1;
  root.append(t);
}
