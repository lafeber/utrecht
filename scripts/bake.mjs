// Turns the raw tiles into finished ones. Usage: node scripts/bake.mjs <raw> <out> [<extra>]
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pack, VERSION } from '../src/world/format.js';
import { Photos } from './city/photo.mjs';
import { bake } from './city/tile.mjs';
import { Panes } from './city/panes.mjs';
import { Walls } from './city/walls.mjs';

const [raw, out, extra] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const names = (await readdir(raw))
    .filter(f => /^\d+_\d+\.json\.gz$/.test(f))
    .map(f => f.split('.')[0])
    .sort(),
  tiles = [];
const far = {},
  heights = {};
const photos = new Photos(extra);
// what buildings are for, from the BAG: 1 a shop, 2 a cafe or restaurant, 3 an office
let uses = null;
if (extra) {
  uses = new Map();
  for (const f of (await readdir(extra)).filter(f => f.endsWith('.json')))
    for (const { use, area, pand } of JSON.parse(await readFile(join(extra, f), 'utf8'))) {
      const u = /winkel/.test(use) ? 1 : /bijeenkomst/.test(use) && area < 900 ? 2 : /kantoor/.test(use) ? 3 : 0;
      if (u && (!uses.has(pand) || uses.get(pand) > u)) uses.set(pand, u);
    }
}
const shops = JSON.parse(await readFile(new URL('data/shops.json', import.meta.url), 'utf8')).list;
const data = async f => JSON.parse(await readFile(new URL(`data/${f}.json`, import.meta.url), 'utf8')).list,
  seen = await data('walls'),
  walls = new Walls(seen),
  panes = new Panes(await data('panes'));
const fronts = [];
let bytes = 0;
for (const name of names) {
  const began = Date.now();
  try {
    const [tx, ty] = name.split('_').map(Number);
    if (extra) await photos.around(tx, ty);
    const { near, far: f, faces } = bake(raw, tx, ty, extra ? photos : null, uses, shops, walls, panes),
      z = gzipSync(near, { level: 9 });
    heights[name] = Math.round(f.y * 100) / 100;
    fronts.push(...faces.map(q => q.map((v, i) => (i ? Math.round(v * 1000) / 1000 : v))));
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
await writeFile(
  join(out, 'index.json'),
  JSON.stringify({ v: VERSION, made: new Date().toISOString().slice(0, 10), tiles }),
);
const z = gzipSync(pack({ v: 1, heights }, far), { level: 9 });
await writeFile(join(out, 'far.bin'), z);
console.log(`seen from afar: ${Math.round(z.length / 1024)} kB`);
console.log(`${tiles.length} tiles, ${(bytes / 1e6).toFixed(1)} MB`);
// every front on a street, for scripts/walls.py, which looks at photos to find out what it is made of
if (process.env.FRONTS) await writeFile(process.env.FRONTS, JSON.stringify(fronts));
