import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedConfig, syncOnce, decide } from '../js/sync.js';

const memStorage = (data = {}) => ({ getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });

/** A fake GitHub gist API holding one gist. */
function fakeGist(files = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET' });
    if (init.method === 'PATCH') {
      for (const [name, f] of Object.entries(JSON.parse(init.body).files)) files[name] = f.content;
    }
    return { ok: true, json: async () => ({ files: Object.fromEntries(Object.entries(files).map(([n, c]) => [n, { content: c }])) }) };
  };
  return { files, calls, fetchImpl };
}

test('uses Shift Rhythm’s sync settings from the same site', () => {
  assert.equal(sharedConfig(memStorage()), null);
  assert.equal(sharedConfig(memStorage({ 'shift-rhythm:sync': '{"token":"t"}' })), null, 'needs a gist id too');
  assert.deepEqual(sharedConfig(memStorage({ 'shift-rhythm:sync': '{"token":"t","gistId":"abc"}' })), { token: 't', gistId: 'abc' });
});

test('first sync uploads only this app’s file and leaves Shift Rhythm’s alone', async () => {
  const g = fakeGist({ 'shift-rhythm.json': '{"keep":true}' });
  const r = await syncOnce('workout-log.json', { token: 't', gistId: 'g' }, { updatedAt: 5, topics: [] }, g.fetchImpl);
  assert.equal(r.action, 'push');
  assert.equal(g.files['shift-rhythm.json'], '{"keep":true}');
  assert.equal(JSON.parse(g.files['workout-log.json']).updatedAt, 5);
});

test('newer remote data is pulled; encrypted with the shared passphrase', async () => {
  const config = { token: 't', gistId: 'g', passphrase: 'correct horse' };
  const g = fakeGist();
  await syncOnce('workout-log.json', config, { updatedAt: 9, topics: ['x'] }, g.fetchImpl);
  assert.ok(JSON.parse(g.files['workout-log.json']).shiftRhythmEncrypted, 'stored encrypted');
  const r = await syncOnce('workout-log.json', config, { updatedAt: 1 }, g.fetchImpl);
  assert.equal(r.action, 'pull');
  assert.deepEqual(r.remote.topics, ['x']);
});

test('a wrong passphrase never uploads', async () => {
  const g = fakeGist();
  await syncOnce('workout-log.json', { token: 't', gistId: 'g', passphrase: 'right' }, { updatedAt: 1 }, g.fetchImpl);
  const before = g.files['workout-log.json'];
  await assert.rejects(syncOnce('workout-log.json', { token: 't', gistId: 'g', passphrase: 'wrong' }, { updatedAt: 99 }, g.fetchImpl));
  assert.equal(g.files['workout-log.json'], before);
  assert.equal(decide({ updatedAt: 1 }, { updatedAt: 1 }), 'same');
});

