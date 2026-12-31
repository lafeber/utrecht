// Buildings that deserve better than the blocks 3DBAG has for them. Proportions after public descriptions and drawings of the
// medieval tower; not measured, so details are off by some decimetres.
import earcut from 'earcut';
import { DOM } from '../../src/world/landmarks.js';
import { newell } from '../../src/world/worker/buildings.js';

export const DOMKERK = '0344100000069167';
const STONE = [0.5, 0.46, 0.38],
  BRICK = [0.4, 0.31, 0.225],
  PALE = [0.6, 0.57, 0.49],
  LEAD = [0.2, 0.215, 0.225],
  DARK = [0.05, 0.05, 0.05],
  GOLD = [0.62, 0.42, 0.1];
// 3 is stone, 5 the brick of the tower: see render/materials/building.js
const SANDSTONE = 3,
  TOWER = 5;

/** A pointed opening, w wide, that stands on y0, springs at y1: corners from the lower left, round over the top. */
function arch(x, w, y0, y1, n = 7) {
  const out = [[x - w / 2, y0]];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (Math.PI / 3);
    out.push([x + w / 2 - w * Math.cos(a), y1 + w * Math.sin(a)]);
  }
  for (let i = n - 1; i >= 0; i--) {
    const a = (i / n) * (Math.PI / 3);
    out.push([x - w / 2 + w * Math.cos(a), y1 + w * Math.sin(a)]);
  }
  out.push([x + w / 2, y0]);
  return out;
}

/** Builds the tower. T: Trim; B: the arrays of buildings; o: middle [x, z] in the tile; y: height of the street there. */
export function domtoren(T, B, [cx, cz], y, seed) {
  const c = Math.cos(DOM.turn),
    s = Math.sin(DOM.turn),
    // from the tower's own axes (a along the south side, b to the north) to the tile
    at = (a, h, b) => [cx + a * c - b * s, y + h, cz - (a * s + b * c)];
  const shape = (rings, col, st) => {
    const n = newell(rings[0]);
    if (!n) return;
    const l = Math.hypot(n[0], n[2]),
      u = l < 0.05 ? [1, 0, 0] : [n[2] / l, 0, -n[0] / l],
      v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]],
      P = rings.flat(),
      co = P.flatMap(p => [p[0] * u[0] + p[2] * u[2], p[0] * v[0] + p[1] * v[1] + p[2] * v[2]]),
      holes = [];
    let k = 0;
    for (const r of rings.slice(0, -1)) holes.push((k += r.length));
    const ix = earcut(co, holes.length ? holes : null);
    for (let i = 0; i < ix.length; i += 3) {
      let [a, b, d] = [ix[i], ix[i + 1], ix[i + 2]];
      if (
        (co[2 * b] - co[2 * a]) * (co[2 * d + 1] - co[2 * a + 1]) -
          (co[2 * b + 1] - co[2 * a + 1]) * (co[2 * d] - co[2 * a]) <
        0
      )
        [b, d] = [d, b];
      for (const q of [a, b, d]) {
        B.pos.push(...P[q]);
        B.nor.push(...n);
        B.col.push(...col);
        B.uv.push(co[2 * q], l < 0.05 ? co[2 * q + 1] : P[q][1] - y);
        B.par.push(1, 0, seed, st);
      }
    }
  };
  /** A side of a stage. f(u, h, d): u along it, h up, d outwards. */
  const side = (k, r) => {
    const a = k * (Math.PI / 2),
      C = Math.round(Math.cos(a)),
      S = Math.round(Math.sin(a));
    return (u, h, d) => {
      const p = u,
        q = -(r + d);
      return at(p * C - q * S, h, p * S + q * C);
    };
  };
  const poly = (f, pts, d = 0) => pts.map(([u, h]) => f(u, h, d));
  /** A wall with pointed niches; in the back of each stand louvres or glass, and mullions with tracery in front. */
  const wall = (f, w, h0, h1, niches, col, st, deep) => {
    shape(
      [
        poly(f, [
          [-w, h0],
          [w, h0],
          [w, h1],
          [-w, h1],
        ]),
        ...niches.map(n => poly(f, n.ring).reverse()),
      ],
      col,
      st,
    );
    for (const { ring, x, width, h0: a, spring, open, blind } of niches) {
      // the passage: one side draws the whole vault, the other only its mouth
      if (open === 0) continue;
      const D = open || deep;
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        if (open && p[1] == a && q[1] == a) return; // the street itself is the floor
        shape([[f(...p, 0), f(...p, -D), f(...q, -D), f(...q, 0)]], open ? BRICK : PALE, open ? TOWER : SANDSTONE);
      });
      if (open) continue;
      T.face(poly(f, ring, -deep + 0.02).reverse(), blind ? col.map(v => v * 0.75) : DARK);
      if (!blind)
        for (let h = a + 0.5; h < spring; h += 0.55)
          T.box(
            f(-width / 2 + x, h, -deep + 0.05),
            sub(f(width / 2 + x, h, 0), f(-width / 2 + x, h, 0)),
            [0, 0.07, 0],
            scale(sub(f(0, 0, 1), f(0, 0, 0)), 0.28),
            [0.13, 0.12, 0.11],
          );
      const m = width > 2.2 ? [-1 / 6, 1 / 6] : [0],
        up = spring + width * 0.42;
      for (const q of m)
        T.bar(f(x + q * width, a, -deep * 0.45), f(x + q * width + 0.001, up, -deep * 0.45), 0.2, 0.26, PALE);
      for (const h of [a + (spring - a) * 0.5, spring])
        T.bar(f(x - width / 2, h, -deep * 0.45), f(x + width / 2, h, -deep * 0.45), 0.2, 0.18, PALE);
      ringOf(f, x, spring + width * 0.36, width * 0.19, -deep * 0.45);
    }
  };
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    scale = (a, k) => a.map(v => v * k);
  const ringOf = (f, x, h, r, d) => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.2832,
        b = ((i + 1) / 10) * 6.2832;
      T.bar(
        f(x + Math.cos(a) * r, h + Math.sin(a) * r, d),
        f(x + Math.cos(b) * r, h + Math.sin(b) * r, d),
        0.16,
        0.2,
        PALE,
      );
    }
  };
  const niche = (x, width, h0, spring, more) => ({ ring: arch(x, width, h0, spring), x, width, h0, spring, ...more });
  /** An upright block between two corners in the tower's own axes, with a sloping top of `cap`. */
  const block = (a0, b0, a1, b1, h0, h1, col, st) => {
    const p = [
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ];
    for (let i = 0; i < 4; i++) {
      const [q, r] = [p[i], p[(i + 1) % 4]];
      shape([[at(q[0], h0, q[1]), at(r[0], h0, r[1]), at(r[0], h1, r[1]), at(q[0], h1, q[1])]], col, st);
    }
    shape([p.map(([a, b]) => at(a, h1, b))], col, st);
  };
  /** A slender spire with knobs, on a small shaft. */
  const pinnacle = (a, b, h, w, tall) => {
    block(a - w, b - w, a + w, b + w, h, h + tall * 0.4, PALE, SANDSTONE);
    const tip = at(a, h + tall, b),
      k = w * 1.25,
      base = [
        [a - k, b - k],
        [a + k, b - k],
        [a + k, b + k],
        [a - k, b + k],
      ].map(([p, q]) => at(p, h + tall * 0.4, q));
    base.forEach((p, i) => T.face([p, base[(i + 1) % 4], tip], scale(PALE, 0.85)));
  };
  /** A pierced parapet round a square of half width r. */
  const parapet = (r, h) => {
    for (let k = 0; k < 4; k++) {
      const f = side(k, r);
      T.bar(f(-r, h + 1.15, 0), f(r, h + 1.15, 0), 0.34, 0.16, PALE);
      T.bar(f(-r, h + 0.1, 0), f(r, h + 0.1, 0), 0.36, 0.22, PALE);
      const m = Math.round(r / 0.42);
      for (let i = -m; i <= m; i++)
        T.bar(f((i / m) * r, h + 0.2, 0), f((i / m) * r + 0.001, h + 1.1, 0), 0.13, 0.13, PALE);
      for (let i = -m; i < m; i += 1) ringOf4(f, ((i + 0.5) / m) * r, h + 0.72, 0.15);
      T.bar(f(-r - 0.25, h - 0.18, 0.1), f(r + 0.25, h - 0.18, 0.1), 0.7, 0.36, PALE);
    }
  };
  const ringOf4 = (f, x, h, r) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.2832,
        b = ((i + 1) / 4) * 6.2832;
      T.bar(
        f(x + Math.cos(a) * r, h + Math.sin(a) * r, 0),
        f(x + Math.cos(b) * r, h + Math.sin(b) * r, 0),
        0.07,
        0.07,
        PALE,
      );
    }
  };

  // --- first stage: brick, to 38 m, with the passage from east to west
  const r1 = 8.6,
    h1 = 38;
  for (let k = 0; k < 4; k++) {
    const f = side(k, r1),
      through = k % 2 == 1, // the east and west sides
      n = [-4.1, 0, 4.1].map(x => niche(x, 2.5, 21, 31));
    if (through)
      n.push(
        niche(0, 5, 0, 5.6, { open: k == 1 ? 2 * r1 : 0 }),
        niche(-5.4, 1.6, 4, 11, { blind: true }),
        niche(5.4, 1.6, 4, 11, { blind: true }),
      );
    else n.push(...[-4.1, 0, 4.1].map(x => niche(x, 2.3, 4, 13, { blind: true })));
    n.sort((a, b) => a.x - b.x);
    wall(f, r1, -1, h1, n, BRICK, TOWER, 0.9);
    for (const h of [2.2, 18.2, h1 - 1.2])
      for (const [a, b] of h < 3 && through
        ? [
            [-r1, -2.7],
            [2.7, r1],
          ]
        : [[-r1 - 0.1, r1 + 0.1]])
        T.bar(f(a, h, 0.08), f(b, h, 0.08), 0.34, 0.4, PALE);
  }
  // buttresses on the corners, that step back on their way up
  const buttress = (r, out, w, h0, h1, steps, col, st) => {
    for (const [p, q] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      for (let i = 0; i < steps; i++) {
        const a = h0 + ((h1 - h0) * i) / steps,
          b = h0 + ((h1 - h0) * (i + 1)) / steps,
          o = r + out * (1 - i / (steps + 0.6)),
          lo = r - w;
        const [a0, a1] = [Math.min(lo * p, o * p), Math.max(lo * p, o * p)],
          [b0, b1] = [Math.min((r - 0.1) * q, (r - w) * q), Math.max((r - 0.1) * q, (r - w) * q)],
          [c0, c1] = [Math.min(lo * q, o * q), Math.max(lo * q, o * q)],
          [d0, d1] = [Math.min((r - 0.1) * p, (r - w) * p), Math.max((r - 0.1) * p, (r - w) * p)];
        block(a0, b0, a1, b1, a, b, col, st);
        block(d0, c0, d1, c1, a, b, col, st);
        T.box(
          at(a0 - 0.06, b, b0 - 0.06),
          sub(at(a1 + 0.06, 0, 0), at(a0 - 0.06, 0, 0)),
          [0, 0.22, 0],
          sub(at(0, 0, b1 + 0.06), at(0, 0, b0 - 0.06)),
          PALE,
        );
        T.box(
          at(d0 - 0.06, b, c0 - 0.06),
          sub(at(d1 + 0.06, 0, 0), at(d0 - 0.06, 0, 0)),
          [0, 0.22, 0],
          sub(at(0, 0, c1 + 0.06), at(0, 0, c0 - 0.06)),
          PALE,
        );
      }
  };
  buttress(r1, 1.1, 2.0, -1, h1 - 1, 4, BRICK, TOWER);
  shape([[at(-9.2, h1, -9.2), at(9.2, h1, -9.2), at(9.2, h1, 9.2), at(-9.2, h1, 9.2)]], STONE, SANDSTONE);
  parapet(9.2, h1);
  for (const [p, q] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    pinnacle(p * 9.1, q * 9.1, h1, 0.42, 5.2);

  // --- second stage: brick and stone, with the bells behind the louvres
  const r2 = DOM.half - 0.5,
    h2 = DOM.gallery;
  for (let k = 0; k < 4; k++) {
    const f = side(k, r2);
    wall(
      f,
      r2,
      h1,
      h2,
      [-3.35, 0, 3.35].flatMap(x => [
        niche(x, 2.15, h1 + 3, h1 + 9.5, { blind: true }),
        niche(x, 2.15, h1 + 15, h1 + 26),
      ]),
      BRICK,
      TOWER,
      0.85,
    );
    for (const h of [h1 + 13.2, h2 - 0.9]) T.bar(f(-r2 - 0.1, h, 0.08), f(r2 + 0.1, h, 0.08), 0.34, 0.4, PALE);
  }
  buttress(r2, 0.85, 1.35, h1, h2 - 1, 3, STONE, SANDSTONE);
  shape(
    [
      [
        at(-DOM.half, h2, -DOM.half),
        at(DOM.half, h2, -DOM.half),
        at(DOM.half, h2, DOM.half),
        at(-DOM.half, h2, DOM.half),
      ],
    ],
    STONE,
    SANDSTONE,
  );
  parapet(DOM.half, h2);
  for (const [p, q] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    pinnacle(p * DOM.half, q * DOM.half, h2, 0.42, 6.5);

  // --- the lantern: eight open windows between slender piers
  const h3 = 96,
    R = 5,
    corner = i => {
      const a = ((i + 0.5) * Math.PI) / 4;
      return [Math.cos(a), Math.sin(a)];
    };
  for (let i = 0; i < 8; i++) {
    const [p, q] = [corner(i), corner(i + 1)],
      half = Math.hypot(p[0] - q[0], p[1] - q[1]) / 2,
      mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
      l = Math.hypot(...mid),
      n = [mid[0] / l, mid[1] / l],
      along = [n[1], -n[0]],
      face = r => (u, h, d) => at(n[0] * (r * l + d) - along[0] * u, h, n[1] * (r * l + d) - along[1] * u),
      f = face(R),
      g = face(R - 0.95),
      w = half * R,
      win = arch(0, w * 1.28, h2 + 3.2, h2 + 19.5, 8),
      rect = [
        [-w, h2],
        [w, h2],
        [w, h3],
        [-w, h3],
      ],
      wi = half * (R - 0.95);
    shape([poly(f, rect), poly(f, win).reverse()], PALE, SANDSTONE);
    shape(
      [
        poly(g, [
          [wi, h2],
          [-wi, h2],
          [-wi, h3],
          [wi, h3],
        ]),
        poly(g, win),
      ],
      PALE.map(v => v * 0.8),
      SANDSTONE,
    );
    win.forEach((a, j) => {
      const b = win[(j + 1) % win.length];
      shape([[f(...a, 0), f(...a, -0.95 * l), f(...b, -0.95 * l), f(...b, 0)]], PALE, SANDSTONE);
    });
    // tracery in the opening
    T.bar(f(0, h2 + 3.2, -0.4), f(0.001, h2 + 21, -0.4), 0.2, 0.26, PALE);
    for (const h of [h2 + 9, h2 + 14.5, h2 + 19.4]) T.bar(f(-w * 0.64, h, -0.4), f(w * 0.64, h, -0.4), 0.2, 0.18, PALE);
    ringOf(f, 0, h2 + 21.2, 0.52, -0.4);
    // a gable over every window
    T.bar(f(-w * 0.78, h2 + 20.3, 0.12), f(0, h2 + 24.6, 0.12), 0.24, 0.28, PALE);
    T.bar(f(w * 0.78, h2 + 20.3, 0.12), f(0, h2 + 24.6, 0.12), 0.24, 0.28, PALE);
    for (const h of [h2 + 0.7, h3 - 0.4]) T.bar(f(-w, h, 0.06), f(w, h, 0.06), 0.3, 0.36, PALE);
    // the pier on the corner, and its pinnacle
    const [e0, e1] = p,
      side_ = [e1, -e0],
      pier = (r0, r1, wd, a, b) => {
        const ps = [
          [r0, -wd],
          [r1, -wd],
          [r1, wd],
          [r0, wd],
        ].map(([r, t]) => [e0 * r + side_[0] * t, e1 * r + side_[1] * t]);
        ps.reverse();
        for (let j = 0; j < 4; j++) {
          const [m, o] = [ps[j], ps[(j + 1) % 4]];
          shape([[at(m[0], a, m[1]), at(o[0], a, o[1]), at(o[0], b, o[1]), at(m[0], b, m[1])]], PALE, SANDSTONE);
        }
        shape([ps.map(([m, o]) => at(m, b, o))], PALE, SANDSTONE);
      };
    pier(R - 0.4, R + 0.95, 0.34, h2, h2 + 9);
    pier(R - 0.4, R + 0.6, 0.28, h2 + 9, h2 + 19);
    pier(R - 0.4, R + 0.32, 0.24, h2 + 19, h3);
    pinnacle(e0 * (R + 0.55), e1 * (R + 0.55), h2 + 19, 0.2, 3.4);
    pinnacle(e0 * (R + 0.1), e1 * (R + 0.1), h3, 0.24, 3.8);
    // parapet on top
    const k0 = [p[0] * (R + 0.15), p[1] * (R + 0.15)],
      k1 = [q[0] * (R + 0.15), q[1] * (R + 0.15)];
    T.bar(at(k0[0], h3 + 1, k0[1]), at(k1[0], h3 + 1, k1[1]), 0.24, 0.14, PALE);
    for (let j = 1; j < 9; j++) {
      const t = j / 9,
        a = k0[0] + (k1[0] - k0[0]) * t,
        b = k0[1] + (k1[1] - k0[1]) * t;
      T.bar(at(a, h3, b), at(a + 0.001, h3 + 1, b), 0.1, 0.1, PALE);
    }
    // floor and roof of the lantern, and the small spire
    shape([[at(0, h3, 0), at(p[0] * R, h3, p[1] * R), at(q[0] * R, h3, q[1] * R)]], STONE, SANDSTONE);
    shape([[at(0, h3 - 0.4, 0), at(q[0] * R, h3 - 0.4, q[1] * R), at(p[0] * R, h3 - 0.4, p[1] * R)]], STONE, SANDSTONE);
    const spire = [
      [3.9, h3],
      [3.5, h3 + 1.6],
      [1.7, h3 + 4.2],
      [0.75, h3 + 7],
      [0.1, h3 + 10],
    ];
    for (let j = 0; j + 1 < spire.length; j++) {
      const [a, ha] = spire[j],
        [b, hb] = spire[j + 1];
      T.face(
        [
          at(p[0] * a, ha, p[1] * a),
          at(q[0] * a, ha, q[1] * a),
          at(q[0] * b, hb, q[1] * b),
          at(p[0] * b, hb, p[1] * b),
        ],
        LEAD,
      );
    }
  }
  // the stair turret that goes on inside the lantern
  block(-0.9, -0.9, 0.9, 0.9, h2, h3 - 0.4, STONE, SANDSTONE);
  // cross and weathercock
  T.bar(at(0, h3 + 9.5, 0), at(0.001, h3 + 12.6, 0), 0.09, 0.09, GOLD);
  T.bar(at(-0.7, h3 + 11.4, 0), at(0.7, h3 + 11.4, 0), 0.08, 0.08, GOLD);
  T.bar(at(-0.45, h3 + 12.6, 0), at(0.45, h3 + 12.7, 0), 0.04, 0.4, GOLD);
}

/** The outline of the tower for the view from afar: rings [half width, height from, to] of a square, then of the lantern. */
export const DOM_FAR = [
  [9.3, -1, 38, 4],
  [7.8, 38, 70, 4],
  [5.6, 70, 96, 8],
  [2.6, 96, 101, 8],
  [0.8, 101, 107, 8],
];

/**
 * Pinnacles on the buttresses of a Gothic church, and flying buttresses from there to the wall behind.
 * walls: [ring, normal] of the narrow outer faces; roof(x, z): how high the building is at a spot.
 */
export function gothic(T, faces, roof) {
  const done = [];
  for (const { ring, n } of faces) {
    const xs = ring.map(p => p[0]),
      zs = ring.map(p => p[2]),
      top = Math.max(...ring.map(p => p[1])),
      low = Math.min(...ring.map(p => p[1])),
      w = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    if (w < 0.7 || w > 2.7 || top - low < 7) continue;
    const m = [
      (Math.max(...xs) + Math.min(...xs)) / 2 - n[0] * 0.55,
      top,
      (Math.max(...zs) + Math.min(...zs)) / 2 - n[2] * 0.55,
    ];
    if (done.some(d => Math.hypot(d[0] - m[0], d[2] - m[2]) < 2)) continue;
    // sideways there must be air on both sides: a buttress, not a jog in the wall
    const t = [-n[2], 0, n[0]];
    if ([-1, 1].some(k => (roof(m[0] + t[0] * k * (w / 2 + 0.9), m[2] + t[2] * k * (w / 2 + 0.9)) ?? -99) > top - 3))
      continue;
    done.push(m);
    const e = Math.min(0.42, w * 0.32),
      box = (h, k, H) => T.box([m[0] - k, h, m[2] - k], [2 * k, 0, 0], [0, H, 0], [0, 0, 2 * k], STONE);
    box(top - 0.2, e, 1.7);
    const tip = [m[0], top + 4.6, m[2]],
      b = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([i, j]) => [m[0] + i * e * 1.2, top + 1.5, m[2] + j * e * 1.2]);
    b.forEach((p, i) =>
      T.face(
        [p, b[(i + 1) % 4], tip],
        STONE.map(v => v * 0.85),
      ),
    );
    for (let d = 2.5; d < 10; d += 0.5) {
      const h = roof(m[0] - n[0] * d, m[2] - n[2] * d);
      if (h == null || h < top + 5) continue;
      // two flyers, bent like a quarter of an arch
      for (const rise of [Math.min(h - top - 1, 5), Math.min(h - top - 0.6, 10)].filter(
        (v, i, a) => !i || v > a[0] + 2.5,
      )) {
        let p = null;
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * 1.35,
            q = [
              m[0] - n[0] * d * (i / 6),
              top - 0.6 + (rise * Math.sin(a)) / Math.sin(1.35),
              m[2] - n[2] * d * (i / 6),
            ];
          if (p) T.bar(p, q, 0.42, 0.6, STONE);
          p = q;
        }
      }
      break;
    }
  }
}
