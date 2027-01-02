// Where the windows and doors of a front are. The baker works it out, the shader of walls draws it from afar
// (LAYOUT in render/materials/facade.js counts the same way) and world/windows.js builds it for real near the player.

/** Colours of painted wood, by number: see PAINT in render/materials/facade.js. */
export const PAINTS = ['white', 'cream', 'green', 'anthracite', 'brown', 'grey', 'oxblood', 'blue'];
const part = (seed, k) => {
  const v = seed * k;
  return v - Math.floor(v);
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * W, H: size of a front in metres. style: 0 before 1920, 1 before 1965, 2 later. seen: what photos tell, all optional:
 * { count, off, bw, floors, gfh, hx, hy, cy, door, frame }.
 */
export function layout(W, H, { style, seed, year = 1900 }, seen = null) {
  const mo = style > 1,
    L = { W, H, style, seed };
  L.off = seen?.off ?? (W > 3.4 ? [0.22, 0.3, 0.15][style] : 0);
  const room = W - 2 * L.off;
  L.count = clamp(seen?.count ?? Math.floor(room / [1.55, 2.1, 2.7][style]), 1, 60);
  L.bw = seen?.bw ?? room / L.count;
  L.floors = clamp(seen?.floors ?? Math.floor(H / [3.25, 2.95, 2.95][style] + 0.25), 1, 31);
  // the ground floor of an old house is its tallest
  L.gfh = L.floors < 2 ? H : clamp(seen?.gfh ?? (H / L.floors) * [1.13, 1.04, 1][style], 2.3, H - 2 * (L.floors - 1));
  L.fh = L.floors < 2 ? H : (H - L.gfh) / (L.floors - 1);
  L.hx = clamp(seen?.hx ?? [0.53, 0.72, 0.95][style], 0.2, L.bw * (seen?.hx ? 0.47 : 0.38));
  L.hy = clamp(seen?.hy ?? L.fh * [0.31, 0.29, 0.27][style], 0.25, Math.min(1.6, L.fh * 0.42));
  // the middle of a window above its floor
  L.cy = clamp(seen?.cy ?? L.fh * 0.54, L.hy + 0.15, L.fh - L.hy - 0.18);
  L.door = clamp(seen?.door ?? Math.floor(part(seed, 17.3) * L.count), 0, L.count - 1);
  // how the glass is divided: small panes in the oldest houses
  const r = part(seed, 63.1);
  L.bars =
    style == 0
      ? year < 1810 && r < 0.45
        ? 2
        : r < 0.72
          ? 0
          : 1
      : style == 1
        ? r < 0.5
          ? 0
          : r < 0.8
            ? 1
            : 2
        : r < 0.5
          ? 0
          : r < 0.8
            ? 1
            : 2;
  // in photos four out of five frames are white
  const c = part(seed, 9.1);
  L.frame = seen?.frame ?? (c < (mo ? 0.62 : 0.84) ? 0 : c < (mo ? 0.66 : 0.9) ? 1 : c < 0.94 ? (mo ? 5 : 2) : 3);
  const d = part(seed, 3.7);
  L.paint = seen?.paint ?? (d < 0.42 ? 2 : d < 0.58 ? 7 : d < 0.72 ? 6 : d < 0.84 ? 3 : d < 0.93 ? 4 : 0);
  return L;
}

/** Everything in a front one can see into: { i, f, u, y, hx, hy, what }, in metres from its left foot. */
export function openings(L, street, use) {
  const out = [];
  for (let f = 0; f < L.floors; f++)
    for (let i = 0; i < L.count; i++) {
      const g = f == 0,
        fh = g ? L.gfh : L.fh,
        y0 = g ? 0 : L.gfh + (f - 1) * L.fh,
        u = L.off + (i + 0.5) * L.bw;
      let hx = L.hx,
        hy = L.hy,
        cy = L.cy,
        what = 'window';
      if (g) {
        hy = Math.min(L.hy * 1.06, fh * 0.34);
        cy = Math.max(hy + 0.3, Math.min(0.72 + hy, fh * 0.56));
        if (street && use > 0 && use < 3) {
          what = 'shop';
          hx = L.bw * 0.45;
          // up to just below the board with the name
          hy = (Math.min(fh * 0.82, 2.95) - 0.06) / 2;
          cy = hy + 0.06;
        }
        if (street && i == L.door) {
          what = 'door';
          hx = Math.min(0.52, L.bw * 0.42);
          hy = Math.min(1.22, fh * 0.42);
          cy = hy + 0.05;
        }
      }
      out.push({ i, f, u, y: y0 + cy, hx, hy, what, fh, cy });
    }
  return out;
}

/** Numbers per front in a tile, in this order. */
export const KEYS = ['x', 'z', 'base', 'nx', 'nz', 'W', 'H', 'seed', 'st', 'count', 'off', 'bw', 'floors', 'gfh', 'hx', 'hy', 'cy', 'look', 'door', 'r', 'g', 'b']; // prettier-ignore
export const look = (L, real) => L.bars + 4 * L.frame + 32 * L.paint + (real ? 256 : 0);

/** One front back from the numbers of a tile. */
export function front(a, k) {
  const o = {};
  KEYS.forEach((n, i) => (o[n] = a[k * KEYS.length + i]));
  o.fh = o.floors < 2 ? o.H : (o.H - o.gfh) / (o.floors - 1);
  o.style = o.st % 16;
  o.street = (Math.floor(o.st / 16) & 1) == 1;
  o.use = Math.floor(o.st / 32) & 3;
  o.plaster = o.st >= 128;
  o.real = o.look >= 256;
  return o;
}

/** What the shader wants to know at every corner of a wall: two times four numbers. ids: the front of each corner, from 1. */
export function spread(ids, fronts, corners) {
  const q = new Float32Array(corners * 4),
    r = new Float32Array(corners * 4);
  for (let i = 0; i < corners; i++) {
    if (!ids[i]) continue;
    const o = front(fronts, ids[i] - 1);
    q.set([o.count + 64 * o.floors + 2048 * (o.door + 1), o.off, o.bw, o.gfh], i * 4);
    r.set([o.hx, o.hy, o.cy, o.look], i * 4);
  }
  return { q, r };
}
