// Small helpers that collect triangles.
import earcut from 'earcut';

/** Cuts a ring to the box x0..x1, y0..y1. */
export function clipBox(ring, x0, y0, x1, y1) {
  for (const [a, lim, s] of [
    [0, x0, -1],
    [0, x1, 1],
    [1, y0, -1],
    [1, y1, 1],
  ]) {
    const out = [];
    let p = ring[ring.length - 1];
    for (const q of ring) {
      const ip = (p[a] - lim) * s <= 0,
        iq = (q[a] - lim) * s <= 0;
      if (ip != iq) {
        const t = (lim - p[a]) / (q[a] - p[a]),
          r = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
        r[a] = lim;
        out.push(r);
      }
      if (iq) out.push(q);
      p = q;
    }
    ring = out;
    if (ring.length < 3) return null;
  }
  return ring;
}

/** Triangles of a polygon, cut along a grid of `step` metres so the surface can follow the terrain. */
export function drape(rings, step, fn, H = 100) {
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  for (const p of rings[0]) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  x0 = Math.max(-H, Math.floor(x0 / step) * step);
  y0 = Math.max(-H, Math.floor(y0 / step) * step);
  x1 = Math.min(H, x1);
  y1 = Math.min(H, y1);
  for (let x = x0; x < x1; x += step) {
    const col = rings.map(r => clipBox(r, x, y0, x + step, y1)).filter((r, i) => r || !i);
    if (!col[0]) continue;
    for (let y = y0; y < y1; y += step) {
      const piece = col.map(r => clipBox(r, x, y, x + step, y + step)).filter((r, i) => r || !i);
      if (!piece[0]) continue;
      const co = [],
        ho = [];
      piece.forEach((r, i) => {
        if (i) ho.push(co.length / 2);
        for (const p of r) co.push(p[0], p[1]);
      });
      const ix = earcut(co, ho.length ? ho : null);
      for (let i = 0; i < ix.length; i += 3) {
        const t = [0, 1, 2].map(k => [co[ix[i + k] * 2], co[ix[i + k] * 2 + 1]]);
        const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
        if (Math.abs(area) < 1e-5) continue;
        fn(area < 0 ? [t[0], t[2], t[1]] : t);
      }
    }
  }
}

/** Walks along the edges of a polygon in pieces of at most `step` metres; (nx, ny) points outwards. */
export function edges(rings, step, fn, H = 100) {
  rings.forEach((r, k) => {
    let a2 = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a2 += r[j][0] * r[i][1] - r[i][0] * r[j][1];
    const s = a2 > 0 == !k ? 1 : -1;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[j],
        b = r[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.01) continue;
      const nx = ((b[1] - a[1]) / l) * s,
        ny = (-(b[0] - a[0]) / l) * s,
        m = Math.ceil(l / step);
      for (let q = 0; q < m; q++) {
        const p = [a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m],
          e = [a[0] + ((b[0] - a[0]) * (q + 1)) / m, a[1] + ((b[1] - a[1]) * (q + 1)) / m],
          mx = (p[0] + e[0]) / 2,
          my = (p[1] + e[1]) / 2;
        if (mx < -H || mx >= H || my < -H || my >= H) continue;
        fn(p, e, nx, ny, (l * q) / m, l / m);
      }
    }
  });
}
