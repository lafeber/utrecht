// Fetches what the facades and roofs need on top of scripts/raw.mjs: an aerial photo and what the BAG says buildings are for.
// Usage: node scripts/extra.mjs <out> <tx0> <ty0> <tx1> <ty1>. Writes <tx>_<ty>.jpg and <tx>_<ty>.json; skips what is there.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const T = 200,
  PHOTO = 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0',
  BAG = 'https://service.pdok.nl/lv/bag/wfs/v2_0';
async function get(url, kind) {
  for (let i = 0; ; i++)
    try {
      const r = await fetch(url),
        type = r.headers.get('content-type') ?? '';
      if (!r.ok || !type.includes(kind)) throw new Error(`${r.status} ${type} ${(await r.text()).slice(0, 300)}`);
      return kind == 'json' ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i > 2) throw e;
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
}
/** 25 cm a pixel, north up. */
const photo = b =>
  get(
    `${PHOTO}?${new URLSearchParams({ SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetMap', LAYERS: 'Actueel_orthoHR', STYLES: '', CRS: 'EPSG:28992', BBOX: b.join(','), WIDTH: 800, HEIGHT: 800, FORMAT: 'image/jpeg' })}`,
    'jpeg',
  );
/** Where the shops and cafes are. Only the use, the size and the building are kept: no addresses. */
async function uses(b) {
  const out = [];
  for (let start = 0; start < 9000; start += 1000) {
    const q = new URLSearchParams({
        service: 'WFS',
        version: '2.0.0',
        request: 'GetFeature',
        typeName: 'bag:verblijfsobject',
        outputFormat: 'application/json',
        srsName: 'EPSG:28992',
        bbox: `${b.join(',')},urn:ogc:def:crs:EPSG::28992`,
        count: 1000,
        startIndex: start,
      }),
      { features = [] } = await get(`${BAG}?${q}`, 'json');
    if (!start && !globalThis.shown) {
      globalThis.shown = true;
      console.log('an example:', Object.keys(features[0]?.properties ?? {}).join(' '), features[0]?.geometry?.type);
    }
    for (const { properties: p, geometry: g } of features)
      if (/winkel|bijeenkomst|logies|kantoor|industrie|onderwijs/.test(p.gebruiksdoel ?? '') && g)
        out.push({
          use: p.gebruiksdoel,
          area: +p.oppervlakte || 0,
          pand: p.pandidentificatie,
          at: g.coordinates.slice(0, 2).map(v => Math.round(v * 10) / 10),
        });
    if (features.length < 1000) break;
  }
  return out;
}

const [out, ...n] = process.argv.slice(2),
  [x0, y0, x1, y1] = n.map(Number),
  todo = [];
await mkdir(out, { recursive: true });
for (let x = x0; x <= x1; x++)
  for (let y = y0; y <= y1; y++) if (!existsSync(join(out, `${x}_${y}.json`))) todo.push([x, y]);
let failed = 0;
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let t; (t = todo.shift());) {
      const [x, y] = t,
        b = [x * T, y * T, x * T + T, y * T + T],
        at = join(out, `${x}_${y}`);
      try {
        const [jpg, list] = await Promise.all([photo(b), uses(b)]);
        await writeFile(`${at}.jpg`, jpg);
        await writeFile(`${at}.json`, JSON.stringify(list));
        console.log(`${t}: ${Math.round(jpg.length / 1024)} kB, ${list.length} uses`);
      } catch (e) {
        failed++;
        console.error(`${t}: ${e.message}`);
      }
    }
  }),
);
if (failed) process.exitCode = 1;
