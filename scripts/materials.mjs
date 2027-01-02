// Fetches the scans named in src/materials.json from Poly Haven and ambientCG and makes them small.
// Layers with a relief also get <id>_h.avif: how high every point lies.
// Textures: <id>_a.avif holds the colour, <id>_n.avif the slope (red, green) and roughness (blue).
// Skies: <id>.webp holds light, cut off at `range` and stored as a square root; sky.json tells where the sun stood.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FloatType } from 'three';

const out = process.argv[2] ?? 'src/assets/scans',
  list = JSON.parse(await readFile(new URL('../src/materials.json', import.meta.url), 'utf8'));
const get = async url => {
  const r = await fetch(url, { headers: { 'user-agent': 'utrecht-on-foot asset build' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};
await mkdir(out, { recursive: true });

// what is there already stays; to fetch something again, throw its files away first
const { means, skies } = JSON.parse(await readFile(new URL('../src/assets/scans/scans.json', import.meta.url), 'utf8')),
  has = f => existsSync(new URL(`../src/assets/scans/${f}`, import.meta.url)),
  makers = {};

/** Colour, slope, roughness and height of a scan, as picture files. */
async function maps(id, from) {
  if (from == 'ambientCG') {
    const dir = mkdtempSync(join(tmpdir(), 'scan')),
      zip = join(dir, 'a.zip');
    await writeFile(zip, await get(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`));
    execFileSync('unzip', ['-q', zip, '-d', dir]);
    return Promise.all(
      ['Color', 'NormalGL', 'Roughness', 'Displacement'].map(k => readFile(join(dir, `${id}_1K-JPG_${k}.jpg`))),
    );
  }
  const f = JSON.parse(await get(`https://api.polyhaven.com/files/${id}`)),
    // not every scan names its maps the same way
    pick = re => {
      const k = Object.keys(f).find(k => re.test(k) && f[k]['1k']);
      if (!k) throw new Error(`${id} has no ${re}: ${Object.keys(f)}`);
      return get((f[k]['1k'].jpg ?? f[k]['1k'].png).url);
    };
  return Promise.all([
    pick(/^(diff|col|albedo)/i),
    pick(/^nor_gl/i),
    pick(/^rough/i),
    pick(/^disp/i).catch(() => null),
  ]);
}
async function scan({ id, from, relief }) {
  if (from != 'ambientCG') {
    const { authors } = JSON.parse(await get(`https://api.polyhaven.com/info/${id}`));
    makers[id] = Object.keys(authors).join(', ');
  }
  if (means[id] && has(`${id}_a.avif`) && (!relief || has(`${id}_h.avif`))) return;
  const [a, n, r, d] = await maps(id, from);
  const S = 1024,
    raw = (b, c) =>
      sharp(b)
        .resize(S, S)
        .toColourspace('srgb')
        .removeAlpha()
        .raw()
        .toBuffer()
        .then(d => ({ d, c: d.length / S / S, w: c })),
    [N, R, A] = await Promise.all([raw(n), raw(r), raw(a)]);
  const mix = Buffer.alloc(S * S * 3);
  for (let i = 0; i < S * S; i++) {
    mix[i * 3] = N.d[i * N.c];
    mix[i * 3 + 1] = N.d[i * N.c + 1];
    mix[i * 3 + 2] = R.d[i * R.c];
  }
  // the mean colour, in linear light, so a wall can be given a colour of its own
  const sum = [0, 0, 0];
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) sum[k] += (A.d[i * A.c + k] / 255) ** 2.2;
  means[id] = sum.map(v => Math.round((v / S / S) * 1000) / 1000);
  await sharp(A.d, { raw: { width: S, height: S, channels: A.c } })
    .avif({ quality: 62, effort: 6 })
    .toFile(join(out, `${id}_a.avif`));
  await sharp(mix, { raw: { width: S, height: S, channels: 3 } })
    .avif({ quality: 68, chromaSubsampling: '4:4:4', effort: 6 })
    .toFile(join(out, `${id}_n.avif`));
  if (relief) {
    // stretched, so that the lowest joints are black and the highest bricks white
    const h = await sharp(d).resize(S, S).greyscale().normalise({ lower: 1, upper: 99 }).raw().toBuffer();
    await sharp(h, { raw: { width: S, height: S, channels: 1 } })
      .avif({ quality: 60, effort: 6 })
      .toFile(join(out, `${id}_h.avif`));
  }
  console.log(id, means[id].join(' '));
}

const todo = [...list.textures];
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (todo.length) await scan(todo.shift());
  }),
);
for (const k in means) if (!list.textures.some(t => t.id == k)) delete means[k];

for (const { id } of list.skies) {
  if (skies[id] && has(`${id}.webp`)) continue;
  const f = JSON.parse(await get(`https://api.polyhaven.com/files/${id}`)),
    b = await get(f.hdri['2k'].hdr.url),
    {
      data,
      width: w,
      height: h,
    } = new HDRLoader().setDataType(FloatType).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
    c = data.length / w / h;
  let best = 0,
    at = 0,
    total = [0, 0, 0],
    weight = 0;
  for (let i = 0; i < w * h; i++) {
    const l = data[i * c] * 0.21 + data[i * c + 1] * 0.72 + data[i * c + 2] * 0.07,
      v = ((i / w) | 0) / h;
    if (l > best) ((best = l), (at = i));
    if (v < 0.5) {
      const k = Math.sin(v * Math.PI);
      weight += k;
      for (let q = 0; q < 3; q++) total[q] += Math.min(data[i * c + q], 20) * k;
    }
  }
  const mean = total.map(v => v / weight),
    range = Math.max(...mean) * 9;
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++)
    for (let q = 0; q < 3; q++) px[i * 3 + q] = Math.round(255 * Math.sqrt(Math.min(1, data[i * c + q] / range)));
  await sharp(px, { raw: { width: w, height: h, channels: 3 } })
    .extract({ left: 0, top: 0, width: w, height: Math.round(h * 0.53) })
    .webp({ quality: 90 })
    .toFile(join(out, `${id}.webp`));
  skies[id] = { range, mean, peak: best, sun: [((at % w) + 0.5) / w, (((at / w) | 0) + 0.5) / h] };
  console.log(id, JSON.stringify(skies[id]));
}
await writeFile(join(out, 'scans.json'), JSON.stringify({ means, skies }));
console.log('makers', JSON.stringify(makers));
