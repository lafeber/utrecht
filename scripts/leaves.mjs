// Makes one sheet of eight twigs, a kind of tree each, from the photographed leaves that scripts/life.mjs fetched.
// Usage: node scripts/leaves.mjs <life> . Writes src/assets/scans/twigs.webp: four across, two down, each 512 pixels.
import sharp from 'sharp';
const dir = process.argv[2],
  S = 512;
let seed = 7;
const rnd = (a = 1, b = 0) => {
  seed = (seed * 16807) % 2147483647;
  return b + ((seed % 10000) / 10000) * (a - b);
};
/** The separate leaves of a set, cut out, stem down. */
async function leaves(n, turn = 0) {
  const { data, info } = await sharp(`${dir}/LeafSet${String(n).padStart(3, '0')}.webp`)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
    { width: w, height: h } = info,
    seen = new Uint8Array(w * h),
    out = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || data[s * 4 + 3] < 128) continue;
    const q = [s];
    seen[s] = 1;
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    for (let k = 0; k < q.length; k++) {
      const o = q[k],
        x = o % w,
        y = (o / w) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const p of [o - 1, o + 1, o - w, o + w])
        if (p >= 0 && p < w * h && !seen[p] && data[p * 4 + 3] >= 128) ((seen[p] = 1), q.push(p));
    }
    const [a, b] = [x1 - x0 + 1, y1 - y0 + 1];
    // the sets have stray lines and dust in them
    if (q.length < 6000 || q.length < a * b * 0.25) continue;
    const cut = Buffer.alloc(a * b * 4);
    for (const o of q) {
      const t = (((o / w) | 0) - y0) * a + (o % w) - x0;
      for (let c = 0; c < 4; c++) cut[t * 4 + c] = data[o * 4 + c];
    }
    let img = sharp(cut, { raw: { width: a, height: b, channels: 4 } }).png();
    if (turn)
      img = sharp(await img.toBuffer())
        .rotate(turn)
        .png();
    out.push(await img.toBuffer());
  }
  return out;
}
/** One leaf, `len` pixels long, turned by `angle` degrees about its stem, which ends up at (x, y). */
async function put(list, src, x, y, len, angle, wide = 1, tone = 1) {
  const m = await sharp(src).metadata(),
    w = Math.max(3, Math.round((len * m.width * wide) / m.height)),
    h = Math.round(len),
    R = Math.ceil(Math.hypot(w / 2, h)) * 2;
  // put it on a square with the stem in the middle, then turn the square
  const leaf = await sharp(src).resize(w, h, { fit: 'fill' }).modulate({ brightness: tone }).png().toBuffer(),
    sq = await sharp({ create: { width: R, height: R, channels: 4, background: '#0000' } })
      .composite([{ input: leaf, left: Math.round(R / 2 - w / 2), top: Math.max(0, Math.round(R / 2 - h)) }])
      .png()
      .toBuffer(),
    { data, info } = await sharp(sq).rotate(angle, { background: '#0000' }).png().toBuffer({ resolveWithObject: true });
  let left = Math.round(x - info.width / 2),
    top = Math.round(y - info.height / 2);
  const cut = { left: Math.max(0, -left), top: Math.max(0, -top) };
  cut.width = Math.min(info.width, S - left) - cut.left;
  cut.height = Math.min(info.height, S - top) - cut.top;
  if (cut.width < 2 || cut.height < 2) return;
  list.push({ input: await sharp(data).extract(cut).png().toBuffer(), left: Math.max(0, left), top: Math.max(0, top) });
}
/** A twig that grows up from the middle of the lower edge, with side shoots. */
async function twig({ set, turn, len, step, spread = 55, wide, hang = 0, palm = 0, shoots = 5, colour = '#4a3c26' }) {
  const src = await leaves(set, turn),
    wood = [],
    list = [],
    line = async (x, y, a, l, size, deep) => {
      const pts = [[x, y]];
      let dir = a;
      for (let d = 0; d < l; d += step) {
        dir += rnd(7, -7) - hang * 0.0;
        x += Math.sin((dir * Math.PI) / 180) * step;
        y -= Math.cos((dir * Math.PI) / 180) * step;
        pts.push([x, y]);
        const k = size * (1 - 0.25 * (d / l)) * rnd(1.1, 0.8);
        if (palm) {
          if (Math.round(d / step) % 2 == 0)
            for (let i = 0; i < palm; i++) {
              const t = (i - (palm - 1) / 2) / (palm / 2);
              await put(
                list,
                src[(rnd(99) | 0) % src.length],
                x,
                y,
                k * (1 - 0.4 * Math.abs(t)),
                dir + t * 115 + rnd(8, -8),
                wide,
                rnd(1.06, 0.7),
              );
            }
        } else
          for (const s of [-1, 1])
            await put(
              list,
              src[(rnd(99) | 0) % src.length],
              x,
              y,
              k,
              dir + s * (spread + rnd(25, -25)),
              wide,
              rnd(1.08, 0.68),
            );
      }
      await put(list, src[0], x, y, size, dir, wide);
      wood.push(
        `<polyline points="${pts.map(p => p.map(v => v.toFixed(1)).join()).join(' ')}" fill="none" stroke="${colour}" stroke-width="${deep ? 4 : 7}"/>`,
      );
      return pts;
    };
  const main = await line(S / 2, S - 4, 0, S * 0.78, len, 0);
  for (let i = 0; i < shoots; i++) {
    const p = main[Math.floor(((i + 0.6) / (shoots + 0.4)) * (main.length - 1))];
    await line(p[0], p[1], (i % 2 ? 1 : -1) * rnd(62, 42), S * (0.42 - 0.035 * i), len * 0.9, 1);
  }
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${wood.join('')}</svg>`);
  return sharp({ create: { width: S, height: S, channels: 4, background: '#0000' } })
    .composite([{ input: svg }, ...list])
    .png()
    .toBuffer();
}
// the order is that of KINDS in src/props/trees.js
const sheet = [
  { set: 4, len: 92, step: 40 }, // lime
  { set: 10, len: 120, step: 58, spread: 62, shoots: 4 }, // plane, maple
  { set: 9, len: 80, step: 36 }, // elm, hornbeam, hazel
  { set: 16, len: 96, step: 40 }, // oak
  { set: 22, len: 120, step: 62, palm: 7, wide: 0.9, shoots: 3 }, // horse chestnut
  { set: 18, len: 130, step: 30, spread: 26, wide: 0.55, shoots: 4, colour: '#8a7a3a' }, // willow
  { set: 2, len: 120, step: 46, spread: 60, shoots: 5 }, // ash, robinia: feathered
  { set: 24, len: 74, step: 32 }, // cherry, pear, birch
];
const parts = [];
for (const [i, t] of sheet.entries()) parts.push({ input: await twig(t), left: (i % 4) * S, top: ((i / 4) | 0) * S });
const { data, info } = await sharp({ create: { width: 4 * S, height: 2 * S, channels: 4, background: '#0000' } })
  .composite(parts)
  .raw()
  .toBuffer({ resolveWithObject: true });
// let the green run on below the cut-out, so no dark rim shows when the sheet is made smaller
const { width: w, height: h } = info,
  rgb = Buffer.alloc(w * h * 3);
const small = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
  .resize(w / 16, h / 16)
  .raw()
  .toBuffer();
for (let i = 0; i < w * h; i++) {
  const a = data[i * 4 + 3] / 255,
    j = ((((i / w) | 0) >> 4) * (w / 16) + ((i % w) >> 4)) * 4,
    sa = small[j + 3] > 8;
  for (let c = 0; c < 3; c++)
    rgb[i * 3 + c] = Math.round(data[i * 4 + c] * a + (sa ? small[j + c] : [70, 92, 30][c]) * (1 - a));
}
const alpha = Buffer.alloc(w * h);
for (let i = 0; i < w * h; i++) alpha[i] = data[i * 4 + 3];
await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
  .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
  .webp({ quality: 86, alphaQuality: 90 })
  .toFile('src/assets/scans/twigs.webp');
