// Fetches the BGT layers with small things in the street, on top of scripts/raw.mjs.
// Usage: node scripts/more.mjs <out> <tx0> <ty0> <tx1> <ty1>. Skips what is there.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bgt } from '../src/world/worker/api.js';

const T = 200,
  LAYERS = [
    'bak',
    'kast',
    'bord',
    'spoor',
    'waterinrichtingselement_punt',
    'vegetatieobject_lijn',
    'weginrichtingselement_lijn',
  ],
  [out, ...n] = process.argv.slice(2),
  [x0, y0, x1, y1] = n.map(Number),
  todo = [];
await mkdir(out, { recursive: true });
for (let x = x0; x <= x1; x++)
  for (let y = y0; y <= y1; y++) if (!existsSync(join(out, `${x}_${y}.json`))) todo.push([x, y]);
let failed = 0,
  found = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let t; (t = todo.shift());)
      try {
        const [x, y] = t,
          layers = {};
        for (const name of LAYERS) {
          const list = await bgt(name, [x * T, y * T, x * T + T, y * T + T]);
          found += list.length;
          if (list.length)
            layers[name] = list.map(f => ({
              id: f.id,
              properties: {
                plus_type: f.properties.plus_type,
                functie: f.properties.functie,
                relatieve_hoogteligging: f.properties.relatieve_hoogteligging,
              },
              geometry: f.geometry,
            }));
        }
        await writeFile(join(out, `${x}_${y}.json`), JSON.stringify(layers));
      } catch (e) {
        failed++;
        console.error(`${t}: ${e.message}`);
      }
  }),
);
console.log(`${found} things, ${failed} tiles failed`);
if (failed) process.exitCode = 1;
