// Trees with their species, photographed leaves. Writes them, made small, to <out>.
// Usage: node scripts/life.mjs <out>. Needs curl and unzip.
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const out = process.argv[2] ?? 'life',
  [X0, Y0, X1, Y1] = [677 * 200, 2272 * 200, 694 * 200, 2286 * 200];
mkdirSync(out, { recursive: true });
const json = async u => {
  for (let i = 0; ; i++)
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return await r.json();
    } catch (e) {
      if (i > 2) throw e;
      await new Promise(r => setTimeout(r, 2000));
    }
};

// --- trees: place, genus and year of planting, from the tree map of the city
{
  const base = 'https://services-eu1.arcgis.com/SMnoOtmU2UWf0vRp/arcgis/rest/services/bomenkaart_2026/FeatureServer',
    id = (await json(`${base}?f=json`)).layers[0].id,
    trees = [],
    kinds = {};
  for (let offset = 0; ; offset += 2000) {
    const q = new URLSearchParams({
        where: '1=1',
        outFields: 'Wetenschap,plantjaar',
        f: 'json',
        outSR: 28992,
        inSR: 28992,
        geometry: [X0, Y0, X1, Y1].join(','),
        geometryType: 'esriGeometryEnvelope',
        orderByFields: 'OBJECTID',
        resultOffset: offset,
        resultRecordCount: 2000,
      }),
      j = await json(`${base}/${id}/query?${q}`);
    for (const { attributes: a, geometry: g } of j.features) {
      const name = (a.Wetenschap ?? '').split(' ').slice(0, 2).join(' ');
      kinds[name] = (kinds[name] ?? 0) + 1;
      trees.push([Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, a.Wetenschap ?? '', a.plantjaar ?? 0]);
    }
    if (!j.exceededTransferLimit) break;
  }
  writeFileSync(`${out}/trees.json`, JSON.stringify(trees));
  writeFileSync(
    `${out}/kinds.txt`,
    Object.entries(kinds)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${n} ${k}`)
      .join('\n'),
  );
  console.log(trees.length, 'trees');
}

// --- leaves: colour with its cut-out, 1024 pixels
for (const n of [1, 2, 3, 4, 5, 9, 10, 14, 16, 18, 22, 23, 24, 25, 29, 21, 8]) {
  const id = `LeafSet${String(n).padStart(3, '0')}`,
    tmp = `/tmp/${id}`;
  try {
    execSync(
      `curl -sfL -A github.com/lafeber/utrecht -o ${tmp}.zip 'https://ambientcg.com/get?file=${id}_1K-JPG.zip' && mkdir -p ${tmp} && unzip -qo ${tmp}.zip -d ${tmp}`,
    );
    const f = k => `${tmp}/${readdirSync(tmp).find(v => v.includes(k))}`,
      a = await sharp(f('Opacity')).resize(1024, 1024, { fit: 'fill' }).greyscale().raw().toBuffer();
    // first the colours alone: sharp would take the new channel away again with the old one
    const c = await sharp(f('Color')).resize(1024, 1024, { fit: 'fill' }).removeAlpha().raw().toBuffer(),
      raw = { width: 1024, height: 1024 };
    await sharp(c, { raw: { ...raw, channels: 3 } })
      .joinChannel(a, { raw: { ...raw, channels: 1 } })
      .webp({ quality: 88 })
      .toFile(`${out}/${id}.webp`);
  } catch (e) {
    console.log('no', id, e.message.slice(0, 200));
  }
  rmSync(tmp, { recursive: true, force: true });
}

// who made the new scans
for (const id of [
  'bark_brown_02',
  'bark_platanus',
  'forest_leaves_02',
  'snow_02',
  'qwantani_sunrise_puresky',
  'qwantani_dusk_2_puresky',
  'kloofendal_overcast_puresky',
  'kloofendal_misty_morning_puresky',
]) {
  const i = await json(`https://api.polyhaven.com/info/${id}`);
  console.log('by', id, Object.keys(i.authors).join(', '), JSON.stringify(i.dimensions ?? ''));
}
