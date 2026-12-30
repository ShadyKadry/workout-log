import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncOnce, joinTracker } from '../js/sync.js';

test('a device that joins existing sync takes the synced copy, even if its own is newer', async () => {
  const stored = new Map();
  const storage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v) };
  const remote = { updatedAt: 100, big: true };
  let pushes = 0;
  const f = async (url, init) => {
    if (init?.method === 'PATCH') pushes++;
    return { ok: true, json: async () => ({ files: { 'x.json': { content: JSON.stringify(remote) } } }) };
  };
  const config = { token: 't', gistId: 'g', joinedAt: 5 };
  const local = { updatedAt: 999 };
  const tab = joinTracker('x.json', storage);
  const oldTab = joinTracker('x.json', storage);
  assert.equal(tab.needed({ token: 't', gistId: 'g' }), false, 'devices set up before this keep last write wins');
  assert.equal(tab.needed(config), true);
  assert.deepEqual(await syncOnce('x.json', config, local, f, { join: true }), { action: 'pull', remote, base: remote });
  assert.equal(pushes, 0);
  tab.done(config, local);
  assert.deepEqual(JSON.parse(stored.get('x.json:before-join')), local);
  assert.equal(tab.needed(config), false);
  assert.equal(oldTab.needed(config), true, 'a tab that was already open joins too');
  assert.equal(joinTracker('x.json', storage).needed(config), false);
  assert.equal((await syncOnce('x.json', config, local, f)).action, 'push');
});
