import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ARTWORKS, PALETTE, BLANK, WIDTH, HEIGHT, PIXELS } from '../shared/game.js';

const choices = PALETTE.filter(color => color !== BLANK).map(color => ({ color, rgb: [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) }));

export async function pixelateImage(input, title = '我的像素名画') {
  const decoder = sharp(input, { limitInputPixels: 25_000_000, animated: false });
  const metadata = await decoder.metadata();
  if (!['jpeg', 'png', 'webp'].includes(metadata.format)) throw new Error('请选择 JPG、PNG 或 WebP 图片。');
  const swapped = [5, 6, 7, 8].includes(metadata.orientation);
  const originalWidth = swapped ? metadata.height : metadata.width;
  const originalHeight = swapped ? metadata.width : metadata.height;
  const portrait = originalHeight > originalWidth;
  const width = portrait ? HEIGHT : WIDTH, height = portrait ? WIDTH : HEIGHT;
  const { data } = await decoder.rotate().resize(width, height, { fit: 'cover', kernel: 'lanczos3' }).flatten({ background: BLANK }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = new Array(PIXELS), quantized = Buffer.alloc(PIXELS * 3), counts = new Map();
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
  const id = `custom-${randomBytes(12).toString('hex')}`;
  const artwork = {
    id, title: String(title).trim().slice(0, 30) || '我的像素名画', artist: '画友自选', year: '自定义', english: 'YOUR OWN MASTERPIECE',
    custom: true, orientation: portrait ? 'portrait' : 'landscape', image: `/api/artworks/${id}/image`,
    colors: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([color]) => color),
  };
  const png = await sharp(quantized, { raw: { width, height, channels: 3 } }).png().toBuffer();
  return { artwork, pixels, png };
}

export function createArtworkStore(targets, directory = null) {
  const custom = new Map();
  if (directory) {
    mkdirSync(directory, { recursive: true });
    for (const file of readdirSync(directory).filter(name => /^custom-[a-f0-9]{24}\.json$/.test(name)).slice(0, 256)) {
      try {
        const record = JSON.parse(readFileSync(join(directory, file), 'utf8'));
        if (record.pixels?.length === PIXELS && record.pixels.every(color => PALETTE.includes(color) && color !== BLANK)) custom.set(record.artwork.id, { ...record, png: Buffer.from(record.png, 'base64') });
      } catch { /* Ignore incomplete uploads left by an interrupted process. */ }
    }
  }
  return {
    get(id) {
      const artwork = ARTWORKS.find(item => item.id === id);
      return artwork ? { artwork, pixels: targets[id] } : custom.get(id);
    },
    add(record) {
      if (custom.size >= 256) throw new Error('自定义图片数量已达上限，请联系画室管理员。');
      if (directory) writeFileSync(join(directory, `${record.artwork.id}.json`), JSON.stringify({ ...record, png: record.png.toString('base64') }));
      custom.set(record.artwork.id, record);
      return record.artwork;
    },
  };
}
