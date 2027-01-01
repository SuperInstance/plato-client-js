import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PlatoRoom,
  isTrustTile,
  isEmergenceTile,
  isZhcTile,
  isCaptainDecisionTile,
  isInquiryTile,
  makeTrustTile,
  makeEmergenceTile,
} from '../dist/index.js';

const trust = () => makeTrustTile({ from: 'agent-a', to: 'agent-b', value: 0.5 });
const emergence = () => makeEmergenceTile({ beta_one: 3, V: 4, E: 6, threshold: 2, detected: true });

test('makeTrustTile stamps type and timestamp', () => {
  const t = trust();
  assert.equal(t.type, 'trust');
  assert.equal(t.data.to, 'agent-b');
  assert.equal(t.data.value, 0.5);
  assert.ok(typeof t.timestamp === 'number');
  assert.ok(isTrustTile(t));
});

test('makeEmergenceTile detects per schema', () => {
  const t = emergence();
  assert.equal(t.type, 'emergence');
  assert.ok(isEmergenceTile(t));
  assert.ok(!isTrustTile(t));
});

test('type guards reject foreign shapes', () => {
  const fake = { type: 'trust', data: {} };
  assert.ok(!isZhcTile(fake));
  assert.ok(!isCaptainDecisionTile(fake));
  assert.ok(!isInquiryTile(fake));
});

test('failed submit queues the tile; join drains it when the gate returns', async () => {
  let online = false;
  const posts = [];
  globalThis.fetch = async (url, init) => {
    if (!online) throw new Error('connection refused');
    if (String(url).includes('/status')) {
      return { ok: true, status: 200, json: async () => ({ agents: [], tile_count: 0 }) };
    }
    if (init?.method === 'POST') posts.push({ url: String(url), method: init.method });
    return { ok: true, status: 200, json: async () => ({ id: 't1' }) };
  };
  const room = new PlatoRoom({ url: 'http://127.0.0.1:9', room: 'room-x', pollInterval: 60000 });
  await assert.rejects(() => room.submitTile(trust()));
  assert.equal(posts.length, 0);
  online = true;
  await room.join();
  assert.equal(posts.length, 1, 'join must drain the queued tile exactly once');
  assert.equal(posts[0].method, 'POST');
  assert.ok(posts[0].url.endsWith('/room/room-x/tiles'));
  await room.leave();
});
