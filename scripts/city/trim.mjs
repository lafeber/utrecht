// Everything that sticks out of a building: cornices, gables, pipes, awnings, chimneys, dormers. Not in any register: made up,
// after the age, size and use of each building. Two meshes come out: coloured trim, and boards with names.
import { hash, strHash } from '../../src/world/worker/random.js';
import { openings } from '../../src/world/layout.js';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(v => v / l);
  };
const WHITE = [0.78, 0.76, 0.7],
  STONE = [0.42, 0.4, 0.36],
  ZINC = [0.3, 0.32, 0.33],
  GLASS = [0.035, 0.045, 0.055],
  WOOD = [0.16, 0.09, 0.05],
  AWNINGS = [
    [0.32, 0.05, 0.05],
    [0.05, 0.16, 0.1],
    [0.5, 0.38, 0.16],
    [0.06, 0.1, 0.2],
    [0.55, 0.52, 0.45],
  ];
// Mouldings seen from the side: how far out and how high, in metres.
const CORNICE = [
    [0.03, -0.52],
    [0.07, -0.52],
    [0.05, -0.44],
    [0.04, -0.2],
    [0.1, -0.16],
    [0.27, -0.1],
    [0.33, 0],
    [0.33, 0.03],
    [0, 0.06],
  ],
  GUTTER = [
    [0.02, -0.2],
    [0.05, -0.2],
    [0.06, -0.14],
    [0.15, -0.12],
    [0.18, -0.02],
    [0.18, 0.03],
    [0.01, 0.03],
  ],
  BAND = [
    [0.01, -0.07],
    [0.05, -0.04],
    [0.08, 0.02],
    [0.08, 0.05],
    [0.01, 0.08],
  ];
/** Shape of a cell with a name in src/render/signs.js, and how much of it is left free around the letters. */
export const CELL = 6;

export class Trim {
  constructor() {
    this.t = { pos: [], nor: [], col: [] };
    this.s = { pos: [], nor: [], uv: [] };
    /** The names on the boards: [name, what it is]. */
    this.names = [];
  }
  /** A flat shape with corners in order, seen from the side its corners go round counterclockwise. */
  face(ps, c) {
    const n = unit(cross(add(ps[1], ps[0], -1), add(ps[2], ps[0], -1)));
    for (let i = 1; i + 1 < ps.length; i++)
      for (const p of [ps[0], ps[i], ps[i + 1]]) {
        this.t.pos.push(...p);
        this.t.nor.push(...n);
        this.t.col.push(...c);
      }
  }
  /** A box from corner o along three vectors. */
  box(o, a, b, d, c) {
    if (dot(cross(a, b), d) < 0) [a, b] = [b, a];
    const p = (i, j, k) => add(add(add(o, a, i), b, j), d, k);
    this.face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], c);
    this.face([p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)], c);
    this.face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], c);
    this.face([p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], c);
    this.face([p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], c);
    this.face([p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], c);
  }
  /** A bar from a to b with a square section, turned upright. */
  bar(a, b, w, h, c) {
    const d = add(b, a, -1),
      side = unit(cross(d, [0, 1, 0])),
      up = unit(cross(side, d));
    this.box(
      add(add(a, side, -w / 2), up, -h / 2),
      d,
      side.map(v => v * w),
      up.map(v => v * h),
      c,
    );
  }
  /** The number of a name on the sheet of this tile. */
  name(text, what) {
    const i = this.names.findIndex(n => n[0] == text && n[1] == what);
    return i < 0 ? this.names.push([text, what]) - 1 : i;
  }
  /** A part of a board: x0 to x1 of cell number `cell`. v counts rows, and is divided by their number in the end. */
  board(ps, cell, x0 = 0.01, x1 = 0.99) {
    const n = unit(cross(add(ps[1], ps[0], -1), add(ps[2], ps[0], -1))),
      x = x => ((cell % 4) + x) / 4,
      y = Math.floor(cell / 4),
      uv = [
        [x(x0), y + 0.97],
        [x(x1), y + 0.97],
        [x(x1), y + 0.03],
        [x(x0), y + 0.03],
      ];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.s.pos.push(...ps[i]);
      this.s.nor.push(...n);
      this.s.uv.push(...uv[i]);
    }
  }
}

/**
 * Trim of one facade. g: a wall as finishWalls describes it; S: the style of the building. shops: what is behind it, with its part of the front. Returns spots for
 * a terrace. */
export function dress(T, S, g, emitBrick, shops = []) {
  const { W, H, base, n, at, eave, y1, street } = g,
    s = S.seed,
    r = k => hash(s * 91.7 + k * 13.1),
    old = S.style == 0,
    flat = y1 - eave < 0.5,
    P = (u, y, d) => {
      const [x, z] = at(g.u0 + u);
      return [x + n[0] * d, y, z + n[2] * d];
    },
    box = (u0, u1, v0, v1, d0, d1, c) => {
      const o = P(u0, v0, d0);
      T.box(o, add(P(u1, v0, d0), o, -1), [0, v1 - v0, 0], add(P(u0, v0, d1), o, -1), c);
    },
    // a moulding: a profile [out, up] from low to high, drawn out along the front
    mould = (u0, u1, y, line, c) => {
      for (let i = 0; i + 1 < line.length; i++) {
        const [[a, p], [b, q]] = [line[i], line[i + 1]];
        T.face([P(u0, y + p, a), P(u1, y + p, a), P(u1, y + q, b), P(u0, y + q, b)], c);
      }
      // the ends mostly stand against the neighbours: three corners will do
      const far = line.reduce((m, q) => (q[0] >= m[0] ? q : m)),
        end = [[0, line[0][1]], far, [0, line.at(-1)[1]]]; // prettier-ignore
      T.face(end.map(([d, v]) => P(u0, y + v, d)), c); // prettier-ignore
      T.face(end.map(([d, v]) => P(u1, y + v, d)).reverse(), c); // prettier-ignore
    },
    out = { terrace: [] };
  if (H <= 0 || W < 2.6 || S.style > 2 || !g.L) return out;
  const top = base + H,
    L = g.L,
    { bw, off, count } = L,
    use = S.use ?? 0,
    holes = openings(L, street, use);
  // where wall and roof meet: a cornice on houses with a straight front, else a gutter
  if (flat) {
    const grand = old && r(1) < 0.72;
    if (grand) {
      mould(-0.05, W + 0.05, top, CORNICE, WHITE);
      if (street && r(2) < 0.5)
        for (let u = 0.35; u < W - 0.2; u += bw / 2) box(u - 0.06, u + 0.06, top - 0.33, top - 0.12, 0.04, 0.25, WHITE);
    } else if (S.style < 2) mould(-0.02, W + 0.02, top, GUTTER, old ? WHITE : ZINC);
    else box(0, W, top - 0.06, top + 0.05, -0.02, 0.05, ZINC);
  }
  if (S.piers && H > 8) {
    // brick piers from the ground to above the cornice, between all windows
    const d = S.piers,
      hw = Math.min(0.42, bw * 0.17);
    for (let i = 0; i <= count; i++) {
      const u = Math.max(hw, Math.min(W - hw, off + i * bw)),
        big = i % 4 == 0 ? 1.5 : 1,
        [a, b, e, y] = [u - hw * big, u + hw * big, d * big, top + 0.5 * big];
      emitBrick([P(a, base - 0.3, e), P(b, base - 0.3, e), P(b, y, e), P(a, y, e)]);
      emitBrick([P(b, base - 0.3, e), P(b, base - 0.3, 0), P(b, y, 0), P(b, y, e)]);
      emitBrick([P(a, base - 0.3, 0), P(a, base - 0.3, e), P(a, y, e), P(a, y, 0)]);
      box(
        a - 0.05,
        b + 0.05,
        y,
        y + 0.14,
        -0.1,
        e + 0.06,
        S.wall.map(v => v * 0.75),
      );
    }
  }
  if (!street) return out;
  if (S.style < 2) {
    const u = r(3) < 0.5 ? 0.09 : W - 0.17;
    box(u, u + 0.08, base + 0.05, top - 0.12, 0.03, 0.11, ZINC);
    if (r(4) < 0.7) {
      // a dark plinth between the doors and shop fronts
      const h = base + 0.34 + r(5) * 0.2;
      let from = 0;
      for (const o of [...holes.filter(o => !o.f && o.what != 'window'), { u: W, hx: 0 }]) {
        const to = o.u - o.hx - (o.hx ? 0.03 : 0);
        if (to > from + 0.03) box(from, to, base - 0.1, h, 0.0, 0.035, [0.2, 0.19, 0.18]);
        from = o.u + o.hx + 0.03;
      }
    }
  }
  // a string course between the ground floor and the rest
  if (old && !(use > 0 && use < 3) && L.floors > 1 && r(25) < 0.4)
    mould(0, W, base + L.gfh - 0.04, BAND, S.plaster ? S.wall.map(v => Math.min(0.85, v * 1.06)) : STONE);
  const doorU = off + (L.door + 0.5) * bw;
  if (!use || use == 3) {
    // a stone step, and over the door of a town house a small hood
    if (S.style < 2) box(doorU - 0.62, doorU + 0.62, base - 0.2, base + 0.1, 0, 0.32, STONE);
    if (S.style == 1 && r(6) < 0.6) box(doorU - 0.75, doorU + 0.75, base + 2.62, base + 2.7, 0, 0.75, WHITE);
  }
  // shutters on some old houses
  if (old && r(7) < 0.16 && bw > 1.5 && !use) {
    const c = AWNINGS[r(8) < 0.6 ? 1 : 0];
    for (const o of holes)
      if (o.what == 'window' && o.f == 0)
        for (const q of [-1, 1]) {
          const u = o.u + q * (o.hx + 0.02),
            w = q * Math.min(o.hx * 0.95, bw / 2 - o.hx - 0.04);
          if (Math.abs(w) > 0.18)
            box(Math.min(u, u + w), Math.max(u, u + w), base + o.y - o.hy, base + o.y + o.hy, 0.01, 0.06, c);
        }
  }
  // balconies on flats
  if (S.style == 2 && H > 9 && r(9) < 0.45)
    for (let f = 1; f < L.floors; f++)
      for (let i = r(10) < 0.5 ? 0 : 1; i < count; i += 2) {
        const u = off + (i + 0.5) * bw,
          y = base + L.gfh + (f - 1) * L.fh + 0.02;
        box(u - 1.15, u + 1.15, y - 0.14, y, 0, 1.15, [0.5, 0.49, 0.46]);
        box(u - 1.15, u + 1.15, y + 0.08, y + 1.0, 1.1, 1.14, [0.2, 0.23, 0.25]);
        for (const q of [-1.15, 1.11]) box(u + q, u + q + 0.04, y + 0.08, y + 1.0, 0, 1.12, [0.2, 0.23, 0.25]);
      }
  const y = base + Math.min(L.gfh * 0.86, 3.05);
  for (const shop of shops) front(T, shop, { P, box, y, out });
  // the register says shop or cafe, but nobody knows its name: a plain board
  if (use && use < 3 && g.main && !shops.length)
    box(
      0.12,
      W - 0.12,
      y - 0.04,
      y + 0.46,
      0,
      0.07,
      AWNINGS[Math.floor(r(12) * 5)].map(v => v * 0.45),
    );
  if (!flat && old && y1 - eave > 1.2 && W < 11) gable(T, S, g, P, box, emitBrick, r);
  return out;
}

/** One shop on a front: its board, for some an awning, and sometimes a sign that hangs out over the street. */
function front(T, { name, what, kind, from, to }, { P, box, y, out }) {
  const r = k => hash(strHash(name) * 91.7 + k * 13.1),
    a = from + 0.12,
    b = to - 0.12,
    w = b - a,
    cell = T.name(name, what),
    h = Math.min(0.46, w / 4.2),
    half = Math.min(w, h * CELL) / 2,
    m = (a + b) / 2,
    d = 0.085,
    strip = (u0, u1, x0, x1) => T.board([P(u0, y, d), P(u1, y, d), P(u1, y + h, d), P(u0, y + h, d)], cell, x0, x1);
  box(a - 0.03, b + 0.03, y - 0.05, y + h + 0.05, 0, 0.075, [0.035, 0.033, 0.03]);
  strip(m - half, m + half);
  if (half < w / 2 - 0.05) {
    // the rest of the board has the colour of the edge of its cell
    strip(a, m - half, 0.012, 0.02);
    strip(m + half, b, 0.98, 0.988);
  }
  if (r(13) < (kind == 2 ? 0.6 : 0.3)) {
    const c = AWNINGS[Math.floor(r(14) * 5)],
      e = 1.25,
      n = Math.max(3, Math.round(w / 0.42));
    for (let i = 0; i < n; i++) {
      const p = a + (w * i) / n,
        q = a + (w * (i + 1)) / n,
        k = i % 2 && r(15) < 0.4 ? WHITE : c;
      T.face([P(p, y - 0.62, e), P(q, y - 0.62, e), P(q, y - 0.08, 0.05), P(p, y - 0.08, 0.05)], k);
      T.face([P(p, y - 0.08, 0.05), P(q, y - 0.08, 0.05), P(q, y - 0.62, e), P(p, y - 0.62, e)], k);
      T.face([P(p, y - 0.8, e), P(q, y - 0.8, e), P(q, y - 0.62, e), P(p, y - 0.62, e)], k);
      T.face([P(q, y - 0.8, e), P(p, y - 0.8, e), P(p, y - 0.62, e), P(q, y - 0.62, e)], k);
    }
  }
  if (r(16) < 0.45) {
    const u = r(17) < 0.5 ? from + 0.3 : to - 0.3,
      v = y + 0.75,
      q = s => [P(u + s, v, 0.12), P(u + s, v, 1.02), P(u + s, v + 0.24, 1.02), P(u + s, v + 0.24, 0.12)];
    T.bar(P(u, v + 0.3, 0), P(u, v + 0.3, 1.05), 0.03, 0.03, [0.03, 0.03, 0.03]);
    box(u - 0.02, u + 0.02, v - 0.03, v + 0.27, 0.1, 1.04, [0.05, 0.04, 0.035]);
    T.board(q(-0.03), cell);
    const [e, f, g, i] = q(0.03);
    T.board([f, e, i, g], cell);
  }
  if (/restaurant|cafe|bar|pub|ice_cream/.test(what) && r(18) < 0.75)
    for (let k = 0; k < Math.min(4, Math.floor(w / 2.3)); k++) out.terrace.push(P(a + 1.1 + k * 2.3, 0, 2.3));
}

/** The top of an old front: stepped, bell or neck shaped, or a plain point with a coping. */
function gable(T, S, g, P, box, emitBrick, r) {
  const { W, eave, y1 } = g,
    ring = g.walls.flatMap(w => w.ring).map(([u, y]) => [u - g.u0, y]),
    apex = ring.reduce((a, b) => (b[1] > a[1] ? b : a)),
    mid = apex[0],
    half = Math.max(mid, W - mid),
    rise = y1 - eave;
  if (Math.abs(mid - W / 2) > W * 0.12) return;
  const year = S.year ?? 1850,
    kind = year < 1690 ? (r(20) < 0.75 ? 'step' : 'plain') : year < 1790 ? (r(20) < 0.5 ? 'neck' : 'bell') : 'plain',
    line = []; // the right half, from the eave to the middle: [distance from the middle, height]
  if (kind == 'step') {
    const m = Math.max(3, Math.min(7, Math.round(rise / 0.75)));
    for (let i = 0; i < m; i++) {
      const w = half * (1 - i / m) + 0.02,
        y = eave + (rise * (i + 1)) / m + 0.22;
      line.push([w, i ? line.at(-1)[1] : eave - 0.3], [w, y]);
    }
    line.push([0.42, line.at(-1)[1]], [0.42, y1 + 0.75], [0, y1 + 0.75]);
  } else if (kind == 'neck') {
    const w = Math.max(1.1, half * 0.42);
    line.push([half, eave - 0.3], [half, eave + 0.25]);
    for (let i = 1; i <= 6; i++) {
      const a = (i / 6) * 1.57;
      line.push([half - (half - w) * Math.sin(a), eave + 0.25 + (1 - Math.cos(a)) * rise * 0.55]);
    }
    line.push([w, y1 + 0.35], [0, y1 + 0.35]);
  } else if (kind == 'bell') {
    line.push([half, eave - 0.3], [half, eave + 0.2]);
    for (let i = 1; i <= 10; i++) {
      const a = i / 10,
        s = 0.5 - 0.5 * Math.cos(a * Math.PI);
      line.push([half - (half - 0.95) * a ** 0.75, eave + 0.2 + (rise + 0.2) * (s * 0.75 + a * 0.25)]);
    }
    line.push([0, y1 + 0.45]);
  } else line.push([half, eave - 0.3], [half, eave + 0.12], [0.25, y1 + 0.18], [0, y1 + 0.18]);
  const shape = [
      ...line.map(([w, y]) => [Math.min(W + 0.04, mid + w), y]),
      ...line
        .slice(0, -1)
        .reverse()
        .map(([w, y]) => [Math.max(-0.04, mid - w), y]),
    ],
    D = 0.09,
    B = -0.24;
  emitBrick(
    shape.map(([u, y]) => P(u, y, D)),
    g,
  );
  emitBrick(
    [...shape].reverse().map(([u, y]) => P(u, y, B)),
    g,
  );
  const c = r(21) < 0.7 ? WHITE.map(v => v * 0.8) : STONE;
  for (let i = 0; i + 1 < shape.length; i++) {
    const [a, y] = shape[i],
      [b, z] = shape[i + 1];
    if (Math.hypot(a - b, y - z) < 0.03) continue;
    // stone on what looks up, brick on what stands upright
    if (Math.abs(a - b) > 0.02) {
      const p = (u, h, d) => P(u, h, d),
        t = 0.09;
      T.face([p(a, y + t, D + 0.05), p(b, z + t, D + 0.05), p(b, z + t, B - 0.03), p(a, y + t, B - 0.03)].reverse(), c);
      T.face([p(a, y + t, D + 0.05), p(b, z + t, D + 0.05), p(b, z + t, B - 0.03), p(a, y + t, B - 0.03)], c);
      T.face(
        [p(b, z - 0.02, D + 0.05), p(a, y - 0.02, D + 0.05), p(a, y + t, D + 0.05), p(b, z + t, D + 0.05)].reverse(),
        c,
      );
      T.face([p(b, z - 0.02, D + 0.05), p(a, y - 0.02, D + 0.05), p(a, y + t, D + 0.05), p(b, z + t, D + 0.05)], c);
    } else {
      emitBrick([P(a, y, D), P(b, z, D), P(b, z, B), P(a, y, B)], g);
      emitBrick([P(a, y, B), P(b, z, B), P(b, z, D), P(a, y, D)], g);
    }
  }
  // attic window or hatch, with a hoisting beam above it
  const y = eave + rise * 0.18,
    h = Math.min(1.5, rise * 0.4),
    w = Math.min(0.42, half * 0.3);
  if (h > 0.7) {
    const hatch = year < 1800 && r(22) < 0.5;
    box(mid - w - 0.09, mid + w + 0.09, y - 0.09, y + h + 0.09, D, D + 0.05, WHITE);
    box(mid - w, mid + w, y, y + h, D + 0.05, D + 0.06, hatch ? AWNINGS[r(23) < 0.6 ? 1 : 0] : GLASS);
    if (!hatch) box(mid - 0.02, mid + 0.02, y, y + h, D + 0.06, D + 0.08, WHITE);
    if (year < 1850 && r(24) < 0.7) {
      const v = y + h + 0.35;
      T.bar(P(mid, v, 0), P(mid, v, 0.95), 0.13, 0.16, WOOD);
      T.bar(P(mid, v - 0.08, 0.85), P(mid + 0.001, v - 0.3, 0.85), 0.03, 0.03, [0.03, 0.03, 0.03]);
    }
  }
}

/**
 * What stands on the roofs of one building. faces: { ring: points [x, y, z], n: normal } of all roofs, after cutting.
 */
export function roofs(T, S, faces, area) {
  const s = S.seed,
    r = k => hash(s * 57.3 + k * 7.9),
    slopes = faces.filter(f => f.n[1] < 0.97 && f.n[1] > 0.3),
    flats = faces.filter(f => f.n[1] >= 0.97),
    dark = S.roof.map(v => v * 0.8),
    key = p => p.map(v => Math.round(v * 10)).join(),
    edges = new Map();
  if (S.style > 2) return;
  for (const f of slopes)
    f.ring.forEach((a, i) => {
      const b = f.ring[(i + 1) % f.ring.length],
        k = [key(a), key(b)].sort().join(' ');
      if (!edges.has(k)) edges.set(k, []);
      edges.get(k).push({ f, a, b });
    });
  const ridges = [];
  for (const list of edges.values()) {
    const { f, a, b } = list[0],
      l = Math.hypot(...add(b, a, -1));
    if (l < 0.5) continue;
    const level = Math.abs(a[1] - b[1]) < 0.12 * l;
    if (list.length == 2) {
      // two slopes that fall away from each other: tiles along the ridge
      const g = list[1].f,
        m = add(a, b).map(v => v / 2),
        c = f.ring.reduce((q, p) => add(q, p, 1 / f.ring.length), [0, 0, 0]);
      if (dot(add(c, m, -1), g.n) < -0.02) {
        T.bar(add(a, [0, 0.05, 0]), add(b, [0, 0.05, 0]), 0.24, 0.14, dark);
        if (level) ridges.push([a, b, l]);
      }
    } else if (level && l > 1.4 && Math.min(a[1], b[1]) < Math.min(...f.ring.map(p => p[1])) + 0.15) {
      // the low side: a gutter
      const o = unit([f.n[0], 0, f.n[2]]);
      T.bar(add(a, o, 0.08), add(b, o, 0.08), 0.15, 0.12, S.style ? ZINC : WHITE.map(v => v * 0.8));
    }
  }
  const chimney = (x, y, z, dir) => {
    const w = 0.55 + r(3) * 0.5,
      d = 0.5,
      h = 1 + r(4) * 0.6,
      a = dir.map(v => v * w),
      b = [-dir[2] * d, 0, dir[0] * d],
      o = add(add([x, y - 0.6, z], a, -0.5), b, -0.5),
      pots = 1 + Math.floor(r(5) * 3);
    T.box(
      o,
      a,
      [0, h + 0.6, 0],
      b,
      S.wall.map(v => Math.min(0.3, v * 0.5)),
    );
    T.box(
      add(add(add(o, a, -0.06), b, -0.06), [0, h + 0.6, 0]),
      a.map(v => v * 1.12),
      [0, 0.09, 0],
      b.map(v => v * 1.12),
      STONE,
    );
    for (let i = 0; i < pots; i++) {
      const p = add(add(add(o, a, (i + 0.5) / pots), b, 0.5), [-0.09, h + 0.69, -0.09]);
      T.box(p, [0.18, 0, 0], [0, 0.32, 0], [0, 0, 0.18], [0.3, 0.12, 0.07]);
    }
  };
  ridges.sort((a, b) => b[2] - a[2]);
  if (ridges.length && S.style < 2 && r(6) < 0.85) {
    const [a, b] = ridges[0],
      d = add(b, a, -1),
      dir = unit([d[0], 0, d[2]]),
      l = ridges[0][2];
    if (l > 2) {
      const p = add(a, dir, 0.55);
      chimney(p[0], a[1], p[2], dir);
      if (l > 7 && r(7) < 0.6) {
        const q = add(b, dir, -0.55);
        chimney(q[0], b[1], q[2], dir);
      }
    }
  }
  slopes.forEach((f, i) => {
    // along and up the slope
    const along = unit([f.n[2], 0, -f.n[0]]),
      up = cross(f.n, along),
      us = f.ring.map(p => dot(p, along)),
      vs = f.ring.map(p => dot(p, up)),
      [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)],
      w = u1 - u0,
      h = v1 - v0,
      q = k => r(20 + i * 9 + k),
      full = Math.abs(shoelace(us, vs)) / (w * h),
      at = (u, v, o = 0) => {
        const d = dot(f.ring[0], f.n) + o;
        return [0, 1, 2].map(k => along[k] * u + up[k] * v + f.n[k] * d);
      };
    if (w < 3 || h < 2.6 || full < 0.7 || f.n[1] > 0.93) return;
    const pick = q(0),
      steep = f.n[1] < 0.88;
    if (S.style < 2 && steep && pick < 0.4) {
      // dormers: a window that stands up out of the slope, with a flat lead roof
      const many = Math.max(1, Math.min(3, Math.floor(w / 3.6))),
        dw = 1.15 + q(1) * 0.6,
        dh = 1.25,
        o = unit([f.n[0], 0, f.n[2]]),
        back = (dh / Math.tan(Math.acos(f.n[1]))) * 1.0;
      for (let k = 0; k < many; k++) {
        const c = at(u0 + (w * (k + 0.5)) / many, v0 + h * 0.34),
          a = add(c, along, -dw / 2),
          A = along.map(v => v * dw),
          D = o.map(v => -v * back),
          front = d => add(a, o, d);
        T.box(add(a, [0, -0.15, 0]), A, [0, dh + 0.15, 0], D, S.style ? [0.35, 0.34, 0.32] : WHITE.map(v => v * 0.8));
        T.box(
          add(add(front(0.12), along, -0.12), [0, dh, 0]),
          A.map(v => v * (1 + 0.24 / dw)),
          [0, 0.1, 0],
          add(D, o, -0.12),
          ZINC,
        );
        const inset = 0.1;
        T.box(
          add(add(front(0.0), along, inset), [0, 0.12, 0]),
          A.map(v => v * (1 - (2 * inset) / dw)),
          [0, dh - 0.24, 0],
          o.map(v => v * 0.015),
          GLASS,
        );
        T.box(
          add(add(front(0.0), along, dw / 2 - 0.03), [0, 0.12, 0]),
          along.map(v => v * 0.06),
          [0, dh - 0.24, 0],
          o.map(v => v * 0.03),
          WHITE,
        );
      }
    } else if (pick < 0.62) {
      const m = 1 + Math.floor(q(2) * Math.min(3, w / 2.5));
      for (let k = 0; k < m; k++) {
        const c = [u0 + (w * (k + 0.5)) / m - 0.4, v0 + h * (0.45 + 0.15 * q(3 + k))];
        T.box(
          at(c[0], c[1], -0.02),
          along.map(v => v * 0.8),
          up.map(v => v * 1.15),
          f.n.map(v => v * 0.1),
          [0.12, 0.12, 0.12],
        );
        T.box(
          at(c[0] + 0.07, c[1] + 0.07, 0.07),
          along.map(v => v * 0.66),
          up.map(v => v * 1.01),
          f.n.map(v => v * 0.02),
          GLASS,
        );
      }
    } else if (f.n[2] > 0.15 && pick < 0.8 && h > 3.6) {
      // solar panels where the sun gets at them
      const m = Math.floor((w - 1) / 1.06),
        rows = Math.min(2, Math.floor((h - 1) / 1.75));
      for (let a = 0; a < Math.min(8, m); a++)
        for (let b = 0; b < rows; b++)
          T.box(
            at(u0 + 0.5 + a * 1.06, v0 + h * 0.25 + b * 1.72, 0.05),
            along.map(v => v * 1.02),
            up.map(v => v * 1.68),
            f.n.map(v => v * 0.04),
            [0.012, 0.018, 0.04],
          );
    }
  });
  // flat roofs: a raised rim is in the walls already; boxes, pipes and here and there a terrace
  flats.forEach((f, i) => {
    const xs = f.ring.map(p => p[0]),
      zs = f.ring.map(p => p[2]),
      y = f.ring[0][1],
      A = Math.abs(shoelace(xs, zs)),
      q = k => r(300 + i * 11 + k);
    if (A < 14) return;
    const inside = (x, z, m) =>
        [
          [m, m],
          [-m, m],
          [m, -m],
          [-m, -m],
        ].every(([a, b]) => within(x + a, z + b, xs, zs)),
      spot = (k, m) => {
        for (let t = 0; t < 8; t++) {
          const x = Math.min(...xs) + q(k + t * 3) * (Math.max(...xs) - Math.min(...xs)),
            z = Math.min(...zs) + q(k + 1 + t * 3) * (Math.max(...zs) - Math.min(...zs));
          if (inside(x, z, m)) return [x, y, z];
        }
      };
    const a = q(90) * 3,
      ex = [Math.cos(a), 0, Math.sin(a)],
      ez = [-Math.sin(a), 0, Math.cos(a)],
      unitAt = (p, w, h, d, c) =>
        p &&
        T.box(
          add(add(p, ex, -w / 2), ez, -d / 2),
          ex.map(v => v * w),
          [0, h, 0],
          ez.map(v => v * d),
          c,
        );
    if (S.style < 2 && !ridges.length && r(8) < 0.7) {
      const p = spot(30, 0.6);
      if (p) chimney(p[0], p[1], p[2], ex);
    }
    for (let k = 0; k < Math.min(6, A / 60); k++)
      unitAt(
        spot(40 + k * 30, 0.7),
        0.5 + q(41 + k) * 1.1,
        0.4 + q(42 + k) * 0.7,
        0.5 + q(43 + k) * 0.6,
        [0.42, 0.43, 0.43],
      );
    for (let k = 0; k < Math.min(5, A / 35); k++) unitAt(spot(500 + k * 30, 0.2), 0.14, 0.45, 0.14, ZINC);
    if (A > 45 && q(91) < 0.3)
      for (let k = 0; k < Math.min(30, A / 5); k++) {
        // panels in rows, tilted to the south
        const p = [Math.min(...xs) + 1 + (k % 6) * 1.8, y + 0.12, Math.min(...zs) + 1 + Math.floor(k / 6) * 1.5];
        if (inside(p[0] + 0.85, p[2] + 0.4, 1))
          T.box(
            p,
            [1.7, 0, 0],
            [0, -0.18, 0.95].map((v, j) => (j == 1 ? v : v)),
            [0, 0.03, 0.006],
            [0.012, 0.018, 0.04],
          );
      }
    else if (A > 18 && A < 90 && q(92) < 0.16) {
      const p = spot(700, 1.6);
      if (p) {
        unitAt(p, 3, 0.06, 3, [0.25, 0.15, 0.09]);
        for (const [dx, dz, w, d] of [
          [0, -1.5, 3, 0.05],
          [0, 1.5, 3, 0.05],
          [-1.5, 0, 0.05, 3],
          [1.5, 0, 0.05, 3],
        ])
          unitAt(add(add(add(p, ex, dx), ez, dz), [0, 0.95, 0]), w, 0.05, d, [0.05, 0.05, 0.05]);
        unitAt(p, 0.8, 0.7, 0.8, WOOD);
      }
    }
  });
  void area;
}
const shoelace = (x, y) =>
  x.reduce((s, _, i) => s + x[i] * y[(i + 1) % y.length] - x[(i + 1) % x.length] * y[i], 0) / 2;
function within(x, y, xs, ys) {
  let c = false;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++)
    if (ys[i] > y != ys[j] > y && x < ((xs[j] - xs[i]) * (y - ys[i])) / (ys[j] - ys[i]) + xs[i]) c = !c;
  return c;
}
