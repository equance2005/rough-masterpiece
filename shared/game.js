import { comparePainting } from './scoring.js';

export const WIDTH = 128;
export const HEIGHT = 96;
export const PIXELS = WIDTH * HEIGHT;
export const MIN_BRUSH_SIZE = 1;
export const MAX_BRUSH_SIZE = 24;
export const MIN_DURATION = 30;
export const MAX_DURATION = 180;
export const DEFAULT_DURATION = 60;
export const SCAN_DURATION = 5200;
export const BLANK = '#f6f3e9';
export const validDuration = value => Number.isInteger(value) && value >= MIN_DURATION && value <= MAX_DURATION;
export const PALETTE = [
  '#172a3a', '#233d60', '#315885', '#4577a0', '#669eb2', '#9db8bc', '#ced0b1', '#f2e1a0',
  '#f6f3e9', '#e6c969', '#d8a744', '#a97639', '#764d32', '#4a3d35', '#293e37', '#51654b',
  '#8d9c65', '#b3b787', '#e3b998', '#c7846b', '#a35954', '#743e4b', '#86718b', '#b7a6b1',
];
export const ARTWORKS = [
  { id: 'starry-night', title: '星月夜', english: 'THE STARRY NIGHT', artist: '文森特·梵高', year: '1889', tag: '旋转吧，星空', difficulty: '进阶', image: '/art/starry-night.png', colors: ['#233d60', '#4577a0', '#669eb2', '#f2e1a0', '#e6c969', '#293e37'] },
  { id: 'scream', title: '呐喊', english: 'THE SCREAM', artist: '爱德华·蒙克', year: '1893', tag: '灵魂画手的本命画', difficulty: '入门', orientation: 'portrait', image: '/art/scream.png', colors: ['#a35954', '#c7846b', '#d8a744', '#315885', '#293e37', '#e3b998'] },
  { id: 'shipwreck', title: '海难', english: 'THE SHIPWRECK', artist: '约瑟夫·马洛德·威廉·透纳', year: '1805', tag: '在色块中掀起风浪', difficulty: '挑战', image: '/art/shipwreck.png', colors: ['#172a3a', '#4a3d35', '#764d32', '#ced0b1', '#e6c969', '#a97639'] },
  { id: 'mona-lisa', title: '蒙娜丽莎', english: 'MONA LISA', artist: '列奥纳多·达·芬奇', year: '约 1503–1519', tag: '画出那一抹神秘微笑', difficulty: '挑战', orientation: 'portrait', image: '/art/mona-lisa.png', colors: ['#4a3d35', '#764d32', '#a97639', '#e3b998', '#8d9c65', '#293e37'] },
  { id: 'pearl-earring', title: '戴珍珠耳环的少女', english: 'GIRL WITH A PEARL EARRING', artist: '约翰内斯·维米尔', year: '约 1665', tag: '一颗珍珠，一次回眸', difficulty: '进阶', orientation: 'portrait', image: '/art/pearl-earring.png', colors: ['#172a3a', '#4a3d35', '#669eb2', '#e3b998', '#d8a744', '#f2e1a0'] },
  { id: 'great-wave', title: '神奈川冲浪里', english: 'THE GREAT WAVE', artist: '葛饰北斋', year: '约 1831', tag: '用色块掀起一朵浪花', difficulty: '进阶', image: '/art/great-wave.png', colors: ['#233d60', '#315885', '#9db8bc', '#ced0b1', '#f2e1a0', '#a97639'] },
  { id: 'sunflowers', title: '向日葵', english: 'SUNFLOWERS', artist: '文森特·梵高', year: '1889', tag: '给画室一点阳光', difficulty: '入门', orientation: 'portrait', image: '/art/sunflowers.png', colors: ['#e6c969', '#d8a744', '#a97639', '#764d32', '#8d9c65', '#ced0b1'] },
  { id: 'dou-pipe', title: '豆豆烟斗客', english: 'DOU WITH A PIPE', artist: '网络画友', year: '当代', tag: '抽一口，灵感就来', difficulty: '入门', orientation: 'portrait', image: '/art/dou-pipe.png', colors: ['#a97639', '#293e37', '#172a3a', '#764d32', '#d8a744', '#4a3d35'] },
  { id: 'dou-smile', title: '豆豆的微笑', english: 'THE SMILE OF DOU', artist: '网络画友', year: '当代', tag: '笑一个，世界就亮了', difficulty: '入门', orientation: 'portrait', image: '/art/dou-smile.png', colors: ['#233d60', '#315885', '#d8a744', '#172a3a', '#b3b787', '#8d9c65'] },
  { id: 'ultraman', title: '光之巨人', english: 'ULTRAMAN', artist: '圆谷英二', year: '1966', tag: '那双眼，藏着光', difficulty: '进阶', orientation: 'portrait', image: '/art/ultraman.png', colors: ['#4577a0', '#86718b', '#4a3d35', '#51654b', '#b7a6b1', '#293e37'] },
  { id: 'dou-angel', title: '豆豆升天', english: 'THE ASCENSION OF DOU', artist: '网络画友', year: '当代', tag: '抓住那只手', difficulty: '挑战', orientation: 'portrait', image: '/art/dou-angel.png', colors: ['#a97639', '#e6c969', '#764d32', '#c7846b', '#f2e1a0', '#d8a744'] },
  { id: 'dou-pearl', title: '戴珍珠耳环的豆豆', english: 'DOU WITH A PEARL EARRING', artist: '网络画友', year: '当代', tag: '回眸一笑，珠光流转', difficulty: '进阶', orientation: 'portrait', image: '/art/dou-pearl.png', colors: ['#172a3a', '#764d32', '#a97639', '#4a3d35', '#e6c969', '#293e37'] },
  { id: 'dou-mona', title: '豆豆丽莎', english: 'MONA DOU', artist: '网络画友', year: '当代', tag: '她在笑，还是在想', difficulty: '进阶', orientation: 'portrait', image: '/art/dou-mona.png', colors: ['#172a3a', '#4a3d35', '#d8a744', '#a97639', '#764d32', '#8d9c65'] },
  { id: 'milk-dragon', title: '奶龙站姿', english: 'MILK DRAGON', artist: '网络画友', year: '当代', tag: '圆滚滚的自信', difficulty: '入门', orientation: 'portrait', image: '/art/milk-dragon.png', colors: ['#f2e1a0', '#d8a744', '#e6c969', '#a97639', '#ced0b1', '#e3b998'] },
  { id: 'dou-creation', title: '豆豆创世', english: 'THE CREATION OF DOU', artist: '网络画友', year: '当代', tag: '指尖碰到指尖', difficulty: '挑战', image: '/art/dou-creation.png', colors: ['#b7a6b1', '#a97639', '#4a3d35', '#764d32', '#d8a744', '#9db8bc'] },
];

export function artDimensions(art) {
  const reference = typeof art === 'string' ? ARTWORKS.find(item => item.id === art) : art;
  return reference?.orientation === 'portrait' ? { width: HEIGHT, height: WIDTH } : { width: WIDTH, height: HEIGHT };
}

export function blankCanvas() { return Array(PIXELS).fill(BLANK); }

// Server-owned score: color/position at several scales, weighted by edge structure.
export function similarity(canvas, target, dimensions = artDimensions()) {
  return comparePainting(canvas, target, dimensions.width, dimensions.height, BLANK);
}

export function strokePixels(from, to, tool = 'pencil', size = 1, dimensions = artDimensions()) {
  const { width, height } = dimensions;
  const points = new Set();
  let x = Math.round(from.x), y = Math.round(from.y);
  const x2 = Math.round(to.x), y2 = Math.round(to.y);
  const dx = Math.abs(x2 - x), sx = x < x2 ? 1 : -1;
  const dy = -Math.abs(y2 - y), sy = y < y2 ? 1 : -1;
  let err = dx + dy;
  const diameter = Math.max(MIN_BRUSH_SIZE, Math.min(MAX_BRUSH_SIZE, Math.round(size) || 1));
  const start = -Math.floor((diameter - 1) / 2), end = Math.floor(diameter / 2);
  const center = (start + end) / 2;
  for (let step = 0; step < width + height + 4; step++) {
    for (let oy = start; oy <= end; oy++) for (let ox = start; ox <= end; ox++) {
      if (tool === 'brush' && (ox - center) ** 2 + (oy - center) ** 2 > (diameter / 2) ** 2) continue;
      const px = x + ox, py = y + oy;
      if (px >= 0 && py >= 0 && px < width && py < height) points.add(py * width + px);
    }
    if (x === x2 && y === y2) break;
    const e = 2 * err;
    if (e >= dy) { err += dy; x += sx; }
    if (e <= dx) { err += dx; y += sy; }
  }
  return [...points];
}

export function scanScores(canvas, target, dimensions = artDimensions(), steps = 20) {
  const partial = blankCanvas(), frames = [{ progress: 0, score: 0 }];
  let paintedRows = 0;
  for (let step = 1; step <= steps; step++) {
    const rows = Math.ceil(dimensions.height * step / steps);
    for (let i = paintedRows * dimensions.width; i < rows * dimensions.width; i++) partial[i] = canvas[i];
    paintedRows = rows;
    frames.push({ progress: step / steps, score: similarity(partial, target, dimensions) });
  }
  return frames;
}

export function rankPlayers(players, target, dimensions = artDimensions()) {
  const sorted = players.map(p => ({ id: p.id, name: p.name, score: similarity(p.canvas, target, dimensions) })).sort((a, b) => b.score - a.score);
  return sorted.map((p, i) => ({ ...p, rank: i > 0 && p.score === sorted[i - 1].score ? sorted.findIndex(q => q.score === p.score) + 1 : i + 1 }));
}
