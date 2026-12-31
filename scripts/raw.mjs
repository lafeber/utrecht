// Fetches the open data the city is made of and keeps it, trimmed and compressed, per 200 m tile.
// Usage: node scripts/raw.mjs <out> <tx0> <ty0> <tx1> <ty1> [--all]   (tile numbers: RD metres / 200, inclusive)
// --all takes every BGT layer, to see what there is. Tiles already in <out> are skipped.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fromArrayBuffer } from 'geotiff';
import { bag, bgt, BGT_LAYERS, collections, setBagBases } from '../src/world/worker/api.js';

const AHN = 'https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/wcs/v1_0';
const T = 200,
  MARGIN = 4; // metres of extra height data around a tile, so neighbours meet

/** Heights in centimetres on a 0.5 m grid, first row in the north; -32768 where the AHN has a hole. */
async function heights(layer, [x0, y0, x1, y1]) {
  const q = new URLSearchParams({
    SERVICE: 'WCS',
    VERSION: '2.0.1',
    REQUEST: 'GetCoverage',
    CoverageId: layer,
    FORMAT: 'image/tiff',
  });
  const url = `${AHN}?${q}&SUBSET=x(${x0 - MARGIN},${x1 + MARGIN})&SUBSET=y(${y0 - MARGIN},${y1 + MARGIN})`;
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url),
        type = r.headers.get('content-type');
      if (!r.ok || !/tif/.test(type)) throw new Error(`AHN ${r.status} ${type} ${(await r.text()).slice(0, 300)}`);
      const image = await (await fromArrayBuffer(await r.arrayBuffer())).getImage(),
        [d] = await image.readRasters();
      const out = new Int16Array(d.length);
      for (let k = 0; k < d.length; k++) out[k] = Math.abs(d[k]) < 320 ? Math.round(d[k] * 100) : -32768;
      return {
        w: image.getWidth(),
        h: image.getHeight(),
        box: image.getBoundingBox(),
        d: Buffer.from(out.buffer).toString('base64'),
      };
    } catch (e) {
      if (i > 2) throw e;
      await new Promise(r => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

const KEEP =
  /^(functie|fysiek_voorkomen|plus_fysiek_voorkomen|type|plus_type|type_\w+|relatieve_hoogteligging|status|plus_status|hoort_bij\w*|tekst|openbareruimtenaam|hoek|positie\w*)$/;
const pick = (o, test) => Object.fromEntries(Object.entries(o ?? {}).filter(([k, v]) => v != null && test.test(k)));
const round = c => (typeof c[0] == 'number' ? c.map(v => Math.round(v * 1000) / 1000) : c.map(round));

function trimBag({ f, tf }) {
  for (const o of Object.values(f.CityObjects)) {
    o.attributes = pick(
      o.attributes,
      /^(oorspronkelijkbouwjaar|b3_h_maaiveld|b3_z_maaiveld|b3_dak_type|b3_bouwlagen|b3_z_max|status)$/,
    );
    o.geometry = (o.geometry ?? []).filter(g => ['0', '2.2'].includes(String(g.lod)));
    for (const g of o.geometry)
      if (g.semantics) g.semantics.surfaces = g.semantics.surfaces.map(s => ({ type: s.type }));
  }
  return { f: { id: f.id, CityObjects: f.CityObjects, vertices: f.vertices }, tf };
}

async function tile(out, tx, ty, layers) {
  const b = [tx * T, ty * T, tx * T + T, ty * T + T];
  const [bagR, dtm, dsm, ...L] = await Promise.all([
    bag(b),
    heights('dtm_05m', b),
    heights('dsm_05m', b),
    ...layers.map(n => bgt(n, b)),
  ]);
  const bgtR = {};
  layers.forEach((n, i) => {
    if (L[i].length)
      bgtR[n] = L[i].map(f => ({
        id: f.id,
        properties: pick(f.properties, KEEP),
        geometry: { type: f.geometry.type, coordinates: round(f.geometry.coordinates) },
      }));
  });
  const z = gzipSync(JSON.stringify({ tx, ty, bag: bagR.map(trimBag), bgt: bgtR, dtm, dsm }), { level: 9 });
  await writeFile(join(out, `${tx}_${ty}.json.gz`), z);
  console.log(
    `${tx},${ty}: ${bagR.length} buildings, ${Object.entries(bgtR)
      .map(([k, v]) => `${k} ${v.length}`)
      .join(', ')}, ${Math.round(z.length / 1024)} kB`,
  );
}

const [out, ...n] = process.argv.slice(2).filter(a => a != '--all'),
  [x0, y0, x1, y1] = n.map(Number);
await mkdir(out, { recursive: true });
setBagBases(['https://api.3dbag.nl']);
const layers = process.argv.includes('--all')
    ? await collections()
    : [...BGT_LAYERS, 'kunstwerkdeel_vlak', 'scheiding_vlak', 'scheiding_lijn', 'straatmeubilair', 'put'],
  todo = [];
for (let x = x0; x <= x1; x++)
  for (let y = y0; y <= y1; y++) if (!existsSync(join(out, `${x}_${y}.json.gz`))) todo.push([x, y]);
let failed = 0;
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let t; (t = todo.shift());)
      await tile(out, ...t, layers).catch(e => (failed++, console.error(`${t}: ${e.message}`)));
  }),
);
if (failed) {
  console.error(`${failed} tiles failed; run again to fetch only those.`);
  process.exitCode = 1;
}
