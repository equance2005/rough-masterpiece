import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARTWORKS, WIDTH, HEIGHT, PIXELS, PALETTE, BLANK, MAX_BRUSH_SIZE, blankCanvas, similarity, strokePixels, rankPlayers, artDimensions, scanScores } from '../shared/game.js';

const targets = JSON.parse(readFileSync(new URL('../public/art/targets.json', import.meta.url)));
test('all reference pixels use playable colors and match the game dimensions', () => {
  for (const art of ARTWORKS) {
    assert.equal(targets[art.id].length, PIXELS);
    assert.ok(targets[art.id].every(c => PALETTE.includes(c) && c !== BLANK));
    const png = readFileSync(new URL(`../public${art.image}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), artDimensions(art).width);
    assert.equal(png.readUInt32BE(20), artDimensions(art).height);
  }
});
test('a perfect painting gets 100; an empty canvas gets zero', () => {
  for (const [art, target] of Object.entries(targets)) {
    assert.equal(similarity(target.slice(), target, artDimensions(art)), 100);
    assert.equal(similarity(blankCanvas(), target, artDimensions(art)), 0);
  }
});
test('coverage and color difference both affect the score', () => {
  const target = Array(PIXELS).fill(PALETTE[0]);
  const half = blankCanvas(); half.fill(PALETTE[0], 0, PIXELS / 2);
  assert.equal(similarity(half, target), 50);
  assert.ok(similarity(Array(PIXELS).fill(PALETTE[1]), target) > similarity(Array(PIXELS).fill(PALETTE[7]), target));
});

function shufflePixels(target) {
  const shuffled = target.slice();
  let seed = 42;
  for (let i = shuffled.length - 1; i > 0; i--) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    const j = Math.floor(seed / 2 ** 32 * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function blockPainting(target, block, { width: WIDTH, height: HEIGHT } = artDimensions()) {
  const painting = target.slice();
  for (let y = 0; y < HEIGHT; y += block) for (let x = 0; x < WIDTH; x += block) {
    const colors = new Map();
    for (let dy = 0; dy < block; dy++) for (let dx = 0; dx < block; dx++) {
      const color = target[(y + dy) * WIDTH + x + dx];
      colors.set(color, (colors.get(color) || 0) + 1);
    }
    const color = [...colors].sort((a, b) => b[1] - a[1])[0][0];
    for (let dy = 0; dy < block; dy++) for (let dx = 0; dx < block; dx++) painting[(y + dy) * WIDTH + x + dx] = color;
  }
  return painting;
}

test('a solid fill cannot earn a high score on any masterpiece', () => {
  for (const [art, target] of Object.entries(targets)) for (const color of PALETTE) {
    const score = similarity(Array(PIXELS).fill(color), target, artDimensions(art));
    assert.ok(score < 20, `${art}: solid ${color} earned ${score}`);
  }
});

test('correct colors without spatial structure score much lower than a rough coherent painting', () => {
  for (const [art, target] of Object.entries(targets)) {
    const scrambled = similarity(shufflePixels(target), target, artDimensions(art));
    const rough = similarity(blockPainting(target, 4, artDimensions(art)), target, artDimensions(art));
    assert.ok(scrambled < 25, `${art}: shuffled pixels earned ${scrambled}`);
    assert.ok(rough > 45 && rough > scrambled + 20, `${art}: rough ${rough}, scrambled ${scrambled}`);
  }
});

test('small alignment errors are tolerated while large displacement loses structure', () => {
  for (const [art, target] of Object.entries(targets)) {
    const { width: WIDTH } = artDimensions(art);
    const shift = offset => target.map((_, i) => target[Math.floor(i / WIDTH) * WIDTH + (i % WIDTH + offset) % WIDTH]);
    const small = similarity(shift(1), target, artDimensions(art)), large = similarity(shift(16), target, artDimensions(art));
    assert.ok(small >= 65 && small < 100, `${art}: one-pixel shift earned ${small}`);
    assert.ok(large < 40 && large < small, `${art}: large shift earned ${large}`);
  }
});

test('a few exact pixels cannot earn completion or structure credit', () => {
  for (const target of Object.values(targets)) {
    const almostBlank = blankCanvas();
    for (let i = 0; i < PIXELS; i += 128) almostBlank[i] = target[i];
    assert.ok(similarity(almostBlank, target) < 5);
  }
});
test('pencil joins fast pointer movements with continuous pixels', () => {
  assert.deepEqual(strokePixels({x:0,y:0}, {x:6,y:0}), [0,1,2,3,4,5,6]);
  assert.equal(strokePixels({x:0,y:0}, {x:0,y:HEIGHT - 1}).length, HEIGHT);
  assert.equal(strokePixels({x:0,y:0}, {x:WIDTH - 1,y:0}).length, WIDTH);
});

test('both tools paint their selected diameter, including even sizes and one-pixel details', () => {
  const point = { x: 40, y: 40 };
  for (const tool of ['pencil', 'brush']) {
    assert.deepEqual(strokePixels(point, point, tool, 1), [40 * WIDTH + 40]);
    for (const size of [2, 6, 9, MAX_BRUSH_SIZE]) {
      const pixels = strokePixels(point, point, tool, size);
      const xs = pixels.map(i => i % WIDTH), ys = pixels.map(i => Math.floor(i / WIDTH));
      assert.equal(Math.max(...xs) - Math.min(...xs) + 1, size);
      assert.equal(Math.max(...ys) - Math.min(...ys) + 1, size);
      if (tool === 'pencil') assert.equal(pixels.length, size * size);
    }
  }
  assert.ok(strokePixels(point, point, 'brush', 9).length < strokePixels(point, point, 'pencil', 9).length);
});

test('large strokes reach the new bottom-right edge and stay within the canvas', () => {
  for (const tool of ['pencil', 'brush']) {
    const pixels = strokePixels({ x: WIDTH - 1, y: HEIGHT - 1 }, { x: WIDTH - 1, y: HEIGHT - 1 }, tool, MAX_BRUSH_SIZE);
    assert.ok(pixels.includes(PIXELS - 1));
    assert.ok(pixels.every(i => i >= 0 && i < PIXELS && i % WIDTH >= WIDTH - MAX_BRUSH_SIZE));
    assert.equal(new Set(pixels).size, pixels.length);
  }
});
test('brush clips at edges, never wraps rows, and contains no duplicate pixels', () => {
  const pixels = strokePixels({x:0,y:0}, {x:3,y:3}, 'brush', 4);
  assert.ok(pixels.every(i => i >= 0 && i < PIXELS));
  assert.equal(new Set(pixels).size, pixels.length);
  assert.ok(!pixels.includes(WIDTH - 1));
});

test('portrait brushes use portrait row widths and reach the last pixel', () => {
  const dimensions = artDimensions('pearl-earring');
  assert.deepEqual(dimensions, { width: 96, height: 128 });
  const edge = { x: dimensions.width - 1, y: dimensions.height - 1 };
  const pixels = strokePixels(edge, edge, 'brush', 24, dimensions);
  assert.ok(pixels.includes(PIXELS - 1));
  assert.ok(pixels.every(i => i >= 0 && i < PIXELS && i % dimensions.width >= dimensions.width - 24));
});

test('scan frames score the actual revealed rows and end at the final score', () => {
  for (const art of ['starry-night', 'pearl-earring']) {
    const dimensions = artDimensions(art), target = targets[art];
    const frames = scanScores(target, target, dimensions);
    assert.deepEqual(frames[0], { progress: 0, score: 0 });
    assert.deepEqual(frames.at(-1), { progress: 1, score: 100 });
    const partial = blankCanvas(), middle = frames[10];
    for (let i = 0; i < Math.ceil(dimensions.height * middle.progress) * dimensions.width; i++) partial[i] = target[i];
    assert.equal(middle.score, similarity(partial, target, dimensions));
    assert.ok(middle.score > 0 && middle.score < 100);
    assert.ok(scanScores(blankCanvas(), target, dimensions).every(frame => frame.score === 0));
  }
});
test('ties share a rank, including an all-blank round', () => {
  const players = [1,2,3].map(id => ({ id, name: `p${id}`, canvas: blankCanvas() }));
  assert.deepEqual(rankPlayers(players, targets['starry-night']).map(p => p.rank), [1,1,1]);
  players[0].canvas = targets['starry-night'].slice();
  assert.deepEqual(rankPlayers(players, targets['starry-night']).map(p => p.rank), [1,2,2]);
});
