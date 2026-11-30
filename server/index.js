import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { ARTWORKS, PALETTE, BLANK, PIXELS, validDuration, DEFAULT_DURATION, SCAN_DURATION, artDimensions, blankCanvas, rankPlayers, scanScores } from '../shared/game.js';
import { createArtworkStore, pixelateImage } from './artworks.js';
import artTargets from '../public/art/targets.json' with { type: 'json' };

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const art of ARTWORKS) {
  if (artTargets[art.id]?.length !== PIXELS) throw new Error(`Reference dimensions do not match the canvas: ${art.id}. Run python scripts/prepare-art.py.`);
}
const allowedColors = new Set([...PALETTE, BLANK]);
const reconnectGrace = 30000;

export function createGameServer({ port = Number(process.env.PORT) || 3001, roundTick = 250, host = '0.0.0.0', dataDir = process.env.DATA_DIR || null } = {}) {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: Math.max(65536, PIXELS * 24) });
  const rooms = new Map();
  const artworks = createArtworkStore(artTargets, dataDir);
  const send = (ws, message) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };
  const snapshot = room => ({
    code: room.code, phase: room.phase, mode: room.mode, hostId: room.hostId,
    artId: room.artId, duration: room.duration, endAt: room.endAt, round: room.round,
    artwork: artworks.get(room.artId).artwork,
    scanStartedAt: room.scanStartedAt, scanDuration: SCAN_DURATION,
    players: room.players.map(({ id, name, canvas, ready, connected, finished, revision }) => ({ id, name, canvas, ready, connected, finished, revision })),
    results: room.results,
  });
  const broadcast = (room, message) => room.players.forEach(p => send(p.ws, message));
  const publish = room => broadcast(room, { type: 'state', room: snapshot(room), serverTime: Date.now() });
  function finish(room) {
    if (room.phase !== 'playing') return;
    room.phase = 'results';
    const reference = artworks.get(room.artId), target = reference.pixels, dimensions = artDimensions(reference.artwork);
    room.results = rankPlayers(room.players, target, dimensions).map(result => ({
      ...result, scan: scanScores(room.players.find(player => player.id === result.id).canvas, target, dimensions),
    }));
    room.scanStartedAt = Date.now();
    publish(room);
  }
  function removePlayer(room, player) {
    clearTimeout(player.disconnectTimer);
    room.players = room.players.filter(p => p !== player);
    if (!room.players.length) { rooms.delete(room.code); return; }
    if (room.hostId === player.id) room.hostId = (room.players.find(p => p.connected) || room.players[0]).id;
    if (room.phase === 'playing' && room.players.every(p => p.finished)) finish(room);
    publish(room);
  }
  function leave(ws) {
    const room = rooms.get(ws.roomCode);
    const player = room?.players.find(p => p.id === ws.playerId && p.ws === ws);
    if (player) removePlayer(room, player);
    ws.roomCode = null; ws.playerId = null;
  }
  function attach(ws, room, player) {
    if (player.ws && player.ws !== ws) { player.ws.roomCode = null; player.ws.close(4001, 'Session replaced'); }
    clearTimeout(player.disconnectTimer);
    player.ws = ws; player.connected = true;
    ws.roomCode = room.code; ws.playerId = player.id;
    send(ws, { type: 'joined', playerId: player.id, token: player.token, room: snapshot(room), serverTime: Date.now() });
    publish(room);
  }
  function newPlayer(name) {
    return { id: randomUUID(), token: randomBytes(24).toString('hex'), name: String(name || '灵魂画手').trim().slice(0, 12) || '灵魂画手', canvas: blankCanvas(), ready: false, connected: true, finished: false, revision: 0 };
  }
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const address = new URL(origin);
        if (['localhost', '127.0.0.1', '[::1]'].includes(address.hostname) || origin === process.env.PUBLIC_URL) {
          res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Artwork-Name');
        }
      } catch { /* A malformed Origin receives no cross-origin permission. */ }
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'rough-masterpiece', rooms: rooms.size }));
  app.post('/api/artworks', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '10mb' }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: '请选择 JPG、PNG 或 WebP 图片。' });
    try {
      let title = '我的像素名画';
      try { title = decodeURIComponent(req.headers['x-artwork-name'] || title); } catch { /* Use the default title. */ }
      const record = await pixelateImage(req.body, title);
      res.status(201).json({ artwork: artworks.add(record) });
    } catch (error) { res.status(400).json({ error: /请选择|上限/.test(error.message) ? error.message : '图片无法处理，请选择有效图片（最多 2500 万像素）。' }); }
  });
  app.get('/api/artworks/:id/image', (req, res) => {
    const record = artworks.get(req.params.id);
    if (!record?.png) return res.sendStatus(404);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.type('png').send(record.png);
  });
  app.use('/api', (error, _req, res, _next) => res.status(error.status || 400).json({ error: error.type === 'entity.too.large' ? '图片不能超过 10 MB。' : '图片上传失败，请重试。' }));
  if (existsSync(join(root, 'dist/index.html'))) {
    app.use(express.static(join(root, 'dist')));
    app.get('/{*path}', (_req, res) => res.sendFile(join(root, 'dist/index.html')));
  }
  wss.on('connection', ws => {
    ws.isAlive = true;
    ws.rateWindow = Date.now(); ws.messageCount = 0;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', raw => {
      try {
        if (Date.now() - ws.rateWindow >= 1000) { ws.rateWindow = Date.now(); ws.messageCount = 0; }
        if (++ws.messageCount > 150) return;
        const m = JSON.parse(raw.toString());
        const fail = message => send(ws, { type: 'error', message });
        if (m.type === 'create') {
          if (ws.roomCode) return fail('请先离开当前画室。');
          let code;
          do { code = randomBytes(3).toString('hex').toUpperCase(); } while (rooms.has(code));
          const player = newPlayer(m.name);
          const room = { code, mode: m.mode === 'practice' ? 'practice' : 'multi', hostId: player.id, phase: 'lobby', artId: artworks.get(m.artId) ? m.artId : ARTWORKS[0].id, duration: validDuration(m.duration) ? m.duration : DEFAULT_DURATION, endAt: null, players: [player], results: [], scanStartedAt: null, round: 0 };
          rooms.set(code, room); attach(ws, room, player); return;
        }
        if (m.type === 'join' || m.type === 'resume') {
          if (ws.roomCode) return fail('你已在画室中。');
          const room = rooms.get(String(m.code || '').toUpperCase());
          if (!room) return fail('没有找到这个画室，请确认房间码。');
          if (m.type === 'resume') {
            const player = room.players.find(p => p.token === m.token);
            if (!player) return fail('重连已过期，请重新加入画室。');
            attach(ws, room, player); return;
          }
          if (room.mode === 'practice') return fail('这是单人练习画室，请创建联机画室。');
          if (room.players.length >= 3) return fail('画室已经坐满了，最多容纳 3 位画手。');
          if (room.phase !== 'lobby') return fail('这轮已经开始了，等下一轮再来吧。');
          const player = newPlayer(m.name);
          room.players.push(player);
          attach(ws, room, player); return;
        }
        if (m.type === 'leave') { leave(ws); send(ws, { type: 'left' }); return; }
        const room = rooms.get(ws.roomCode);
        const player = room?.players.find(p => p.id === ws.playerId && p.ws === ws);
        if (!player) return fail('请先创建或加入画室。');
        if (room.phase === 'playing' && Date.now() >= room.endAt) finish(room);
        if (m.type === 'ready' && room.phase === 'lobby') { player.ready = !player.ready; publish(room); }
        if (m.type === 'settings' && room.phase === 'lobby' && room.hostId === player.id) {
          if (artworks.get(m.artId)) room.artId = m.artId;
          if (validDuration(m.duration)) room.duration = m.duration;
          room.players.forEach(p => { p.ready = false; }); publish(room);
        }
        if (m.type === 'start' && room.phase === 'lobby') {
          if (room.hostId !== player.id) return fail('由房主统一开始这一轮。');
          if (room.mode === 'multi' && room.players.length < 2) return fail('再邀请一位朋友，或离开后选择单人练习。');
          if (room.players.some(p => !p.connected || (p.id !== room.hostId && !p.ready))) return fail('等所有画手准备好后再开始。');
          room.phase = 'playing'; room.round++; room.endAt = Date.now() + room.duration * 1000; room.results = []; room.scanStartedAt = null;
          room.players.forEach(p => { p.canvas = blankCanvas(); p.finished = false; p.revision = 0; }); publish(room);
        }
        if (m.type === 'pixels' && room.phase === 'playing' && !player.finished && m.round === room.round) {
          if (!Array.isArray(m.pixels) || m.pixels.length > PIXELS) return;
          const valid = m.pixels.filter(p => Array.isArray(p) && p.length === 2 && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < PIXELS && allowedColors.has(p[1]));
          valid.forEach(([index, color]) => { player.canvas[index] = color; });
          player.revision++;
          broadcast(room, { type: 'pixels', playerId: player.id, pixels: valid, revision: player.revision, round: room.round });
        }
        if (m.type === 'finish' && room.phase === 'playing') {
          player.finished = true;
          if (room.players.every(p => p.finished)) finish(room); else publish(room);
        }
        if (m.type === 'rematch' && room.phase === 'results' && room.hostId === player.id) {
          room.phase = 'lobby'; room.endAt = null; room.results = []; room.scanStartedAt = null;
          room.players.forEach(p => { p.ready = false; p.finished = false; p.canvas = blankCanvas(); p.revision = 0; }); publish(room);
        }
      } catch { send(ws, { type: 'error', message: '消息格式不正确，请刷新后重试。' }); }
    });
    ws.on('close', () => {
      const room = rooms.get(ws.roomCode);
      const player = room?.players.find(p => p.id === ws.playerId && p.ws === ws);
      if (!player) return;
      player.connected = false; player.ws = null;
      player.disconnectTimer = setTimeout(() => removePlayer(room, player), reconnectGrace);
      player.disconnectTimer.unref(); publish(room);
    });
  });
  const tick = setInterval(() => { for (const room of rooms.values()) if (room.phase === 'playing' && Date.now() >= room.endAt) finish(room); }, roundTick);
  const heartbeat = setInterval(() => { wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }); }, 15000);
  tick.unref(); heartbeat.unref();
  server.on('close', () => {
    clearInterval(tick); clearInterval(heartbeat);
    for (const room of rooms.values()) for (const player of room.players) clearTimeout(player.disconnectTimer);
  });
  return { server, wss, rooms, listen: () => new Promise(resolve => server.listen(port, host, () => resolve(server.address()))), close: async () => { for (const ws of wss.clients) ws.terminate(); await new Promise(resolve => wss.close(resolve)); await new Promise(resolve => server.close(resolve)); } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const game = createGameServer();
  const address = await game.listen();
  console.log(`潦草赝作画室已开放 · http://localhost:${address.port}`);
}
