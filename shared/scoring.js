// Match fine details and larger color regions, then check their spatial structure.
// Coarse levels tolerate small drawing errors without rewarding a flat color fill.
const LEVELS = [
  { block: 1, colorWeight: .5, structureWeight: 0 },
  { block: 2, colorWeight: 0, structureWeight: .2 },
  { block: 4, colorWeight: .3, structureWeight: .35 },
  { block: 8, colorWeight: .2, structureWeight: .45 },
];
const COLOR_VARIANCE = 2 * 32 ** 2;

function channels(pixels) {
  const result = new Uint8Array(pixels.length * 3);
  for (let i = 0; i < pixels.length; i++) {
    const value = parseInt(pixels[i].slice(1), 16);
    result[i * 3] = (value >> 16) & 255;
    result[i * 3 + 1] = (value >> 8) & 255;
    result[i * 3 + 2] = value & 255;
  }
  return result;
}

function pool(pixels, rgb, referenceWeights, width, height, blank, block) {
  const columns = Math.ceil(width / block), rows = Math.ceil(height / block);
  const colors = new Float64Array(columns * rows * 3);
  const coverage = new Float64Array(columns * rows), weights = new Float64Array(columns * rows);
  for (let y = 0; y < height; y += block) for (let x = 0; x < width; x += block) {
    const cell = Math.floor(y / block) * columns + Math.floor(x / block);
    let painted = 0, count = 0;
    for (let py = y; py < Math.min(y + block, height); py++) for (let px = x; px < Math.min(x + block, width); px++) {
      const i = py * width + px;
      count++; weights[cell] += referenceWeights[i];
      if (pixels[i] === blank) continue;
      painted++;
      for (let c = 0; c < 3; c++) colors[cell * 3 + c] += rgb[i * 3 + c];
    }
    coverage[cell] = painted / count;
    if (painted) for (let c = 0; c < 3; c++) colors[cell * 3 + c] /= painted;
  }
  return { colors, coverage, weights, columns, rows };
}

function colorAgreement(painting, reference) {
  let matched = 0, total = 0;
  for (let i = 0; i < reference.weights.length; i++) {
    let distanceSquared = 0;
    for (let c = 0; c < 3; c++) distanceSquared += (painting.colors[i * 3 + c] - reference.colors[i * 3 + c]) ** 2;
    const weight = reference.weights[i];
    matched += weight * painting.coverage[i] * Math.exp(-distanceSquared / COLOR_VARIANCE);
    total += weight;
  }
  return matched / total;
}

function structureAgreement(painting, reference) {
  let agreement = 0, energy = 0;
  const compare = (i, j) => {
    const coverage = Math.min(painting.coverage[i], painting.coverage[j]);
    let dot = 0, paintedEnergy = 0, referenceEnergy = 0;
    for (let c = 0; c < 3; c++) {
      const expected = reference.colors[j * 3 + c] - reference.colors[i * 3 + c];
      const actual = coverage ? painting.colors[j * 3 + c] - painting.colors[i * 3 + c] : 0;
      dot += actual * expected;
      paintedEnergy += actual * actual; referenceEnergy += expected * expected;
    }
    // Missing edges and extra scribbles both reduce the agreement. Blank cells earn no edge credit.
    agreement += coverage * 2 * Math.max(0, dot);
    energy += paintedEnergy + referenceEnergy;
  };
  for (let y = 0; y < reference.rows; y++) for (let x = 0; x < reference.columns; x++) {
    const i = y * reference.columns + x;
    if (x + 1 < reference.columns) compare(i, i + 1);
    if (y + 1 < reference.rows) compare(i, i + reference.columns);
  }
  return energy ? Math.min(1, agreement / energy) : 1;
}

export function comparePainting(canvas, target, width, height, blank) {
  const count = width * height;
  if (!Array.isArray(canvas) || !Array.isArray(target) || canvas.length !== count || target.length !== count) return 0;
  if (canvas.every(color => color === blank)) return 0;
  const frequencies = new Map();
  target.forEach(color => frequencies.set(color, (frequencies.get(color) || 0) + 1));
  // Balance common background colors against smaller features such as stars and faces.
  const weights = target.map(color => 1 / Math.sqrt(frequencies.get(color)));
  const paintedRGB = channels(canvas), referenceRGB = channels(target);
  let color = 0, structure = 0;
  for (const level of LEVELS) {
    const painting = pool(canvas, paintedRGB, weights, width, height, blank, level.block);
    const reference = pool(target, referenceRGB, weights, width, height, blank, level.block);
    if (level.colorWeight) color += level.colorWeight * colorAgreement(painting, reference);
    if (level.structureWeight) structure += level.structureWeight * structureAgreement(painting, reference);
  }
  const score = color * (.4 + .6 * structure);
  return Math.round(Math.max(0, Math.min(1, score)) * 1000) / 10;
}
