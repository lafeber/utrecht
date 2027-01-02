// Draws sheets of the free (CC0) scans of Poly Haven and ambientCG, to choose materials from by eye.
// Usage: node scripts/swatches.mjs <out folder>
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const out = process.argv[2],
  head = { 'user-agent': 'utrecht-on-foot asset build' },
  json = async url => (await fetch(url, { headers: head })).json(),
  sets = {};
await mkdir(out, { recursive: true });
const all = await json('https://api.polyhaven.com/assets?type=textures');
const want = {
  brick: /brick/,
  plaster: /plaster|concrete|stucco|wall/,
  wood: /wood|door|paint|plank/,
  roof: /roof|slate|tile/,
  floor: /pav|cobble|brick.*floor|floor/,
};
for (const [name, re] of Object.entries(want))
  sets[`ph-${name}`] = Object.entries(all)
    .filter(([id, a]) => re.test(`${id} ${a.categories.join(' ')}`))
    .map(([id, a]) => ({
      id,
      note: `${((a.dimensions?.[0] ?? 0) / 1000).toFixed(1)}m`,
      url: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=230&height=230`,
    }));
for (const q of [
  'Bricks',
  'Plaster',
  'PaintedWood',
  'PaintedPlaster',
  'RoofingTiles',
  'PavingStones',
  'Wood',
  'Concrete',
]) {
  const list = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const r = await json(
      `https://ambientcg.com/api/v2/full_json?type=Material&q=${q}&limit=100&offset=${offset}&include=imageData,dimensionsData`,
    );
    list.push(...(r.foundAssets ?? []));
    if ((r.foundAssets ?? []).length < 100) break;
  }
  sets[`acg-${q}`] = list
    .filter(a => a.assetId.startsWith(q))
    .map(a => ({
      id: a.assetId,
      note: `${(a.dimensionX ?? 0) / 100}m`,
      url: a.previewImage?.['256-JPG-FFFFFF'] ?? a.previewImage?.['256-PNG'],
    }));
}
await writeFile(`${out}/list.json`, JSON.stringify(sets));
const C = 200,
  COLS = 9;
for (const [name, list] of Object.entries(sets)) {
  console.log(name, list.length);
  for (let page = 0; page * 54 < list.length; page++) {
    const some = list.slice(page * 54, page * 54 + 54),
      parts = [];
    await Promise.all(
      some.map(async ({ id, note, url }, i) => {
        const [x, y] = [(i % COLS) * C, Math.floor(i / COLS) * (C + 16)];
        try {
          const b = Buffer.from(await (await fetch(url, { headers: head })).arrayBuffer());
          parts.push({
            input: await sharp(b)
              .resize(C - 4, C - 4, { fit: 'cover' })
              .flatten()
              .png()
              .toBuffer(),
            left: x,
            top: y,
          });
        } catch (e) {
          console.log(id, e.message);
        }
        parts.push({
          input: Buffer.from(
            `<svg width="${C}" height="16"><text x="2" y="12" font-size="12" font-family="sans-serif">${id} ${note}</text></svg>`,
          ),
          left: x,
          top: y + C - 3,
        });
      }),
    );
    await sharp({
      create: { width: C * COLS, height: Math.ceil(some.length / COLS) * (C + 16), channels: 3, background: '#fff' },
    })
      .composite(parts)
      .jpeg({ quality: 80 })
      .toFile(`${out}/${name}-${page}.jpg`);
  }
}
