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
  const wall = Math.abs(n[1]) < 0.35;
  let col,
    st,
    H = 0;
  if (wall) {
    let eave = y1;
    for (const p of P) if (p[1] > y0 + (y1 - y0) * 0.35) eave = Math.min(eave, p[1]);
    H = y0 > 2.2 || u1 - u0 < 1.7 || eave < 2.4 ? 0 : eave;
    st = S.style;
    col = S.wall;
  } else if (n[1] > 0.97) {
    st = 11;
    col = [0.36, 0.35, 0.35];
  } else {
    st = S.style == 3 ? 12 : 10;
    col = S.roof;
  }
  for (let i = 0; i < ix.length; i += 3) {
    let [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]];
    if (
      (co[2 * b] - co[2 * a]) * (co[2 * c + 1] - co[2 * a + 1]) -
        (co[2 * b + 1] - co[2 * a + 1]) * (co[2 * c] - co[2 * a]) <
      0
    )
      [b, c] = [c, b];
    for (const k of [a, b, c]) {
      B.pos.push(...P[k]);
      B.nor.push(...n);
      B.col.push(...col);
      B.uv.push(co[2 * k] - u0, wall ? P[k][1] : co[2 * k + 1]);
      B.par.push(u1 - u0, H, S.seed, st);
    }
  }
  if (wall && y0 < 0.6 && H) S.fronts.push([P, u0, u1, n]);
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
  };
}
