// Draws the map of the finished city from its tiles, one pixel per metre, and hides the finds in it. Usage: node scripts/map.mjs [public/city]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { unpack } from '../src/world/format.js';
import { MC } from '../src/ui/colours.js';

const dir = process.argv[2] ?? 'public/city',
  names = readdirSync(dir).filter(f => /^\d+_\d+\.bin$/.test(f)),
  at = names.map(f => f.split(/[_.]/).map(Number)),
  x0 = Math.min(...at.map(a => a[0])),
  x1 = Math.max(...at.map(a => a[0])),
  y0 = Math.min(...at.map(a => a[1])),
  y1 = Math.max(...at.map(a => a[1])),
  W = (x1 - x0 + 1) * 200,
  H = (y1 - y0 + 1) * 200,
  px = Buffer.alloc(W * H * 3, 214);
names.forEach((f, n) => {
  const b = gunzipSync(readFileSync(`${dir}/${f}`)),
    { arrays } = unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
    [tx, ty] = at[n];
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 200; x++) {
      // four cells of half a metre; the rarest colour does not matter at this size
      const o = (y * 2 + 1) * 400 + x * 2 + 1,
        c = MC[arrays.up?.[o] || arrays.low[o]] ?? MC[0],
        i = ((H - 1 - ((ty - y0) * 200 + y)) * W + (tx - x0) * 200 + x) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
});
await sharp(px, { raw: { width: W, height: H, channels: 3 } })
  .webp({ quality: 72, effort: 6 })
  .toFile('src/assets/map.webp');

// --- finds: cats on the pavement along a wall, and things on the bottom of the canals. Always the same ones.
let seed = 20270101;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
  tiles = new Map(names.map((f, n) => [at[n].slice(0, 2).join(), f])),
  open = f => {
    const b = gunzipSync(readFileSync(`${dir}/${f}`));
    return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).arrays;
  },
  finds = { cat: [], canal: [] },
  centre = [136800, 455700];
for (let k = 0; k < 4000 && (finds.cat.length < 30 || finds.canal.length < 30); k++) {
  const kind = finds.cat.length < 30 && (k % 2 || finds.canal.length >= 30) ? 'cat' : 'canal',
    r = 1150 * Math.sqrt(rnd()),
    a = rnd() * 6.283,
    X = centre[0] + Math.cos(a) * r,
    Y = centre[1] + Math.sin(a) * r * 1.1,
    f = tiles.get([Math.floor(X / 200), Math.floor(Y / 200)].join());
  if (!f || finds[kind].length >= 30 || finds[kind].some(p => Math.hypot(p[0] - X, p[1] - Y) < 130)) continue;
  const t = open(f),
    get = (i, j) => (i < 0 || j < 0 || i > 399 || j > 399 ? -1 : t.up?.[j * 400 + i] || t.low[j * 400 + i]),
    i0 = Math.floor((X % 200) * 2),
    j0 = Math.floor((Y % 200) * 2);
  out: for (let d = 0; d < 70; d++)
    for (let q = 0; q < 8 + d * 4; q++) {
      const b = (q / (8 + d * 4)) * 6.283,
        i = Math.round(i0 + Math.cos(b) * d),
        j = Math.round(j0 + Math.sin(b) * d),
        c = get(i, j),
        near = (n, ok) => [-n, 0, n].every(u => [-n, 0, n].every(v => ok(get(i + u, j + v))));
      if (
        kind == 'cat'
          ? c != 4 ||
            ![
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ].some(([u, v]) => get(i + u, j + v) == 9) ||
            !near(1, v => v == 4 || v == 9 || v == 5)
          : !near(3, v => v == 1)
      )
        continue;
      finds[kind].push(
        [Math.floor(X / 200) * 200 + i / 2 + 0.25, Math.floor(Y / 200) * 200 + j / 2 + 0.25].map(
          v => Math.round(v * 4) / 4,
        ),
      );
      break out;
    }
}
writeFileSync('src/finds.json', JSON.stringify(finds));
console.log(`${finds.cat.length} cats, ${finds.canal.length} things in the water`);
console.log(`${W} by ${H} m from ${x0},${y0}`);
