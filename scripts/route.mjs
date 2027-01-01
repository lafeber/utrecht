// Checks where one can sail: which water hangs together from the Oudegracht, and how high the bridges are.
// Usage: node scripts/route.mjs [public/city]
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../src/world/format.js';

const dir = process.argv[2] ?? 'public/city',
  N = 400,
  tiles = new Map();
for (const f of readdirSync(dir).filter(f => /^\d+_\d+\.bin$/.test(f))) {
  const b = gunzipSync(readFileSync(`${dir}/${f}`));
  const { arrays } = unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  // heights are stored as differences
  for (const h of [arrays.lowH, arrays.upH]) for (let i = 1; i < h.length; i++) h[i] += h[i - 1];
  tiles.set(f.slice(0, -4), arrays);
}
// metres RD to what is there: water level and the room above it
const at = (x, y) => {
  const tx = Math.floor(x / 200),
    ty = Math.floor(y / 200),
    t = tiles.get(`${tx}_${ty}`);
  if (!t) return null;
  const o = Math.floor((y - ty * 200) * 2) * N + Math.floor((x - tx * 200) * 2);
  if (t.low[o] != 1) return null;
  const level = t.lowH[o] / 100;
  return { level, room: t.up?.[o] && t.up[o] != 9 ? t.upH[o] / 100 - 0.5 - level : 99 };
};
/** Everything that can be reached with a boat of half-width w that needs `high` metres. */
function reach(w, high) {
  const from = [136538, 455969],
    seen = new Map([[from.join(), 99]]),
    queue = [from],
    start = at(...from).level,
    ok = (x, y) => {
      let room = 99;
      for (const [a, b] of [
        [0, 0],
        [w, 0],
        [-w, 0],
        [0, w],
        [0, -w],
      ]) {
        const q = at(x + a, y + b);
        if (!q || Math.abs(q.level - start) > 0.4) return null;
        room = Math.min(room, q.room);
      }
      return room > high ? room : null;
    };
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const p = [x + a, y + b],
        k = p.join();
      if (seen.has(k)) continue;
      const r = ok(...p);
      if (r == null) continue;
      seen.set(k, r);
      queue.push(p);
    }
  }
  return seen;
}
const SPOTS = {
  'Oudegracht at the Gaardbrug': [136726, 455738],
  Weerdsluis: [136560, 456560],
  'Ledig Erf': [136905, 454840],
  Nieuwegracht: [137117, 455405],
  'singel at Lucasbolwerk': [137160, 456240],
  'singel at the Sterrenburg': [137215, 455230],
  'singel at the Moreelsepark': [136403, 455600],
  'Kromme Rijn': [137320, 454590],
};
for (const [name, w, high] of [
  ['canoe', 0.5, 0.75],
  ['sloop', 1.1, 0.75],
]) {
  const seen = reach(w, high);
  console.log(`${name}: ${(seen.size / 1e4).toFixed(1)} ha of water`);
  for (const [s, [x, y]] of Object.entries(SPOTS)) {
    let best = 1e9;
    for (const k of seen.keys()) {
      const [a, b] = k.split(',').map(Number),
        d = Math.hypot(a - x, b - y);
      if (d < best) best = d;
    }
    console.log(`  ${best < 45 ? 'yes' : 'NO '} ${s} (${best.toFixed(0)} m)`);
  }
}
