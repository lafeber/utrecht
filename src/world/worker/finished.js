// Finished tiles, made by scripts/bake.mjs and served from /city. Outside the area they cover, tiles are built live.
import { fetchPacked, unpack, VERSION } from '../format.js';
import { spread } from '../layout.js';

let index;
/** Loads a finished tile, or resolves to null if there is none. */
export async function finished(root, tx, ty) {
  index ??= fetch(`${root}index.json`)
    .then(r => (r.ok && /json/.test(r.headers.get('content-type')) ? r.json() : null))
    .then(j => j?.v == VERSION && { made: j.made, tiles: new Set(j.tiles) })
    .catch(() => null);
  const known = await index;
  if (!known?.tiles.has(`${tx}_${ty}`)) return null;
  const buffer = await fetchPacked(`${root}${tx}_${ty}.bin?${known.made}`);
  const { count, names, arrays: a } = unpack(buffer),
    metres = (v, s) => Float32Array.from(v, x => x / s),
    sum = v => {
      for (let i = 1; i < v.length; i++) v[i] += v[i - 1];
      return v;
    };
  return {
    tx,
    ty,
    count,
    ground: { p: metres(a.gp, 256), n: a.gn, k: Float32Array.from(a.gk), i: a.gi },
    water: { p: metres(a.wp, 256), i: a.wi },
    walls: { p: metres(a.qp, 256), n: a.qn, u: metres(a.qu, 128), a: a.qa, i: a.qi },
    build: {
      p: metres(a.bp, 256),
      n: a.bn,
      c: a.bc,
      u: metres(a.bu, 128),
      a: a.ba,
      i: a.bi,
      ...spread(a.bf, a.fronts, a.bp.length / 3),
    },
    fronts: a.fronts,
    trim: a.tp && { p: metres(a.tp, 256), n: a.tn, c: a.tc, i: a.ti },
    signs: a.sp && { p: metres(a.sp, 256), n: a.sn, t: a.su, i: a.si },
    names,
    terrace: a.terrace,
    low: a.low,
    lowH: sum(a.lowH),
    up: a.up,
    upH: sum(a.upH),
    trees: a.trees,
    treeKinds: a.treeKinds,
    things: a.things,
    thingKinds: a.thingKinds,
    hedges: a.hedges,
    cars: a.cars,
    bulbs: a.bulbs,
    lamps: a.lamps,
    posts: a.posts,
    shrubs: a.shrubs,
    bikes: a.bikes,
    ladders: a.ladders,
  };
}

/** Gives a tile that was built live, on flat ground, the same shape as a finished one. */
export function adapt(r) {
  const up = n => {
      const a = new Float32Array(n);
      for (let i = 1; i < n; i += 3) a[i] = 1;
      return a;
    },
    flat = (a, f = s => s) => {
      const out = new Float32Array((a.length / 3) * 4);
      for (let i = 0, j = 0; i < a.length; i += 3, j += 4) out.set([a[i], a[i + 1], f(a[i + 2]), 0], j);
      return out;
    },
    n = r.qp.length / 3,
    u = new Float32Array(n * 2),
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    u.set([r.qp[i * 3] + r.qp[i * 3 + 2], r.qp[i * 3 + 1] + 2.8], i * 2);
    a.set([0, 2.8, 0], i * 3);
  }
  return {
    tx: r.tx,
    ty: r.ty,
    count: r.count,
    missing: r.missing,
    estimated: r.estimated,
    ground: { p: r.gp, n: up(r.gp.length), k: r.gk },
    water: { p: r.wp },
    walls: { p: r.qp, n: r.qn, u, a },
    build: { p: r.bp, n: r.bn, c: r.bc, u: r.bu, a: r.ba, ...spread(r.bf, r.fronts, r.bp.length / 3) },
    fronts: r.fronts,
    low: r.ras,
    trees: flat(r.trees, s => 7 + s * 7),
    lamps: flat(r.lamps),
    posts: flat(r.posts),
    shrubs: flat(r.shrubs),
    bikes: flat(r.bikes),
  };
}
