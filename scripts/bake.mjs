// Turns the raw tiles into finished ones. Usage: node scripts/bake.mjs <raw> <out>
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pack } from '../src/world/format.js';
import { bake } from './city/tile.mjs';

const [raw, out] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const names = (await readdir(raw))
    .filter(f => /^\d+_\d+\.json\.gz$/.test(f))
    .map(f => f.split('.')[0])
    .sort(),
  tiles = [];
const far = {},
  heights = {};
let bytes = 0;
for (const name of names) {
  const began = Date.now();
  try {
    const { near, far: f } = bake(raw, ...name.split('_').map(Number)),
      z = gzipSync(near, { level: 9 });
    heights[name] = Math.round(f.y * 100) / 100;
    for (const [k, a] of Object.entries(f.arrays)) far[`${name}:${k}`] = a;
    await writeFile(join(out, `${name}.bin`), z);
    tiles.push(name);
    bytes += z.length;
    console.log(`${name}: ${Math.round(z.length / 1024)} kB in ${Date.now() - began} ms`);
  } catch (e) {
    console.error(`${name}: ${e.stack}`);
    process.exitCode = 1;
  }
}
await writeFile(join(out, 'index.json'), JSON.stringify({ v: 1, made: new Date().toISOString().slice(0, 10), tiles }));
const z = gzipSync(pack({ v: 1, heights }, far), { level: 9 });
await writeFile(join(out, 'far.bin'), z);
console.log(`seen from afar: ${Math.round(z.length / 1024)} kB`);
console.log(`${tiles.length} tiles, ${(bytes / 1e6).toFixed(1)} MB`);
