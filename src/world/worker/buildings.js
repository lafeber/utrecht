import earcut from 'earcut';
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

function newell(r) {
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
    S.walls.push({ P, co, ix, n, u0, u1, y0, y1, eave, off: P[0][0] * n[0] + P[0][1] * n[1] + P[0][2] * n[2] });
    return;
  }
  const flat = n[1] > 0.97;
  emit({ P, co, ix, n, u0 }, u1 - u0, 0, flat ? [0.36, 0.35, 0.35] : S.roof, flat ? 11 : S.style == 3 ? 12 : 10, S, B);
}

/** Writes the triangles of one face. For walls v is the height above `base`, for roofs the distance up the slope. */
function emit({ P, co, ix, n, u0 }, W, H, col, st, S, B, base = null) {
  const cross = (a, b, c) =>
    (co[2 * b] - co[2 * a]) * (co[2 * c + 1] - co[2 * a + 1]) -
    (co[2 * b + 1] - co[2 * a + 1]) * (co[2 * c] - co[2 * a]);
  for (let i = 0; i < ix.length; i += 3) {
    let [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]];
    if (cross(a, b, c) < 0) [b, c] = [c, b];
    for (const k of [a, b, c]) {
      B.pos.push(...P[k]);
      B.nor.push(...n);
      B.col.push(...col);
      B.uv.push(co[2 * k] - u0, base == null ? co[2 * k + 1] : P[k][1] - base);
      B.par.push(W, H, S.seed, st);
    }
  }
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

/** Draws the walls of a building. `onStreet(x, z)` tells whether people can walk there; only such fronts get a door. */
export function finishWalls(S, B, onStreet) {
  for (const walls of joinWalls(S.walls)) {
    const u0 = Math.min(...walls.map(w => w.u0)),
      W = Math.max(...walls.map(w => w.u1)) - u0,
      y0 = Math.min(...walls.map(w => w.y0)),
      eave = Math.min(...walls.map(w => w.eave)),
      n = walls[0].n;
    // upper walls look out over the neighbours and stay blank, except those of church towers
    const base = y0 <= 2.2 ? 0 : S.style == 3 && eave - y0 > 5 ? y0 : null;
    const H = base == null || W < 1.7 || eave - base < 2.4 ? 0 : eave - base;
    let street = false;
    if (H && y0 < 0.6) {
      const big = walls.reduce((a, b) => (b.u1 - b.u0 > a.u1 - a.u0 ? b : a)),
        xs = big.P.map(p => p[0]),
        zs = big.P.map(p => p[2]);
      const x = (Math.min(...xs) + Math.max(...xs)) / 2,
        z = (Math.min(...zs) + Math.max(...zs)) / 2;
      street = [1, 2.5].some(d => onStreet(x + n[0] * d, z + n[2] * d));
    }
    for (const w of walls) {
      emit({ ...w, u0 }, W, H, S.wall, S.style + (street ? 0.25 : 0), S, B, base ?? 0);
      if (street) S.fronts.push([w.P, w.u0, w.u1, n]);
    }
  }
}
export function styleOf(year, h, area, seed) {
  const church = (year < 1700 && h > 24) || (year < 1930 && h > 38);
  const s = church ? 3 : h < 4 ? 4 : year < 1920 ? 0 : year < 1965 ? 1 : 2;
  const set = s == 0 ? BRICK.old : s == 2 ? BRICK.neu : BRICK.mid;
  return {
    style: s,
    wall: church ? [0.55, 0.47, 0.38] : set[Math.floor(seed * 997) % set.length],
    roof: church ? [0.27, 0.29, 0.31] : TILE[Math.floor(seed * 7919) % TILE.length],
    seed,
    fronts: [],
    walls: [],
  };
}
