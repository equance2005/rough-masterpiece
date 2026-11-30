import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import WebSocket from 'ws';
import { createGameServer } from '../server/index.js';
import { createArtworkStore, pixelateImage } from '../server/artworks.js';
import { PALETTE, PIXELS, BLANK } from '../shared/game.js';

const fixture = (width = 40, height = 80) => sharp({ create: { width, height, channels: 3, background: '#315885' } }).png().toBuffer();

test('uploaded images are pixelated to the shared palette with correct portrait/landscape dimensions', async () => {
  for (const [width, height] of [[40, 80], [80, 40]]) {
    const record = await pixelateImage(await fixture(width, height), '我的参考图');
    assert.equal(record.pixels.length, PIXELS);
    assert.ok(record.pixels.every(color => color === '#315885' && PALETTE.includes(color) && color !== BLANK));
    const converted = await sharp(record.png).metadata();
    assert.equal(converted.width, height > width ? 96 : 128);
    assert.equal(converted.height, height > width ? 128 : 96);
    assert.equal(record.artwork.title, '我的参考图');
    assert.equal(record.artwork.custom, true);
    assert.deepEqual(record.artwork.colors, ['#315885']);
  }
});

test('white and transparent uploads do not create unpaintable reference colors', async () => {
  const input = await sharp({ create: { width: 10, height: 10, channels: 4, background: '#ffffff00' } }).png().toBuffer();
  const record = await pixelateImage(input);
  assert.ok(record.pixels.every(color => PALETTE.includes(color) && color !== BLANK));
});

test('custom artwork data can be restored after a server restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rough-art-test-'));
  try {
    const record = await pixelateImage(await fixture());
    createArtworkStore({}, directory).add(record);
    const restored = createArtworkStore({}, directory).get(record.artwork.id);
    assert.deepEqual(restored.artwork, record.artwork);
    assert.deepEqual(restored.pixels, record.pixels);
    assert.deepEqual(restored.png, record.png);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('upload API shares the same custom reference and server-owned score with every player', async t => {
  const game = createGameServer({ port: 0 });
  const { port } = await game.listen(), base = `http://127.0.0.1:${port}`;
  const clients = [];
  t.after(async () => { clients.forEach(socket => socket.terminate()); await game.close(); });
  const response = await fetch(`${base}/api/artworks`, { method: 'POST', headers: { 'Content-Type': 'image/png', 'X-Artwork-Name': encodeURIComponent('自选像素画') }, body: await fixture() });
  assert.equal(response.status, 201);
  const { artwork } = await response.json();
  assert.equal(artwork.title, '自选像素画');
  const png = await fetch(`${base}${artwork.image}`);
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.equal((await sharp(Buffer.from(await png.arrayBuffer())).metadata()).width, 96);
  const makeClient = async () => {
    const socket = new WebSocket(`${base.replace('http', 'ws')}/ws`), messages = [];
    clients.push(socket); socket.on('message', data => messages.push(JSON.parse(data)));
    await new Promise(resolve => socket.once('open', resolve));
    const next = async predicate => {
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        const index = messages.findIndex(predicate);
        if (index >= 0) return messages.splice(index, 1)[0];
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw new Error('Timed out waiting for custom-art room state');
    };
    return { send: message => socket.send(JSON.stringify(message)), next };
  };
  const host = await makeClient(), friend = await makeClient();
  host.send({ type: 'create', artId: artwork.id, duration: 73 });
  const joined = await host.next(message => message.type === 'joined');
  friend.send({ type: 'join', code: joined.room.code });
  const friendJoined = await friend.next(message => message.type === 'joined');
  assert.deepEqual(friendJoined.room.artwork, artwork);
  assert.equal(friendJoined.room.duration, 73);
  friend.send({ type: 'ready' });
  await host.next(message => message.type === 'state' && message.room.players.some(player => player.ready));
  host.send({ type: 'start' });
  const started = await host.next(message => message.type === 'state' && message.room.phase === 'playing');
  host.send({ type: 'pixels', round: started.room.round, pixels: Array.from({ length: PIXELS }, (_, i) => [i, '#315885']) });
  await host.next(message => message.type === 'pixels');
  host.send({ type: 'finish' }); friend.send({ type: 'finish' });
  const result = await host.next(message => message.type === 'state' && message.room.phase === 'results');
  assert.equal(result.room.results[0].score, 100);
  assert.equal(result.room.results[0].scan.at(-1).score, 100);
  assert.deepEqual(result.room.artwork, artwork);
});

test('upload API rejects invalid, unsupported and oversized files; local desktop CORS is enabled', async t => {
  const game = createGameServer({ port: 0 }); const { port } = await game.listen();
  t.after(() => game.close());
  const base = `http://127.0.0.1:${port}`;
  for (const [contentType, body] of [['image/png', 'not an image'], ['image/svg+xml', '<svg/>']]) {
    assert.equal((await fetch(`${base}/api/artworks`, { method: 'POST', headers: { 'Content-Type': contentType }, body })).status, 400);
  }
  assert.equal((await fetch(`${base}/api/artworks`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: Buffer.alloc(10 * 1024 * 1024 + 1) })).status, 413);
  const local = await fetch(`${base}/api/health`, { headers: { Origin: 'http://127.0.0.1:12345' } });
  assert.equal(local.headers.get('access-control-allow-origin'), 'http://127.0.0.1:12345');
  assert.equal((await local.json()).service, 'rough-masterpiece');
  const unlisted = await fetch(`${base}/api/health`, { headers: { Origin: 'https://unlisted.example' } });
  assert.equal(unlisted.headers.get('access-control-allow-origin'), null);
});
