import earcut from 'earcut';
import { T, RES } from '../../config.js';
export const polys = g => (g.type == 'Polygon' ? [g.coordinates] : g.type == 'MultiPolygon' ? g.coordinates : []);
function clip(ring) {
  // Sutherland-Hodgman against the tile, ring in tile coordinates
  const H = T / 2;
  for (const [a, s] of [
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
  ]) {
    const out = [];
    let p = ring[ring.length - 1];
    for (const q of ring) {
      const ip = p[a] * s <= H,
        iq = q[a] * s <= H;
      if (ip != iq) {
        const t = (H * s - p[a]) / (q[a] - p[a]),
          o = 1 - a,
          r = [];
        r[a] = H * s;
        r[o] = p[o] + t * (q[o] - p[o]);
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
export function toTile(poly, cx, cy) {
  const rs = [];
  for (let i = 0; i < poly.length; i++) {
    let r = poly[i].slice(0, -1).map(p => [p[0] - cx, p[1] - cy]);
    if (r.length < 3 || !(r = clip(r))) {
      if (!i) return null;
      continue;
    }
    rs.push(r);
  }
  return rs;
}
export function fill(ras, rings, code) {
  // even-odd scanline
  const k = RES / T,
    H = T / 2;
  let lo = 1e9,
    hi = -1e9;
  for (const p of rings[0]) {
    lo = Math.min(lo, p[1]);
    hi = Math.max(hi, p[1]);
  }
  const y0 = Math.max(0, Math.floor((lo + H) * k)),
    y1 = Math.min(RES - 1, Math.ceil((hi + H) * k));
  for (let y = y0; y <= y1; y++) {
    const Y = (y + 0.5) / k - H,
      xs = [];
    for (const r of rings)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const a = r[j],
          b = r[i];
        if (a[1] > Y != b[1] > Y) xs.push(a[0] + ((Y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = Math.max(0, Math.ceil((xs[i] + H) * k - 0.5)),
        b = Math.min(RES - 1, Math.floor((xs[i + 1] + H) * k - 0.5));
      for (let x = a; x <= b; x++) ras[y * RES + x] = code;
    }
  }
}
export const inPoly = (x, y, rs) => {
  let c = false;
  for (const r of rs)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > y != r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
        c = !c;
  return c;
};
export function flat(rings, y, out, kind) {
  const co = [],
    ho = [];
  rings.forEach((r, i) => {
    if (i) ho.push(co.length / 2);
    for (const p of r) co.push(p[0], p[1]);
  });
  const ix = earcut(co, ho.length ? ho : null);
  for (let i = 0; i < ix.length; i += 3) {
    let [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]];
    const cr =
      (co[2 * b] - co[2 * a]) * (co[2 * c + 1] - co[2 * a + 1]) -
      (co[2 * b + 1] - co[2 * a + 1]) * (co[2 * c] - co[2 * a]);
    if (cr < 0) [b, c] = [c, b];
    for (const v of [a, b, c]) {
      out.pos.push(co[2 * v], y, -co[2 * v + 1]);
      if (kind != null) out.kind.push(kind);
    }
  }
}
