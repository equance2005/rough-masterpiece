// Import extra artworks from pictures/ into the game's built-in artwork set.
// Usage: node scripts/import-pictures.mjs
import sharp from 'sharp';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PALETTE, BLANK, WIDTH, HEIGHT, PIXELS } from '../shared/game.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const artworks = [
  { file: '125ae3fffc73143200f0badb9fecc311.jpg', id: 'dou-pipe', title: '豆豆烟斗客', english: 'DOU WITH A PIPE', artist: '网络画友', year: '当代', tag: '抽一口，灵感就来', difficulty: '入门', portrait: true },
  { file: '39e5f3f3a2862d7ae394ddeede196670.jpg', id: 'dou-smile', title: '豆豆的微笑', english: 'THE SMILE OF DOU', artist: '网络画友', year: '当代', tag: '笑一个，世界就亮了', difficulty: '入门', portrait: true },
  { file: '3e118ed78fa935961c2bdbcff70d8292.jpg', id: 'ultraman', title: '光之巨人', english: 'ULTRAMAN', artist: '圆谷英二', year: '1966', tag: '那双眼，藏着光', difficulty: '进阶', portrait: true },
  { file: '7fefe72ec80fc05f3e7451656c25f447.jpg', id: 'dou-angel', title: '豆豆升天', english: 'THE ASCENSION OF DOU', artist: '网络画友', year: '当代', tag: '抓住那只手', difficulty: '挑战', portrait: true },
  { file: '9b7373982e2c78d11f137cb2bd8778d3.jpg', id: 'dou-pearl', title: '戴珍珠耳环的豆豆', english: 'DOU WITH A PEARL EARRING', artist: '网络画友', year: '当代', tag: '回眸一笑，珠光流转', difficulty: '进阶', portrait: true },
  { file: 'aa61e74bb22f657463201282696df79e.jpg', id: 'dou-mona', title: '豆豆丽莎', english: 'MONA DOU', artist: '网络画友', year: '当代', tag: '她在笑，还是在想', difficulty: '进阶', portrait: true },
  { file: 'd2be38d3e5262f3203848339424602f6.png', id: 'milk-dragon', title: '奶龙站姿', english: 'MILK DRAGON', artist: '网络画友', year: '当代', tag: '圆滚滚的自信', difficulty: '入门', portrait: true },
  { file: 'fc557fc48328079f23e81cc921b3aa8a.jpg', id: 'dou-creation', title: '豆豆创世', english: 'THE CREATION OF DOU', artist: '网络画友', year: '当代', tag: '指尖碰到指尖', difficulty: '挑战', portrait: false },
];

const choices = PALETTE.filter(color => color !== BLANK).map(color => ({
  color, rgb: [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)),
}));

const targetsPath = join(root, 'public/art/targets.json');
const targets = JSON.parse(readFileSync(targetsPath, 'utf8'));
const meta = [];

for (const art of artworks) {
  const width = art.portrait ? HEIGHT : WIDTH;
  const height = art.portrait ? WIDTH : HEIGHT;
  const source = join(root, 'pictures', art.file);
  const { data } = await sharp(source)
    .resize(width, height, { fit: 'cover', kernel: 'lanczos3' })
    .flatten({ background: BLANK })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = new Array(PIXELS);
  const quantized = Buffer.alloc(PIXELS * 3);
  const counts = new Map();
  for (let i = 0; i < PIXELS; i++) {
    let nearest = choices[0], best = Infinity;
    for (const choice of choices) {
      const distance = choice.rgb.reduce((sum, value, c) => sum + (data[i * 3 + c] - value) ** 2, 0);
      if (distance < best) { nearest = choice; best = distance; }
    }
    pixels[i] = nearest.color;
    counts.set(nearest.color, (counts.get(nearest.color) || 0) + 1);
    nearest.rgb.forEach((value, c) => { quantized[i * 3 + c] = value; });
  }

  const png = await sharp(quantized, { raw: { width, height, channels: 3 } }).png().toBuffer();
  writeFileSync(join(root, 'public/art', `${art.id}.png`), png);
  copyFileSync(source, join(root, 'public/art', `${art.id}-original.jpg`));
  targets[art.id] = pixels;

  const colors = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([color]) => color);
  meta.push({ ...art, colors });
  console.log(`${art.id}: ${width}x${height}, colors=${colors.join(',')}`);
}

writeFileSync(targetsPath, JSON.stringify(targets));
writeFileSync(join(root, 'pictures/art-meta.json'), JSON.stringify(meta, null, 2));
console.log('Imported artworks:', meta.length, 'total artworks:', Object.keys(targets).length);
