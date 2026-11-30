import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import WebSocket from 'ws';
import { createGameServer } from '../server/index.js';
import { PALETTE, PIXELS, similarity, DEFAULT_DURATION, SCAN_DURATION, artDimensions } from '../shared/game.js';

async function setup(t) {
  const game = createGameServer({ port: 0, roundTick: 10 });
  const address = await game.listen();
  const clients = [];
  t.after(async () => { clients.forEach(c => c.ws.terminate()); await game.close(); });
  async function connect() {
    const ws = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    const queue = [], waiting = [];
    ws.on('message', data => {
      const m = JSON.parse(data);
      const index = waiting.findIndex(w => w.predicate(m));
      if (index >= 0) { const w = waiting.splice(index, 1)[0]; clearTimeout(w.timer); w.resolve(m); }
      else queue.push(m);
    });
    await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    const client = {
      ws, send: m => ws.send(JSON.stringify(m)),
      next(predicate) {
        const callsite = new Error('Awaited here');
        const i = queue.findIndex(predicate);
        if (i >= 0) return Promise.resolve(queue.splice(i, 1)[0]);
        return new Promise((resolve, reject) => {
          const w = { predicate, resolve, timer: setTimeout(() => { waiting.splice(waiting.indexOf(w), 1); callsite.message = 'Timed out waiting for message; queued: ' + JSON.stringify(queue.map(m => ({ type:m.type, message:m.message, phase:m.room?.phase, players:m.room?.players.length }))); reject(callsite); }, 2500) };
          waiting.push(w);
        });
      },
    };
    clients.push(client); return client;
  }
  return { game, connect };
}
const state = phase => m => m.type === 'state' && m.room.phase === phase;
test('three players synchronize pixels and finish with server-owned scores; fourth player is rejected', async t => {
  const { connect } = await setup(t);
  const host = await connect(), p2 = await connect(), p3 = await connect(), p4 = await connect();
  host.send({type:'create', name:'梵糕'});
  const joined = await host.next(m => m.type === 'joined'), code = joined.room.code;
  p2.send({type:'join', code, name:'毕加索粉'}); const j2 = await p2.next(m => m.type === 'joined');
  p3.send({type:'join', code, name:'蒙克'}); await p3.next(m => m.type === 'joined');
  p4.send({type:'join', code, name:'第四人'}); assert.match((await p4.next(m => m.type === 'error')).message, /坐满/);
  p2.send({type:'start'}); assert.match((await p2.next(m => m.type === 'error')).message, /房主/);
  host.send({type:'start'}); assert.match((await host.next(m => m.type === 'error')).message, /准备/);
  p2.send({type:'ready'}); p3.send({type:'ready'});
  await host.next(m => state('lobby')(m) && m.room.players.length === 3 && m.room.players.slice(1).every(p => p.ready));
  host.send({type:'start'});
  const started = await host.next(state('playing'));
  const a = await p2.next(state('playing')), b = await p3.next(state('playing'));
  assert.equal(a.room.endAt, started.room.endAt); assert.equal(b.room.endAt, started.room.endAt);
  const target = JSON.parse(readFileSync(new URL('../public/art/targets.json', import.meta.url)))['starry-night'];
  host.send({type:'pixels', round:started.room.round, pixels:target.map((c,i) => [i,c])});
  const update2 = await p2.next(m => m.type === 'pixels'), update3 = await p3.next(m => m.type === 'pixels');
  assert.equal(update2.pixels.length, PIXELS); assert.deepEqual(update2.pixels, update3.pixels);
  assert.deepEqual(update2.pixels.at(-1), [PIXELS - 1, target.at(-1)]);
  p2.send({type:'pixels', round:started.room.round, pixels:[[0, PALETTE[0]], [-1, PALETTE[0]], [PIXELS, PALETTE[1]], [1, '#ffffff']]});
  const validated = await host.next(m => m.type === 'pixels' && m.playerId === j2.playerId);
  assert.deepEqual(validated.pixels, [[0,PALETTE[0]]]);
  host.send({type:'finish'});
  await host.next(m => state('playing')(m) && m.room.players.find(p => p.id === joined.playerId).finished);
  p2.send({type:'finish'}); p3.send({type:'finish'});
  const result = await host.next(state('results'));
  assert.ok(result.room.scanStartedAt <= Date.now());
  assert.equal(result.room.scanDuration, SCAN_DURATION);
  assert.deepEqual(result.room.results[0].scan.at(-1), { progress: 1, score: 100 });
  assert.equal(result.room.results[0].id, joined.playerId); assert.equal(result.room.results[0].score, 100);
  assert.equal(result.room.results[2].score, 0);
  host.send({type:'rematch'});
  const reset = await host.next(m => state('lobby')(m) && m.room.round === 1 && m.room.results.length === 0);
  assert.ok(reset.room.players.every(p => !p.ready && !p.finished));
});
test('deadline ends the round and late paint cannot change results', async t => {
  const { game, connect } = await setup(t);
  const p = await connect(); p.send({type:'create', name:'练习者', mode:'practice'});
  const joined = await p.next(m => m.type === 'joined'); p.send({type:'start'});
  await p.next(state('playing'));
  game.rooms.get(joined.room.code).endAt = Date.now() - 1;
  const result = await p.next(state('results')); assert.equal(result.room.results[0].score, 0);
  p.send({type:'pixels', round:1, pixels:[[0,PALETTE[0]]]});
  assert.equal(game.rooms.get(joined.room.code).players[0].canvas[0], '#f6f3e9');
});

test('server scores a blue fill low even when the client claims a perfect score', async t => {
  const { connect } = await setup(t);
  const player = await connect();
  player.send({ type: 'create', mode: 'practice', artId: 'starry-night' });
  await player.next(m => m.type === 'joined');
  player.send({ type: 'start' });
  const started = await player.next(state('playing'));
  const painting = Array(PIXELS).fill('#315885');
  player.send({ type: 'pixels', round: started.room.round, pixels: painting.map((color, i) => [i, color]) });
  await player.next(m => m.type === 'pixels');
  player.send({ type: 'finish', score: 100 });
  const result = await player.next(state('results'));
  const target = JSON.parse(readFileSync(new URL('../public/art/targets.json', import.meta.url)))['starry-night'];
  assert.equal(result.room.results[0].score, similarity(painting, target));
  assert.ok(result.room.results[0].score < 20);
});
test('resume restores the same seat, artwork, pixels and clock', async t => {
  const { connect } = await setup(t);
  const old = await connect(); old.send({type:'create', mode:'practice', artId:'scream'});
  const joined = await old.next(m => m.type === 'joined'); old.send({type:'start'});
  const started = await old.next(state('playing'));
  old.send({type:'pixels', round:1, pixels:[[10,PALETTE[0]]]}); await old.next(m => m.type === 'pixels');
  old.ws.terminate(); await new Promise(resolve => old.ws.once('close', resolve));
  const fresh = await connect(); fresh.send({type:'resume', code:joined.room.code, token:joined.token});
  const resumed = await fresh.next(m => m.type === 'joined');
  assert.equal(resumed.playerId, joined.playerId); assert.equal(resumed.room.players.length, 1);
  assert.equal(resumed.room.players[0].canvas[10], PALETTE[0]); assert.equal(resumed.room.endAt, started.room.endAt);
  assert.equal(resumed.room.artId, 'scream');
});
test('host departure transfers ownership and settings stay server controlled', async t => {
  const { connect } = await setup(t);
  const p = await connect(), q = await connect(); p.send({type:'create'});
  const first = await p.next(m => m.type === 'joined');
  q.send({type:'join', code:first.room.code}); const second = await q.next(m => m.type === 'joined');
  q.send({type:'settings', artId:'scream', duration:1});
  p.send({type:'leave'}); await p.next(m => m.type === 'left');
  const changed = await q.next(m => state('lobby')(m) && m.room.players.length === 1);
  assert.equal(changed.room.hostId, second.playerId); assert.equal(changed.room.artId, 'starry-night');
  q.send({type:'settings', artId:'scream', duration:45});
  const settings = await q.next(m => state('lobby')(m) && m.room.artId === 'scream');
  assert.equal(settings.room.duration, 45);
});

test('rounds accept any integer from 30 to 180 seconds and reject invalid settings', async t => {
  const { connect } = await setup(t);
  const player = await connect();
  player.send({ type: 'create', mode: 'practice', duration: 600, artId: 'pearl-earring' });
  const joined = await player.next(m => m.type === 'joined');
  assert.equal(joined.room.duration, DEFAULT_DURATION);
  for (const duration of [30, 45, 60, 73, 179, 180]) {
    player.send({ type: 'settings', duration });
    assert.equal((await player.next(m => state('lobby')(m) && m.room.duration === duration)).room.duration, duration);
  }
  for (const duration of [29, 181, 30.5, '90', null]) {
    player.send({ type: 'settings', duration });
    const unchanged = await player.next(m => state('lobby')(m) && m.room.duration === 180);
    assert.equal(unchanged.room.duration, 180);
  }
  player.send({ type: 'start' });
  const started = await player.next(state('playing'));
  assert.ok(started.room.endAt - started.serverTime <= 180000);
  assert.ok(started.room.endAt - started.serverTime > 179000);
  assert.equal(started.room.artId, 'pearl-earring');
});
