import earcut from 'earcut';
import { KEYS, layout, look, openings } from '../layout.js';
const BRICK = {
  old: [
    [0.44, 0.22, 0.16],
    [0.52, 0.29, 0.2],
    [0.36, 0.2, 0.16],
    [0.82, 0.78, 0.69],
    [0.88, 0.86, 0.8],
    [0.47, 0.3, 0.22],
  ],
  mid: [
    [0.5, 0.25, 0.17],
    [0.58, 0.33, 0.22],
    [0.4, 0.21, 0.16],
    [0.62, 0.44, 0.3],
  ],
  neu: [
    [0.55, 0.5, 0.45],
    [0.7, 0.66, 0.6],
    [0.42, 0.3, 0.25],
    [0.35, 0.35, 0.37],
    [0.62, 0.4, 0.28],
  ],
};
const TILE = [
  [0.52, 0.22, 0.13],
  [0.44, 0.18, 0.12],
  [0.24, 0.23, 0.24],
  [0.3, 0.28, 0.28],
  [0.58, 0.29, 0.17],
];

export function newell(r) {
  let x = 0,
    y = 0,
    z = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j],
      b = r[i];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z);
  return l < 1e-6 ? null : [x / l, y / l, z / l];
}
export function surface(rings, S, B) {
  const n = newell(rings[0]);
  if (!n) return;
  // u runs horizontally along the face, v up it
  let u = Math.hypot(n[0], n[2]) < 0.02 ? [1, 0, 0] : [n[2], 0, -n[0]];
  const ul = Math.hypot(...u);
  u = u.map(k => k / ul);
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const co = [],
    ho = [],
    P = [];
  rings.forEach((r, i) => {
    if (i) ho.push(P.length);
    for (const p of r) {
      P.push(p);
      co.push(p[0] * u[0] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]);
    }
  });
  const ix = earcut(co, ho.length ? ho : null);
  if (!ix.length) return;
  let u0 = 1e9,
    u1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  for (let i = 0; i < P.length; i++) {
    u0 = Math.min(u0, co[2 * i]);
    u1 = Math.max(u1, co[2 * i]);
    y0 = Math.min(y0, P[i][1]);
    y1 = Math.max(y1, P[i][1]);
  }
  if (Math.abs(n[1]) < 0.35) {
    let eave = y1;
    for (const p of P) if (p[1] > y0 + (y1 - y0) * 0.35) eave = Math.min(eave, p[1]);
    // u runs along (n.z, 0, -n.x): the offset from the origin tells which plane the wall lies in
    S.walls.push({
      P,
      co,
      ix,
      n,
      u0,
      u1,
      y0,
      y1,
      eave,
      ring: rings[0].map((p, i) => [co[2 * i], p[1]]),
      off: P[0][0] * n[0] + P[0][1] * n[1] + P[0][2] * n[2],
    });
    return;
  }
  const flat = n[1] > 0.97;
  emit(
    { P, co, ix, n, u0 },
    u1 - u0,
    0,
    flat ? (S.flat ?? [0.36, 0.35, 0.35]) : S.roof,
    flat ? 11 : S.style == 3 ? 12 : 10,
    S,
    B,
  );
}

/** Writes the triangles of one face. For walls v is the height above `base`, for roofs the distance up the slope. */
function emit({ P, co, ix, n, u0 }, W, H, col, st, S, B, base = null, id = 0) {
  const cross = (a, b, c) =>
    (co[2 * b] - co[2 * a]) * (co[2 * c + 1] - co[2 * a + 1]) -
    (co[2 * b + 1] - co[2 * a + 1]) * (co[2 * c] - co[2 * a]);
  for (let i = 0; i < ix.length; i += 3) {
    let [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]];
    if (cross(a, b, c) < 0) [b, c] = [c, b];
    for (const k of [a, b, c]) {
      // which front it belongs to, from 1
      if (id) (B.ids ??= [])[B.pos.length / 3] = id;
      B.pos.push(...P[k]);
      B.nor.push(...n);
      B.col.push(...col);
      B.uv.push(co[2 * k] - u0, base == null ? co[2 * k + 1] : P[k][1] - base);
      B.par.push(W, H, S.seed, st);
    }
  }
}

/** A loose upright shape in the brick of a building, such as a gable. */
export function brick(ring, S, B) {
  const n = newell(ring);
  if (!n || Math.abs(n[1]) > 0.35) return;
  const l = Math.hypot(n[0], n[2]),
    co = ring.flatMap(p => [(p[0] * n[2] - p[2] * n[0]) / l, p[1]]),
    ix = earcut(co);
  if (ix.length) emit({ P: ring, co, ix, n, u0: 0 }, 1, 0, S.wall, S.style, S, B, 0);
}

/** 3DBAG often cuts one facade into strips. Groups those that lie in one plane, touch and are about as high. */
export function joinWalls(walls) {
  const group = walls.map((_, i) => i);
  const root = i => (group[i] == i ? i : (group[i] = root(group[i])));
  for (let i = 0; i < walls.length; i++)
    for (let j = 0; j < i; j++) {
      const a = walls[i],
        b = walls[j];
      if (
        a.n[0] * b.n[0] + a.n[2] * b.n[2] > 0.999 &&
        Math.abs(a.off - b.off) < 0.08 &&
        a.u0 < b.u1 + 0.05 &&
        b.u0 < a.u1 + 0.05 &&
        Math.abs(a.y0 - b.y0) < 0.6 &&
        Math.min(a.eave, b.eave) > Math.max(a.eave, b.eave) * 0.75
      )
        group[root(i)] = root(j);
    }
  const out = new Map();
  walls.forEach((w, i) => {
    const k = root(i);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(w);
  });
  return [...out.values()];
}

/**
 * Draws the walls of a building. `ground(x, z)` gives the height of the ground there and whether people walk on it:
 * only fronts on the street get a door. `gate(x, z)` gives the height of a passage through the building, or null.
 */
export function finishWalls(S, B, ground, gate = () => null) {
  for (const walls of joinWalls(S.walls)) {
    const u0 = Math.min(...walls.map(w => w.u0)),
      W = Math.max(...walls.map(w => w.u1)) - u0,
      eave = Math.min(...walls.map(w => w.eave)),
      n = walls[0].n,
      big = walls.reduce((a, b) => (b.u1 - b.u0 > a.u1 - a.u0 ? b : a)),
      at = u => {
        // the point at `u` along the wall
        const d = u - (big.P[0][0] * n[2] - big.P[0][2] * n[0]) / (Math.hypot(n[0], n[2]) || 1);
        return [big.P[0][0] + d * n[2], big.P[0][2] - d * n[0]];
      };
    const [x, z] = at(u0 + W / 2);
    let out = { h: null, walk: false };
    for (const d of [1, 2.5, 4.5]) {
      const o = ground(x + n[0] * d, z + n[2] * d);
      if (o.h != null && (out.h == null || (o.walk && !out.walk))) out = o;
    }
    const foot = out.h ?? 0;
    // the model starts some walls, or parts of them, a metre or two above the street. If the house goes on below, so does
    // its wall
    if (out.h != null)
      for (const w of walls)
        lower(w, foot - 0.35, foot + 2.2, (x, z) => ground(x - n[0] * 0.7, z - n[2] * 0.7).h == null);
    const y0 = Math.min(...walls.map(w => w.y0));
    // upper walls look out over the neighbours and stay blank, except those above a street and those of church towers
    const base = y0 <= foot + 2.2 || out.walk ? foot : (S.style == 3 || S.piers) && eave - y0 > 5 ? y0 : null;
    const H = S.blank || base == null || W < 1.1 || eave - base < 2.4 ? 0 : eave - base,
      street = H > 0 && y0 < foot + 0.6 && out.walk,
      // what is behind it: 0 a house, 1 a shop, 2 a cafe, 3 an office. Where nobody told, some old houses are a shop
      use = street ? (S.use ?? ((S.seed * 31.7) % 1 > 0.6 && S.style < 2 ? 1 : 0)) : 0;
    const st = S.style + (street ? 16 : 0) + use * 32 + (S.plaster ? 128 : 0),
      L = H > 0 && S.style < 3 ? layout(W, H, S, S.panes?.(at(u0 + W / 2), n, W, H, street) || null) : null;
    S.groups?.push({
      W,
      H,
      base,
      n,
      at: u => at(u),
      u0,
      eave,
      y1: Math.max(...walls.map(w => w.y1)),
      walls,
      street,
      L,
    });
    const group = S.groups?.at(-1),
      opens = walls.map(w => (y0 < foot + 0.6 ? passages(w, at, n, gate) : []));
    let id = 0;
    if (L) {
      // real windows only where the wall is there all around them
      const rings = walls.map(w => w.ring.map(([u, y]) => [u - u0, y - base])),
        whole = ([u, y]) => rings.some(r => within(u, y, r)),
        real =
          !opens.some(o => o.length) &&
          openings(L, street, use).every(({ u, y, hx, hy }) =>
            [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ].every(([a, b]) => whole([u + a * hx, Math.max(0.02, y + b * hy)])),
          ),
        [x0, z0] = at(u0),
        all = { x: x0, z: z0, base, nx: n[0], nz: n[2], seed: S.seed, st, look: look(L, real), ...L, r: S.wall[0], g: S.wall[1], b: S.wall[2] }; // prettier-ignore
      B.fronts ??= [];
      for (const k of KEYS) B.fronts.push(all[k]);
      id = B.fronts.length / KEYS.length;
    }
    for (const [k, w] of walls.entries()) {
      const par = [W, H, S.wall, st, S, B, base ?? 0, id];
      const open = opens[k];
      if (open.length && group) group.open = true;
      if (!open.length) emit({ ...w, u0 }, ...par);
      else for (const piece of cut(w, open)) emit({ ...piece, u0 }, ...par);
      if (street) S.fronts.push([w.P, w.u0, w.u1, n]);
    }
  }
}

/** Draws corners of a wall that are below `lim` down to height y, where `house(x, z)` is true. */
function lower(w, y, lim, house) {
  lim = Math.min(lim, w.eave - 0.5);
  if (w.P.length != w.ring.length || !w.P.some(p => p[1] > y + 0.05 && p[1] < lim)) return;
  const low = w.P.map(p => p[1] > y + 0.05 && p[1] < lim && house(p[0], p[2]));
  w.P = w.P.map((p, i) => (low[i] ? [p[0], y, p[2]] : p));
  w.ring = w.ring.map((p, i) => (low[i] ? [p[0], y] : p));
  w.co = w.co.map((v, i) => (i % 2 && low[i >> 1] ? y : v));
  w.ix = earcut(w.co);
  w.y0 = Math.min(...w.P.map(p => p[1]));
}

function within(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > y != r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}

/** Where a passage comes out through a wall: [from, to, height] along u. */
function passages(w, at, n, gate) {
  const out = [];
  let run = null;
  for (let u = w.u0; u <= w.u1 + 0.25; u += 0.25) {
    const [x, z] = at(Math.min(u, w.u1)),
      h = u > w.u1 ? null : gate(x - n[0] * 0.8, z - n[2] * 0.8);
    if (h != null) run = run ? [run[0], u, Math.max(run[2], h)] : [u, u, h];
    else if (run) {
      if (run[1] - run[0] > 1.2) out.push(run);
      run = null;
    }
  }
  return out;
}

/** Leaves the passages out of a wall. */
function cut(w, open) {
  const pieces = [];
  let ring = w.ring;
  const add = r => {
    if (!r || r.length < 3) return;
    const co = r.flat(),
      l = Math.hypot(w.n[0], w.n[2]),
      [ux, uz] = [w.n[2] / l, -w.n[0] / l],
      p0 = w.P[0],
      d0 = p0[0] * ux + p0[2] * uz;
    const P = r.map(([u, y]) => [p0[0] + (u - d0) * ux, y, p0[2] + (u - d0) * uz]);
    pieces.push({ ...w, P, co, ix: earcut(co) });
  };
  for (const [a, b, h] of open) {
    add(side(ring, 0, a, -1));
    const rest = side(ring, 0, a, 1);
    if (!rest) return pieces;
    const mid = side(rest, 0, b, -1);
    if (mid) add(side(mid, 1, h, 1));
    ring = side(rest, 0, b, 1);
    if (!ring) return pieces;
  }
  add(ring);
  return pieces;
}

/** The part of a ring where coordinate `k` is below (s = -1) or above (s = 1) `lim`. */
function side(ring, k, lim, s) {
  const out = [];
  let p = ring[ring.length - 1];
  for (const q of ring) {
    const ip = (p[k] - lim) * s >= 0,
      iq = (q[k] - lim) * s >= 0;
    if (ip != iq) {
      const t = (lim - p[k]) / (q[k] - p[k]);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
    if (iq) out.push(q);
    p = q;
  }
  return out.length > 2 ? out : null;
}

export function styleOf(year, h, area, seed) {
  // only what is old and tall: later towers, such as that of the Inktpot, are of brick
  const church = year < 1700 && h > 24;
  const s = church ? 3 : h < 4 ? 4 : year < 1920 ? 0 : year < 1965 ? 1 : 2;
  const set = s == 0 ? BRICK.old : s == 2 ? BRICK.neu : BRICK.mid;
  return {
    style: s,
    // most medieval churches here are of brown brick, whatever is not is in LOOKS
    wall: church ? [0.44, 0.31, 0.21] : set[Math.floor(seed * 997) % set.length],
    roof: church ? [0.27, 0.29, 0.31] : TILE[Math.floor(seed * 7919) % TILE.length],
    seed,
    year,
    fronts: [],
    walls: [],
  };
}
