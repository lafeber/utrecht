// The Domtoren. Its heights and the order of its parts follow a published description of the building, the proportions of
// windows and niches were read from photos; nothing was measured, so details are off by some decimetres.
import earcut from 'earcut';
import { DOM } from '../../src/world/landmarks.js';
import { newell } from '../../src/world/worker/buildings.js';

// kinds of wall; see src/render/materials/building.js
const DRESSED = 8,
  BRICKWORK = 5,
  TUFF = 6,
  PLAIN = 7,
  SLATE = 12;
// [colour, kind of wall]
const tuff = [[0.5, 0.385, 0.265], TUFF],
  brick = [[0.5, 0.27, 0.155], BRICKWORK],
  stone = [[0.56, 0.5, 0.4], DRESSED],
  grey = [[0.5, 0.455, 0.375], DRESSED],
  slate = [[0.2, 0.215, 0.235], SLATE],
  lead = [[0.5, 0.53, 0.56], PLAIN],
  copper = [[0.24, 0.42, 0.35], PLAIN],
  dark = [[0.03, 0.03, 0.032], PLAIN],
  wood = [[0.15, 0.12, 0.095], PLAIN],
  iron = [[0.05, 0.05, 0.055], PLAIN],
  gold = [[0.8, 0.53, 0.14], PLAIN],
  green = [[0.05, 0.13, 0.09], PLAIN],
  bronze = [[0.17, 0.15, 0.09], PLAIN],
  red = [[0.5, 0.06, 0.05], PLAIN],
  white = [[0.8, 0.79, 0.74], PLAIN];
const TAU = Math.PI * 2;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(v => v / l);
  };

/**
 * The outline of a pointed arch, from the lower left over the top to the lower right. w: width of the opening, y0: sill,
 * spring: where the arch begins. Grown outwards by `o`: outlines with the same n have matching corners.
 */
export function arch(x, w, y0, spring, o = 0, n = 7) {
  const r = w + o,
    end = Math.acos(w / 2 / r),
    left = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * end;
    left.push([w / 2 - r * Math.cos(a), spring + r * Math.sin(a)]);
  }
  return [
    [x - w / 2 - o, y0 - o * 0.5],
    ...left.map(([a, b]) => [x + a, b]),
    ...left
      .slice(0, -1)
      .reverse()
      .map(([a, b]) => [x - a, b]),
    [x + w / 2 + o, y0 - o * 0.5],
  ];
}
const box4 = (x0, x1, y0, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

class Mason {
  constructor(B, [cx, cz], y, seed) {
    const c = Math.cos(DOM.turn),
      s = Math.sin(DOM.turn);
    Object.assign(this, { B, y, seed });
    /** From the tower's own axes (a to the east, b to the north, h up) to the tile. */
    this.at = (a, h, b) => [cx + a * c - b * s, y + h, cz - (a * s + b * c)];
  }
  /** A flat shape, its first ring counterclockwise as seen from outside; the others are holes. shade: one per corner. */
  shape(rings, [col, kind], shade) {
    const n = newell(rings[0]);
    if (!n) return;
    const l = Math.hypot(n[0], n[2]),
      u = l < 0.05 ? [1, 0, 0] : [n[2] / l, 0, -n[0] / l],
      v = cross(n, u),
      P = rings.flat(),
      co = P.flatMap(p => [p[0] * u[0] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]]),
      holes = [];
    let k = 0;
    for (const r of rings.slice(0, -1)) holes.push((k += r.length));
    const ix = P.length == 3 ? [0, 1, 2] : P.length == 4 ? [0, 1, 2, 0, 2, 3] : earcut(co, holes.length ? holes : null);
    for (let i = 0; i < ix.length; i += 3) {
      let [a, b, d] = [ix[i], ix[i + 1], ix[i + 2]];
      if (
        (co[2 * b] - co[2 * a]) * (co[2 * d + 1] - co[2 * a + 1]) -
          (co[2 * b + 1] - co[2 * a + 1]) * (co[2 * d] - co[2 * a]) <
        0
      )
        [b, d] = [d, b];
      for (const q of [a, b, d]) {
        const k = shade ? shade[q] : 1;
        this.B.pos.push(...P[q]);
        this.B.nor.push(...n);
        this.B.col.push(col[0] * k, col[1] * k, col[2] * k);
        this.B.uv.push(co[2 * q], l < 0.05 ? co[2 * q + 1] : P[q][1] - this.y);
        this.B.par.push(1, 0, this.seed, kind);
      }
    }
  }
  /** A bar from a to b with a square section: w wide, d deep. out: which way its depth goes. ends: whether to close it. */
  bar(a, b, w, d, m, out, ends = false) {
    const dir = unit(add(b, a, -1)),
      o = out ? unit(add(out, dir, -(out[0] * dir[0] + out[1] * dir[1] + out[2] * dir[2]))) : this.any(dir),
      s = cross(dir, o),
      p = (e, i, j) => add(add(e, s, (i * w) / 2), o, (j * d) / 2),
      q = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ];
    for (let i = 0; i < 4; i++) {
      const [e, f] = [q[i], q[(i + 1) % 4]];
      this.out([p(a, ...e), p(a, ...f), p(b, ...f), p(b, ...e)], add([0, 0, 0], add(o, s, 0), 0), m, [
        (e[0] + f[0]) / 2,
        (e[1] + f[1]) / 2,
        s,
        o,
      ]);
    }
    if (ends)
      for (const [e, k] of [
        [a, -1],
        [b, 1],
      ])
        this.facing(
          q.map(r => p(e, ...r)),
          dir.map(v => v * k),
          m,
        );
  }
  any(dir) {
    return unit(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  }
  out(ps, _, m, [i, j, s, o]) {
    this.facing(
      ps,
      add(
        s.map(v => v * i),
        o,
        j,
      ),
      m,
    );
  }
  /** A flat shape that looks towards n, whichever way its corners go round. */
  facing(ps, n, m, shade) {
    const q = newell(ps);
    if (!q) return;
    const ok = q[0] * n[0] + q[1] * n[1] + q[2] * n[2] > 0;
    this.shape([ok ? ps : [...ps].reverse()], m, shade && (ok ? shade : [...shade].reverse()));
  }
  /** A prism on a ring of [a, b] in the tower's axes; taper: how much smaller its top is, about its own middle. */
  prism(ring, h0, h1, m, { taper = 1, top = true, bottom = false, foot = 1 } = {}) {
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]),
      up = ring.map(p => this.at(c[0] + (p[0] - c[0]) * taper, h1, c[1] + (p[1] - c[1]) * taper)),
      low = ring.map(p => this.at(p[0], h0, p[1])),
      mid = this.at(c[0], 0, c[1]);
    ring.forEach((_, i) => {
      const j = (i + 1) % ring.length,
        e = add(low[i], low[j]).map(v => v / 2),
        n = [e[0] - mid[0], 0, e[2] - mid[2]];
      if (taper > 0.01) this.facing([low[i], low[j], up[j], up[i]], n, m, [foot, foot, 1, 1]);
      else this.facing([low[i], low[j], up[i]], [n[0], 0.01, n[2]], m);
    });
    if (top && taper > 0.01) this.facing(up, [0, 1, 0], m);
    if (bottom) this.facing(low, [0, -1, 0], m);
  }
  /** Something round and upright. line: [radius, height] from below to above. */
  lathe(a, b, line, m, n = 8, turn = 0) {
    for (let i = 0; i + 1 < line.length; i++)
      for (let j = 0; j < n; j++) {
        const p = ([r, h], k) => {
            const t = turn + (k / n) * TAU;
            return this.at(a + Math.cos(t) * r, h, b + Math.sin(t) * r);
          },
          t = turn + ((j + 0.5) / n) * TAU,
          [e, f] = [line[i], line[i + 1]],
          o = this.at(Math.cos(t), 0, Math.sin(t)),
          z = this.at(0, 0, 0),
          slope = f[1] == e[1] ? 9 : (e[0] - f[0]) / (f[1] - e[1]),
          ps = [p(e, j), p(e, j + 1), p(f, j + 1), p(f, j)].filter(
            (v, q, l) => !q || Math.hypot(...add(v, l[q - 1], -1)) > 0.01,
          );
        if (ps.length > 2)
          this.facing(ps, f[1] == e[1] ? [0, e[0] > f[0] ? 1 : -1, 0] : [o[0] - z[0], slope, o[2] - z[2]], m);
      }
  }
  /** One side of a square stage of half width r. f(u, h, d): u to the right as seen from outside, h up, d outwards. */
  side(k, r) {
    const C = [1, 0, -1, 0][k],
      S = [0, 1, 0, -1][k],
      f = (u, h, d = 0) => this.at(u * C + (r + d) * S, h, u * S - (r + d) * C);
    f.n = add(f(0, 0, 1), f(0, 0, 0), -1);
    return f;
  }
  /** A line of bars along points [u, h] on a side, at depth d. */
  line(f, pts, w, deep, d, m) {
    for (let i = 0; i + 1 < pts.length; i++) this.bar(f(...pts[i], d), f(...pts[i + 1], d), w, deep, m, f.n);
  }
  ring(f, x, h, r, n, w, deep, d, m, turn = 0) {
    this.line(
      f,
      Array.from({ length: n + 1 }, (_, i) => {
        const a = turn + (i / n) * TAU;
        return [x + Math.cos(a) * r, h + Math.sin(a) * r];
      }),
      w,
      deep,
      d,
      m,
    );
  }
  /** Four small arcs in a circle. */
  foil(f, x, h, r, w, deep, d, m) {
    this.ring(f, x, h, r, 14, w, deep, d, m);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU,
        [p, q] = [x + Math.cos(a) * r * 0.42, h + Math.sin(a) * r * 0.42],
        pts = [];
      for (let j = 0; j <= 5; j++) {
        const b = a - 1.9 + (j / 5) * 3.8;
        pts.push([p + Math.cos(b) * r * 0.42, q + Math.sin(b) * r * 0.42]);
      }
      this.line(f, pts, w * 0.65, deep * 0.7, d, m);
    }
  }
  /** The bars of a window: lights with a pointed, lobed head, and above them a circle with four lobes. */
  tracery(f, x, w, y0, spring, lights, d, m, thick = 0.2) {
    const lw = w / lights,
      head = spring - (lights > 2 ? 0.1 : 0),
      bar = thick;
    for (let i = 1; i < lights; i++)
      this.bar(f(x - w / 2 + i * lw, y0, d), f(x - w / 2 + i * lw, head + lw * 0.1, d), bar, bar * 1.3, m, f.n);
    for (let i = 0; i < lights; i++) this.head(f, x - w / 2 + (i + 0.5) * lw, lw, head, d, m, bar * 0.8);
    const r = Math.min(w * (lights > 2 ? 0.235 : 0.2), lw * 0.9);
    this.foil(f, x, spring + w * 0.866 - r * (lights > 2 ? 1.72 : 1.95), r, bar * 0.8, bar * 1.2, d, m);
  }
  /** The head of one light, with two cusps. */
  head(f, x, w, spring, d, m, bar) {
    this.line(f, arch(x, w, spring, spring, -bar * 0.3, 4).slice(1, -1), bar, bar * 1.4, d, m);
    for (const k of [-1, 1])
      this.line(
        f,
        [
          [x + k * w * 0.47, spring + w * 0.05],
          [x + k * w * 0.2, spring + w * 0.2],
          [x + k * w * 0.24, spring + w * 0.56],
        ],
        bar * 0.6,
        bar,
        d,
        m,
      );
  }
  /**
   * A wall with openings. Every opening steps back in a few orders, as mouldings do, and is closed by `back`.
   * { x, w, y0, spring, orders: [[how much wider, how deep]...], deep, back, m } - or `ring` for another outline.
   */
  wall(f, x0, x1, y0, y1, holes, m) {
    const line = (o, e) => (o.rect ? box4(...grow(o.rect, e)) : arch(o.x, o.w, o.y0, o.spring, e, o.n ?? 7));
    this.shape(
      [
        box4(x0, x1, y0, y1).map(p => f(...p)),
        ...holes.map(o =>
          line(o, o.orders?.[0]?.[0] ?? 0)
            .map(p => f(...p))
            .reverse(),
        ),
      ],
      m,
    );
    for (const o of holes) {
      if (o.mouth) continue;
      const steps = [...(o.orders ?? []), [0, o.deep]],
        mm = o.m ?? stone;
      let d = 0;
      steps.forEach(([e, to], i) => {
        const a = line(o, e),
          next = steps[i + 1] && line(o, steps[i + 1][0]),
          last = !next;
        // inwards
        a.forEach((p, j) => {
          const q = a[(j + 1) % a.length];
          if (o.open && p[1] < 0.5 && q[1] < 0.5) return;
          const s0 = 1 - 0.28 * (d / o.deep),
            s1 = 1 - 0.5 * (to / o.deep);
          this.shape([[f(...p, -d), f(...p, -to), f(...q, -to), f(...q, -d)]], last && o.inner ? o.inner : mm, [
            s0,
            s1,
            s1,
            s0,
          ]);
        });
        // and a ledge towards the next order
        if (next)
          a.forEach((p, j) => {
            const k = (j + 1) % a.length;
            this.shape(
              [[f(...p, -to), f(...a[k], -to), f(...next[k], -to), f(...next[j], -to)]],
              mm,
              Array(4).fill(1 - 0.3 * (to / o.deep)),
            );
          });
        d = to;
      });
      if (o.back) {
        const a = line(o, 0),
          top = Math.max(...a.map(p => p[1]));
        this.shape(
          [a.map(p => f(...p, -o.deep))],
          o.back,
          a.map(p => 0.95 - 0.5 * (p[1] / top) ** 3),
        );
      }
    }
  }
  /** Courses of stone that run round a square stage. line: [[sticks out to, sticks out at the top, from, to]...] */
  course(r, line, m, gaps = []) {
    for (const [d0, d1, h0, h1] of line)
      for (let k = 0; k < 4; k++) {
        const f = this.side(k, r),
          cuts = (gaps[k] ?? []).filter(Boolean),
          from = [-1, ...cuts.map(c => c[1])],
          to = [...cuts.map(c => c[0]), 1];
        from.forEach((a, i) => {
          const b = to[i],
            e = (v, d) => (Math.abs(v) == 1 ? v * (r + d) : v);
          this.shape([[f(e(a, d0), h0, d0), f(e(b, d0), h0, d0), f(e(b, d1), h1, d1), f(e(a, d1), h1, d1)]], m);
          this.shape([[f(e(a, d1), h1, d1), f(e(b, d1), h1, d1), f(e(b, 0), h1, 0), f(e(a, 0), h1, 0)]], m);
          this.shape(
            [[f(e(b, d0), h0, d0), f(e(a, d0), h0, d0), f(e(a, 0), h0, 0), f(e(b, 0), h0, 0)]],
            m,
            [0.7, 0.7, 0.5, 0.5],
          );
        });
      }
  }
  /** Pale blocks up the corners of a square stage, long and short by turns. */
  quoins(r, h0, h1, d = 0.05) {
    const H = 0.52,
      n = Math.round((h1 - h0) / H);
    for (let k = 0; k < 4; k++) {
      const f = this.side(k, r);
      for (let i = 0; i < n; i++) {
        const a = h0 + ((h1 - h0) * i) / n,
          b = h0 + ((h1 - h0) * (i + 1)) / n - 0.02,
          v = 0.86 + 0.2 * ((i * 7.31 + k * 3.7) % 1),
          m = [grey[0].map(c => c * v * 1.08), DRESSED];
        for (const q of [-1, 1]) {
          // the long side of a block on one face is the short side on the other
          const w = (i + (q > 0 ? 1 : 0)) % 2 ? 0.95 : 0.5,
            e = q * (r + d),
            z = q * (r - w),
            [l, s] = q > 0 ? [z, e] : [e, z];
          this.shape([[f(l, a, d), f(s, a, d), f(s, b, d), f(l, b, d)]], m);
          // its edge towards the wall
          this.facing([f(z, a, d), f(z, b, d), f(z, b, 0), f(z, a, 0)], add(f(-q, 0), f(0, 0), -1), m);
        }
      }
    }
  }
  /** A slender spire with crockets on a small square shaft with four gables. */
  pinnacle(a, b, h, w, shaft, tall, m = stone, turn = 0) {
    const sq = k =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([p, q]) => [
          a + (p * Math.cos(turn) - q * Math.sin(turn)) * k,
          b + (p * Math.sin(turn) + q * Math.cos(turn)) * k,
        ]),
      base = h + shaft;
    this.prism(sq(w), h, base, m);
    this.prism(sq(w * 1.3), base, base + w * 0.35, m, { bottom: true });
    const top = base + tall,
      ring = sq(w * 0.95);
    // a small gable on every side
    for (let i = 0; i < 4; i++) {
      const p = sq(w * 1.2),
        [q, r] = [p[i], p[(i + 1) % 4]],
        mid = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2],
        n = add(this.at(mid[0], 0, mid[1]), this.at(a, 0, b), -1);
      this.facing([this.at(q[0], base, q[1]), this.at(r[0], base, r[1]), this.at(mid[0], base + w * 3, mid[1])], n, m);
    }
    this.prism(ring, base + w * 0.3, top, m, { taper: 0 });
    const crockets = Math.max(3, Math.round(tall / 0.75));
    for (let i = 1; i < crockets; i++) {
      const t = i / crockets,
        k = w * 0.95 * (1 - t),
        h2 = base + w * 0.3 + (tall - w * 0.3) * t;
      for (const [p, q] of sq(k)) {
        const o = [a + (p - a) * (1 + (w * 0.5) / k), b + (q - b) * (1 + (w * 0.5) / k)],
          s = w * 0.3;
        this.facing(
          [this.at(p, h2 - s, q), this.at(o[0], h2 + s * 0.7, o[1]), this.at(p, h2 + s, q)],
          this.sideways(p - a, q - b),
          m,
        );
        this.facing(
          [this.at(p, h2 - s, q), this.at(o[0], h2 + s * 0.7, o[1]), this.at(p, h2 + s, q)],
          this.sideways(a - p, b - q),
          m,
        );
      }
    }
    this.lathe(
      a,
      b,
      [
        [0.02, top - w * 1.2],
        [w * 0.62, top - w * 0.7],
        [w * 0.5, top - w * 0.25],
        [0, top + w * 0.35],
      ],
      m,
      5,
    );
  }
  sideways(p, q) {
    return add(this.at(-q, 0.001, p), this.at(0, 0, 0), -1);
  }
  /** One panel of a pierced balustrade: arches between two rails, with a small cross above every one. */
  panel(f, x0, x1, h, tall, n, m = stone) {
    const w = (x1 - x0) / n,
      top = h + tall,
      b = 0.13,
      spring = top - 0.5 - w * 0.95;
    this.bar(f(x0, top - 0.14), f(x1, top - 0.14), 0.28, 0.42, m, f.n);
    this.bar(f(x0, top - 0.42), f(x1, top - 0.42), 0.1, 0.22, m, f.n);
    this.bar(f(x0, h + 0.16), f(x1, h + 0.16), 0.32, 0.36, m, f.n);
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * w;
      if (i && i < n) this.bar(f(x, h + 0.3), f(x, spring, 0), b, 0.24, m, f.n);
      if (i == n) break;
      const c = x + w / 2,
        q = w / 2;
      // an arch that bends outwards at the top
      this.line(
        f,
        [
          [x, spring],
          [x + q * 0.12, spring + q * 0.62],
          [x + q * 0.48, spring + q * 1.08],
          [x + q * 0.84, spring + q * 1.3],
          [c, spring + q * 1.9],
          [c + q * 0.16, spring + q * 1.3],
          [c + q * 0.52, spring + q * 1.08],
          [c + q * 0.88, spring + q * 0.62],
          [x + w, spring],
        ],
        b * 0.8,
        0.2,
        0,
        m,
      );
      for (const k of [-1, 1])
        this.line(
          f,
          [
            [c + k * q * 0.9, spring + q * 0.2],
            [c + k * q * 0.45, spring + q * 0.45],
            [c + k * q * 0.48, spring + q * 1.0],
          ],
          b * 0.5,
          0.12,
          0,
          m,
        );
    }
  }
  /** A steep gable over a window, pierced, with crockets and a flower on top. */
  gable(f, x, half, h0, h1, d, m = stone) {
    const k = (h1 - h0) / half,
      l = Math.hypot(1, k);
    for (const q of [-1, 1]) {
      this.bar(f(x + q * half, h0, d), f(x, h1, d), 0.3, 0.42, m, f.n, true);
      const n = Math.max(4, Math.round(((h1 - h0) * 1.05) / 0.95));
      for (let i = 1; i < n; i++) {
        const t = i / n,
          u = x + q * half * (1 - t),
          h = h0 + (h1 - h0) * t,
          o = [(q * k) / l, 1 / l];
        this.bar(
          f(u + o[0] * 0.1, h + o[1] * 0.1, d),
          f(u + o[0] * 0.42, h + o[1] * 0.42 + 0.14, d),
          0.2,
          0.24,
          m,
          f.n,
          true,
        );
      }
    }
    for (const [a, b] of [
      [0, 1.1],
      [0.25, 0.8],
    ])
      this.bar(f(x, h1 + a, d), f(x, h1 + b + 0.25, d), a ? 0.5 : 0.2, a ? 0.5 : 0.2, m, f.n, true);
  }
}
const grow = ([x0, x1, y0, y1], e) => [x0 - e, x1 + e, y0 - e, y1 + e];
const corners = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** B: the arrays of buildings; o: the middle [x, z] in the tile; y: height of the street there. */
export function domtoren(B, o, y, seed) {
  const M = new Mason(B, o, y, seed);
  lower(M);
  middle(M);
  lantern(M);
  roof(M);
}

/** The saucer that landed on the roof of the Inktpot for an exhibition in 2000, and never left. */
export function saucer(B, o, roof, h) {
  const M = new Mason(B, o, 0, 0.4);
  M.lathe(
    0,
    0,
    [
      [0.28, roof],
      [0.28, h - 0.2],
    ],
    iron,
    8,
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    M.bar(
      M.at(Math.cos(a) * 2.2, roof, Math.sin(a) * 2.2),
      M.at(Math.cos(a) * 0.5, h - 0.3, Math.sin(a) * 0.5),
      0.12,
      0.12,
      iron,
    );
  }
  const hull = [[0.15, 0.17, 0.16], PLAIN],
    glow = [[0.5, 0.62, 0.5], PLAIN];
  M.lathe(
    0,
    0,
    [
      [0, h - 0.75],
      [1.5, h - 0.6],
      [3.3, h - 0.05],
      [3.95, h + 0.25],
      [3.85, h + 0.42],
      [2.6, h + 0.72],
      [1.7, h + 0.85],
    ],
    hull,
    24,
  );
  M.lathe(
    0,
    0,
    [
      [1.7, h + 0.85],
      [1.45, h + 1.35],
      [0.85, h + 1.75],
      [0, h + 1.9],
    ],
    glow,
    16,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    M.lathe(
      Math.cos(a) * 3.1,
      Math.sin(a) * 3.1,
      [
        [0.16, h + 0.55],
        [0.12, h + 0.72],
        [0, h + 0.76],
      ],
      glow,
      6,
    );
  }
}

const R1 = 9.65,
  H1 = 38.6,
  R2 = 8.1,
  H2 = DOM.gallery,
  H3 = 95;

function lower(M) {
  const moulded = [
      [0.34, 0.16],
      [0.17, 0.34],
    ],
    small = [[0.14, 0.14]];
  for (let k = 0; k < 4; k++) {
    const f = M.side(k, R1);
    if (k % 2) {
      // east and west: the passage, above it a tall window with a balcony
      const holes = [
        {
          x: 0,
          w: 5,
          y0: -0.6,
          spring: 6.1,
          orders: [
            [0.75, 0.25],
            [0.5, 0.5],
            [0.25, 0.8],
          ],
          deep: k == 1 ? 2 * R1 - 0.8 : 1,
          open: true,
          inner: brick,
          n: 9,
        },
        { x: 0, w: 3.6, y0: 14.2, spring: 17.4, orders: moulded, deep: 0.95, back: brick },
        { x: 0, w: 4.2, y0: 24.2, spring: 33.5, orders: moulded, deep: 1.25, back: brick },
      ];
      for (const q of [-1, 1]) {
        holes.push(
          { rect: [q * 5.9 - 1.05, q * 5.9 + 1.05, 2.4, 8.2], orders: [[0.18, 0.15]], deep: 0.6, back: tuff },
          { x: q * 5.35, w: 2.2, y0: 12.6, spring: 18.7, orders: small, deep: 0.5, back: brick, n: 5 },
          { x: q * 8.0, w: 1.0, y0: 12.6, spring: 19.8, orders: small, deep: 0.85, back: brick, n: 4 },
          { x: q * 5.35, w: 2.2, y0: 23.6, spring: 34.7, orders: small, deep: 0.5, back: brick, n: 5 },
          { x: q * 8.0, w: 1.0, y0: 23.6, spring: 35.9, orders: small, deep: 0.85, back: brick, n: 4 },
        );
      }
      M.wall(f, -R1, R1, -1, H1, holes, tuff);
      // the two tall openings have bars of stone and a dark window in the brick
      M.tracery(f, 0, 4.2, 24.2, 33.5, 3, -0.95, stone, 0.24);
      M.shape([box4(-0.55, 0.55, 26.2, 31.8).map(p => f(...p, -1.22))], dark);
      M.tracery(f, 0, 3.6, 14.2, 17.4, 2, -0.7, stone, 0.2);
      for (const h of [27, 29.8]) M.bar(f(-2.1, h, -0.95), f(2.1, h, -0.95), 0.16, 0.24, stone, f.n);
      // blind windows beside the passage, under gables
      for (const q of [-1, 1]) {
        const x = q * 5.9;
        for (const e of [-0.35, 0.35]) M.head(f, x + e * 1.5, 1.0, 6.3, -0.42, stone, 0.13);
        M.bar(f(x, 2.4, -0.42), f(x, 6.5, -0.42), 0.14, 0.2, stone, f.n);
        M.foil(f, x, 7.45, 0.46, 0.1, 0.16, -0.42, stone);
        M.gable(f, x, 1.4, 8.5, 11.3, 0.12);
      }
      M.gable(f, 0, 3.5, 9.4, 14.0, 0.14);
      M.foil(f, 0, 11.9, 0.62, 0.14, 0.2, 0.05, stone);
      // the balcony: a red door, a floor on brackets and a pierced parapet
      const g = (u, h, d = 0) => f(u, h, 0.95 + d);
      g.n = f.n;
      M.bar(f(-3.3, 21.95, 0.5), f(3.3, 21.95, 0.5), 0.32, 1.1, stone, f.n, true);
      for (const x of [-2.9, -1, 1, 2.9]) M.bar(f(x, 20.7, 0.05), f(x, 21.85, 0.85), 0.4, 0.45, stone, f.n, true);
      M.panel(g, -3.2, 3.2, 22.1, 1.5, 8);
      for (const q of [-1, 1]) {
        M.bar(f(q * 3.2, 22.1, 0.95), f(q * 3.2, 24, 0.95), 0.3, 0.3, stone, f.n, true);
        M.bar(f(q * 3.2, 23.45, 0), f(q * 3.2, 23.45, 0.95), 0.2, 0.2, stone);
      }
      M.shape([box4(-0.5, 0.5, 22.1, 24.0).map(p => f(...p, 0.03))], red);
    } else {
      const holes = [];
      for (const [y0, spring] of [
        [4.2, 18.9],
        [23.4, 35.5],
      ])
        for (const x of [-7.3, -4.38, -1.46, 1.46, 4.38, 7.3])
          holes.push({ x, w: 1.55, y0, spring, orders: small, deep: 0.55, back: brick, n: 5 });
      M.wall(f, -R1, R1, -1, H1, holes, tuff);
      for (const q of holes) M.head(f, q.x, q.w, q.spring - 0.1, -0.35, stone, 0.14);
    }
  }
  // the vault of the passage has ribs, and rests on small shafts
  const east = M.side(1, R1);
  for (let i = 0; i < 9; i++) {
    const d = -1.1 - (i * (2 * R1 - 2.2)) / 8,
      a = arch(0, 5, 0, 6.1, -0.1, 7);
    M.line(east, a.slice(1, -1), 0.26, 0.34, d, stone);
    for (const q of [-1, 1]) {
      M.bar(east(q * 2.42, -0.1, d), east(q * 2.42, 6.1, d), 0.2, 0.3, stone, east.n);
      M.bar(east(q * 2.4, 5.95, d), east(q * 2.4, 6.25, d), 0.34, 0.44, stone, east.n, true);
    }
  }
  const gate = [null, [[-3.3, 3.3]], null, [[-3.3, 3.3]]];
  M.course(
    R1,
    [
      [0.28, 0.28, -1, 1.25],
      [0.28, 0.06, 1.25, 1.6],
    ],
    stone,
    gate,
  );
  M.course(R1, [[0.05, 0.22, 11.55, 11.8]], stone, gate);
  M.course(R1, [[0.06, 0.26, 21.9, 22.3]], stone, gate);
  M.course(
    R1,
    [
      [0.02, 0.2, 37.55, 37.8],
      [0.2, 0.42, 37.95, 38.2],
      [0.42, 0.55, 38.3, H1],
    ],
    stone,
  );
  M.quoins(R1, 1.6, 37.5);
  M.prism(square(R1 + 0.5), H1 - 0.05, H1, grey);
  rails(M, R1 - 0.25, H1, 3.7, 5, [9.4, 3.0], 3.7);
}
const square = r => [
  [-r, -r],
  [r, -r],
  [r, r],
  [-r, r],
];
/** A balustrade round a square: three panels on every side, between piers with pinnacles. */
function rails(M, r, h, tall, n, [, inner], spire) {
  for (let k = 0; k < 4; k++) {
    const f = M.side(k, r);
    for (const [a, b, c] of [
      [-r, -inner, n],
      [-inner, inner, n],
      [inner, r, n],
    ])
      M.panel(f, a + 0.25, b - 0.25, h, tall, c);
    const s = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ][k];
    for (const q of [-1, 1]) {
      const a = s[0] * r - s[1] * inner * q,
        b = s[1] * r + s[0] * inner * q;
      M.pinnacle(a, b, h, 0.26, tall + 0.1, spire * 0.92);
    }
  }
  for (const [p, q] of corners) M.pinnacle(p * r, q * r, h, 0.36, tall + 0.3, spire * 1.05);
}

function middle(M) {
  const h = H1 + 0.02,
    floor = 54;
  for (let k = 0; k < 4; k++) {
    const f = M.side(k, R2),
      orders = [
        [0.62, 0.2],
        [0.4, 0.45],
        [0.2, 0.75],
      ],
      holes = [{ x: 0, w: 3.9, y0: 42.2, spring: 62.4, orders, deep: 2.4, back: dark, n: 8 }];
    for (const q of [-1, 1])
      holes.push({
        x: q * 5.15,
        w: 2.5,
        y0: 42.2,
        spring: 63.5,
        orders: [
          [0.42, 0.16],
          [0.2, 0.36],
        ],
        deep: 0.62,
        back: brick,
      });
    M.wall(f, -R2, R2, h, H2, holes, tuff);
    // the middle one is open: sloping boards in its lower part, the bells behind
    for (let y = 42.6; y < 50.6; y += 0.52)
      M.facing(
        [f(-1.95, y, -1.05), f(1.95, y, -1.05), f(1.95, y + 0.42, -1.5), f(-1.95, y + 0.42, -1.5)],
        f(0, 1, 1).map((v, i) => v - f(0, 0, 0)[i]),
        wood,
      );
    for (const [y0, spring] of [
      [42.2, 52.4],
      [floor + 0.3, 62.4],
    ]) {
      if (y0 < 50) {
        for (const x of [-0.65, 0.65]) M.bar(f(x, y0, -0.85), f(x, spring, -0.85), 0.24, 0.34, stone, f.n);
        for (const x of [-1.3, 0, 1.3]) M.head(f, x, 1.3, spring, -0.85, stone, 0.18);
      } else M.tracery(f, 0, 3.9, y0, spring, 3, -0.85, stone, 0.24);
      for (const q of [-1, 1])
        if (y0 < 50) {
          M.bar(f(q * 5.15, y0, -0.45), f(q * 5.15, spring, -0.45), 0.2, 0.28, stone, f.n);
          for (const e of [-1, 1]) M.head(f, q * 5.15 + e * 0.625, 1.25, spring, -0.45, stone, 0.16);
        } else M.tracery(f, q * 5.15, 2.5, y0, spring + 1, 2, -0.45, stone, 0.2);
    }
    for (const [x, w, d] of [
      [0, 3.9, -0.8],
      [-5.15, 2.5, -0.42],
      [5.15, 2.5, -0.42],
    ])
      M.bar(f(x - w / 2, floor, d), f(x + w / 2, floor, d), 0.45, 0.7, stone, f.n);
    clock(M, f, 51);
    // spouts below the cornice
    for (const x of [-2.75, 2.75]) {
      M.bar(f(x, 66.5, 0), f(x, 66.75, 1.35), 0.3, 0.34, grey, [0, 1, 0], true);
      M.bar(f(x, 66.95, 1.2), f(x, 66.85, 1.65), 0.24, 0.24, grey, [0, 1, 0], true);
    }
  }
  const gap = Array(4).fill([
    [-7.05, -3.25],
    [-2.6, 2.6],
    [3.25, 7.05],
  ]);
  M.course(R2, [[0.02, 0.2, 53.75, 54.15]], stone, gap);
  M.course(
    R2,
    [
      [0.3, 0.3, h, h + 1.1],
      [0.3, 0.02, h + 1.1, h + 1.6],
    ],
    stone,
  );
  M.course(
    R2,
    [
      [0.02, 0.2, 66.85, 67.1],
      [0.2, 0.4, 67.25, 67.5],
      [0.4, 0.55, 67.65, H2],
    ],
    stone,
  );
  M.quoins(R2, h + 1.6, 66.8, 0.1);
  for (const [p, q] of corners) {
    const s = R2 + 0.1;
    M.bar(M.at(p * s, 66.5, q * s), M.at(p * (s + 1.1), 66.8, q * (s + 1.1)), 0.32, 0.36, grey, [0, 1, 0], true);
  }
  M.prism(square(DOM.half), H2 - 0.05, H2, grey);
  rails(M, DOM.half - 0.18, H2, 4.5, 4, [0, 2.85], 3.9);
}

/** An open clock: a square green frame, golden numerals and hands. */
function clock(M, f, y) {
  const r = 2.05,
    d = 0.35;
  for (const q of [-1, 1]) {
    M.bar(f(q * r, y - r - 0.11, d), f(q * r, y + r + 0.11, d), 0.22, 0.24, green, f.n, true);
    M.bar(f(-r, y + q * r, d), f(r, y + q * r, d), 0.22, 0.24, green, f.n);
    for (const x of [-1.2, 1.2]) M.bar(f(x, y + q * r, d), f(x, y + q * r, -0.8), 0.1, 0.1, iron);
  }
  M.ring(f, 0, y, r - 0.12, 24, 0.09, 0.12, d, gold);
  M.ring(f, 0, y, r * 0.66, 20, 0.07, 0.1, d, gold);
  const NUM = [3, 1, 2, 3, 2, 1, 2, 3, 3, 2, 1, 2]; // strokes of XII, I, II ... XI
  for (let i = 0; i < 12; i++) {
    const a = Math.PI / 2 - (i / 12) * TAU,
      n = NUM[i];
    for (let j = 0; j < n; j++) {
      const e = (j - (n - 1) / 2) * 0.15,
        p = k => [Math.cos(a) * k - Math.sin(a) * e, y + Math.sin(a) * k + Math.cos(a) * e];
      M.bar(f(...p(r * 0.7), d + 0.02), f(...p(r * 0.9), d + 0.02), 0.085, 0.08, gold, f.n);
    }
  }
  for (const [a, l, w] of [
    [Math.PI / 2 - 0.9, 1.1, 0.17],
    [Math.PI / 2 - 4.6, 1.75, 0.11],
  ])
    M.bar(
      f(-Math.cos(a) * 0.35, y - Math.sin(a) * 0.35, d + 0.1),
      f(Math.cos(a) * l, y + Math.sin(a) * l, d + 0.1),
      w,
      0.07,
      gold,
      f.n,
      true,
    );
}

function lantern(M) {
  const R = 6.2, // from the middle to a side
    half = R * Math.tan(Math.PI / 8),
    foot = H2 + 4,
    sill = H2 + 7,
    spring = 90.2,
    w = 3.3,
    eight = (r, e = 0) =>
      Array.from({ length: 8 }, (_, i) => {
        const a = ((i + 0.5) * Math.PI) / 4,
          c = r / Math.cos(Math.PI / 8) + e;
        return [Math.cos(a) * c, Math.sin(a) * c];
      });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      [C, S] = [Math.cos(a), Math.sin(a)],
      face = r => {
        const f = (u, h, d = 0) => M.at(C * (r + d) - S * u, h, S * (r + d) + C * u);
        f.n = add(f(0, 0, 1), f(0, 0, 0), -1);
        return f;
      },
      f = face(R),
      g = face(R - 1);
    // brick below, then a sloping sill and the open window
    M.wall(f, -half, half, H2, foot, [], brick);
    M.shape([box4(-half, half, foot, foot + 0.35).map(p => f(...p, 0.12))], stone);
    M.facing(
      [f(-half, foot + 0.35, 0.12), f(half, foot + 0.35, 0.12), f(half, foot + 0.7), f(-half, foot + 0.7)],
      [0, 1, 0],
      stone,
    );
    M.wall(
      f,
      -half,
      half,
      foot,
      H3,
      [
        {
          x: 0,
          w,
          y0: sill,
          spring,
          orders: [
            [0.36, 0.18],
            [0.18, 0.4],
          ],
          deep: 1,
          n: 8,
        },
      ],
      [stone[0].map(v => v * 0.9), TUFF],
    );
    // the same wall from inside
    const wi = half - 1 * Math.tan(Math.PI / 8);
    M.shape(
      [
        box4(-wi, wi, sill - 0.5, H3)
          .map(p => g(...p))
          .reverse(),
        arch(0, w, sill, spring, 0, 8).map(p => g(...p)),
      ],
      [grey[0].map(v => v * 0.75), TUFF],
    );
    M.tracery(f, 0, w, sill, spring, 3, -0.55, stone, 0.22);
    M.bar(f(-w / 2, sill + 5.2, -0.55), f(w / 2, sill + 5.2, -0.55), 0.26, 0.36, stone, f.n);
    for (const x of [-1.1, 0, 1.1]) M.head(f, x, 1.1, sill + 4, -0.55, stone, 0.15);
    M.gable(f, 0, half * 0.86, spring + 0.6, 99.3, 0.25);
    M.foil(f, 0, 95.3, 0.62, 0.13, 0.22, 0.2, stone);
    M.line(
      f,
      [
        [-half, H3 - 0.15],
        [half, H3 - 0.15],
      ],
      0.3,
      0.5,
      0.1,
      stone,
    );
    M.line(
      f,
      [
        [-half, H2 + 0.2],
        [half, H2 + 0.2],
      ],
      0.4,
      0.3,
      0.1,
      stone,
    );
    // the balustrade on top
    const top = face(R + 0.1);
    M.panel(top, -half, half, H3, 1.75, 4);
    M.line(
      face(R - 0.45),
      [
        [-half, H3 + 0.15],
        [half, H3 + 0.15],
      ],
      0.35,
      0.8,
      0,
      copper,
    );
    // the pier on the corner steps back twice, with a pinnacle on every step
    const t = a + Math.PI / 8,
      e = [Math.cos(t), Math.sin(t)],
      s = [-e[1], e[0]],
      rc = R / Math.cos(Math.PI / 8),
      pier = (r0, r1, wd, h0, h1) => {
        const ring = [
          [r0, -wd],
          [r1, -wd],
          [r1, wd],
          [r0, wd],
        ].map(([r, q]) => [e[0] * r + s[0] * q, e[1] * r + s[1] * q]);
        M.prism(ring, h0, h1, h0 < foot ? tuff : stone);
        M.prism(
          ring.map(([p, q]) => [p + e[0] * 0.05, q + e[1] * 0.05]),
          h1 - 0.22,
          h1,
          grey,
          { bottom: true },
        );
      },
      turret = i == 7; // the stairs go up in the pier to the south-east
    pier(rc - 0.5, rc + 0.62, 0.42, H2, sill + 0.4);
    pier(rc - 0.5, rc + 0.48, 0.36, sill + 0.4, 83);
    pier(rc - 0.5, rc + 0.3, 0.32, 83, 91);
    pier(rc - 0.5, rc + 0.16, 0.3, 91, H3);
    if (turret) {
      const p = [e[0] * (rc - 0.3), e[1] * (rc - 0.3)];
      M.lathe(
        ...p,
        [
          [1.15, H2],
          [1.15, H3 + 2.6],
          [1.3, H3 + 2.6],
          [1.3, H3 + 2.9],
          [0, H3 + 6],
        ],
        stone,
        8,
        0.39,
      );
      for (let h = H2 + 3; h < H3; h += 4.3)
        M.bar(
          M.at(p[0] + e[0] * 1.1, h, p[1] + e[1] * 1.1),
          M.at(p[0] + e[0] * 1.1, h + 1.3, p[1] + e[1] * 1.1),
          0.24,
          0.1,
          dark,
        );
    }
    for (const [d, h, w2, sh, ta] of [
      [0.46, sill + 0.4, 0.18, 1.6, 2.4],
      [0.3, 83, 0.17, 1.5, 2.6],
      [0.14, 91, 0.15, 1.6, 2.4],
    ])
      M.pinnacle(e[0] * (rc + d), e[1] * (rc + d), h, w2, sh, ta, stone, t);
    M.pinnacle(e[0] * rc, e[1] * rc, H3, 0.26, 2.1, 3.4, stone, t);
  }
  M.prism(eight(R - 0.9), sill - 0.55, sill - 0.5, grey);
  M.prism(eight(R), H3 - 0.02, H3, grey, { bottom: true });
  // bells on beams
  for (const h of [81.6, 87])
    for (const q of [-2.1, 0, 2.1]) M.bar(M.at(-4.9, h, q), M.at(4.9, h, q), 0.32, 0.36, wood, [0, 1, 0]);
  for (const [a, b, h, r] of [
    [0, 0, 81.4, 1.25],
    [-2.9, 2.1, 81.4, 0.8],
    [2.9, -2.1, 81.4, 0.85],
    [2.6, 2.1, 81.4, 0.65],
    [-2.6, -2.1, 81.4, 0.7],
    ...[-3.4, -2, -0.7, 0.7, 2, 3.4].flatMap((a, i) => [-2.1, 0, 2.1].map(b => [a, b, 86.8, 0.3 + 0.045 * i])),
  ])
    M.lathe(
      a,
      b,
      [
        [r, h - r * 1.75],
        [r * 0.86, h - r * 1.5],
        [r * 0.62, h - r * 0.8],
        [r * 0.5, h - r * 0.25],
        [0, h],
      ],
      bronze,
      r > 0.6 ? 10 : 6,
    );
}

function roof(M) {
  const P = Math.PI / 8,
    tent = [
      [6.0, H3 + 0.5],
      [4.6, 98.6],
      [3.3, 101.2],
      [2.35, 103.4],
    ];
  M.lathe(0, 0, tent, slate, 8, P);
  for (let i = 0; i < 8; i++) {
    const a = P + (i * Math.PI) / 4,
      p = ([r, h]) => M.at(Math.cos(a) * (r + 0.03), h, Math.sin(a) * (r + 0.03));
    for (let j = 0; j + 1 < tent.length; j++) M.bar(p(tent[j]), p(tent[j + 1]), 0.17, 0.14, lead);
  }
  M.lathe(
    0,
    0,
    [
      [2.55, 103.3],
      [2.55, 103.55],
      [2.05, 103.55],
      [2.05, 105.1],
      [2.3, 105.1],
      [2.3, 105.3],
      [1.5, 105.9],
      [0.75, 106.7],
      [0.42, 107.7],
    ],
    white,
    8,
    P,
  );
  M.lathe(
    0,
    0,
    [
      [2.34, 105.3],
      [1.53, 105.93],
      [0.78, 106.73],
      [0.44, 107.74],
    ],
    slate,
    8,
    P,
  );
  // small shutters, red and white
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      q = 2.05 * Math.cos(P),
      f = (u, h, d) => M.at(Math.cos(a) * (q + d) - Math.sin(a) * u, h, Math.sin(a) * (q + d) + Math.cos(a) * u),
      n = add(f(0, 0, 1), f(0, 0, 0), -1);
    M.facing(
      box4(-0.34, 0.34, 103.75, 104.9).map(p => f(...p, 0.04)),
      n,
      dark,
    );
    for (const s of [-1, 1]) {
      M.facing([f(s * 0.34, 103.75, 0.06), f(s * 0.66, 103.75, 0.1), f(s * 0.66, 104.9, 0.1)], n, red);
      M.facing([f(s * 0.34, 103.75, 0.06), f(s * 0.66, 104.9, 0.1), f(s * 0.34, 104.9, 0.06)], n, white);
    }
    if (i % 2) continue;
    // dormers in the slates
    const m = M.at(Math.cos(a) * 4.2, 99.4, Math.sin(a) * 4.2),
      o = M.at(Math.cos(a) * 5.0, 99.4, Math.sin(a) * 5.0);
    M.bar(m, o, 0.8, 0.9, slate, [0, 1, 0], true);
    M.bar(
      add(m, [0, 0.05, 0]),
      add(o, [0, 0.05, 0], 1).map((v, j) => v + (o[j] - m[j]) * 0.02),
      0.5,
      0.55,
      white,
      [0, 1, 0],
      true,
    );
  }
  const ball = (h, r, m) =>
    M.lathe(
      0,
      0,
      Array.from({ length: 7 }, (_, i) => [Math.sin((i / 6) * Math.PI) * r, h - Math.cos((i / 6) * Math.PI) * r]),
      m,
      10,
    );
  ball(108.05, 0.42, gold);
  // the cross, with curls of iron, and on top Saint Martin as a weathervane
  const f = (u, h) => M.at(u, h, 0);
  M.bar(f(0, 108.4), f(0, 112), 0.13, 0.13, iron, null, true);
  M.bar(f(-1.05, 110.3), f(1.05, 110.3), 0.12, 0.12, iron, [0, 1, 0], true);
  f.n = M.sideways(1, 0);
  const g = Object.assign((u, h) => M.at(u, h, 0), { n: f.n });
  M.ring(g, 0, 110.3, 0.5, 12, 0.07, 0.08, 0, iron);
  for (const [u, h] of [
    [-1.05, 110.3],
    [1.05, 110.3],
    [0, 111.3],
    [0, 109.1],
  ])
    M.ring(g, u, h, 0.2, 7, 0.06, 0.07, 0, iron);
  for (const k of [1, -1])
    M.facing(
      [
        [-0.75, 112.05],
        [0.5, 112.0],
        [0.75, 112.35],
        [0.3, 112.3],
        [0.1, 112.75],
        [-0.1, 112.35],
        [-0.45, 112.4],
      ].map(p => f(...p)),
      f.n.map(v => v * k),
      gold,
    );
}

const T = [0.34, 0.285, 0.215],
  P = [0.4, 0.37, 0.31],
  N = [0.13, 0.11, 0.09];
/** The tower from afar: [half width below, above, height from, to, number of sides, colour]. */
export const DOM_FAR = [
  [R1, R1, -1, H1, 4, T],
  [R1 + 0.4, R1 + 0.4, H1 - 0.6, H1 + 0.4, 4, P],
  [R1 - 0.2, R1 - 0.3, H1 + 0.4, H1 + 3.2, 4, [0.27, 0.24, 0.19]],
  [R2, R2, H1, H2, 4, [0.3, 0.25, 0.185]],
  [R2 + 0.5, R2 + 0.5, H2 - 0.6, H2 + 0.3, 4, P],
  [R2 + 0.3, R2, H2 + 0.3, H2 + 4, 4, [0.25, 0.21, 0.16]],
  [6.3, 6.3, H2, H3, 8, [0.27, 0.245, 0.2]],
  [6.5, 6.3, H3, H3 + 1.7, 8, P],
  [6, 2.4, H3 + 0.5, 103.4, 8, [0.12, 0.13, 0.145]],
  [2.2, 2.2, 103.4, 105.2, 8, [0.5, 0.48, 0.45]],
  [2.2, 0.3, 105.2, 108, 8, [0.12, 0.13, 0.145]],
  [0.14, 0.14, 108, 112, 4, N],
];
/** Dark openings on the far tower, on every side: [stage half width, sides, x, width, from, to]. */
export const DOM_DARK = [
  [R1, 4, -5.3, 2.2, 24, 36],
  [R1, 4, 0, 4, 24, 36.5],
  [R1, 4, 5.3, 2.2, 24, 36],
  [R1, 4, 0, 4, 0, 9],
  [R2, 4, -5.15, 2.4, 42.5, 65],
  [R2, 4, 0, 3.9, 42.5, 65],
  [R2, 4, 5.15, 2.4, 42.5, 65],
  [6.3, 8, 0, 3, 75, 92.5],
];
