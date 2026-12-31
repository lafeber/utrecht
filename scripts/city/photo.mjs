// Colours of roofs, from the aerial photo.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { T } from '../../src/config.js';

const PX = 4; // pixels a metre
/** Reads the photos of a tile and its neighbours; colour(x, y) then gives a pixel at RD coordinates, or null. */
export class Photos {
  constructor(dir) {
    this.dir = dir;
    this.kept = new Map();
  }
  async around(tx, ty) {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const k = `${tx + a}_${ty + b}`,
          file = join(this.dir ?? '', `${k}.jpg`);
        if (this.kept.has(k)) continue;
        this.kept.set(k, this.dir && existsSync(file) ? await sharp(file).removeAlpha().raw().toBuffer() : null);
      }
    for (const k of this.kept.keys()) {
      const [x, y] = k.split('_').map(Number);
      if (Math.abs(x - tx) > 1 || Math.abs(y - ty) > 1) this.kept.delete(k);
    }
  }
  at(x, y) {
    const tx = Math.floor(x / T),
      ty = Math.floor(y / T),
      p = this.kept.get(`${tx}_${ty}`);
    if (!p) return null;
    const c = Math.floor((x - tx * T) * PX),
      r = T * PX - 1 - Math.floor((y - ty * T) * PX),
      i = (r * T * PX + c) * 3;
    return [p[i], p[i + 1], p[i + 2]];
  }
}
const linear = v => (v / 255) ** 2.2,
  light = c => c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07;
/**
 * One colour for a set of pixels, in linear light. The sun stood low when the photo was made, so half of a roof lies in
 * shade: take what lies between the 55th and 85th in a hundred, which leaves out shade as well as glare.
 */
export function roofColour(pixels) {
  if (pixels.length < 24) return null;
  const s = pixels.map(p => p.map(linear)).sort((a, b) => light(a) - light(b)),
    part = s.slice(Math.floor(s.length * 0.55), Math.ceil(s.length * 0.85)),
    c = [0, 1, 2].map(k => part.reduce((a, p) => a + p[k], 0) / part.length),
    l = light(c),
    want = Math.max(0.055, Math.min(0.5, l));
  return c.map(v => Math.round(Math.min(0.85, (v / l) * want) * 1000) / 1000);
}
