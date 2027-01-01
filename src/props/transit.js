// Buses, trams and trains to ride in: a shell with real windows, doors that slide, seats and poles. Colours after the ones
// that run in Utrecht, but no logos and no exact types. All look towards -z; the doors on the right are on +x.
import * as THREE from 'three';

const lin = hex => new THREE.Color(hex).toArray(),
  GLASS_GAP = 0.02;
/** What a corner belongs to, in aDoor.z: 1 a headlight, 2 a tail light, 3 a light inside, 4 what is lit by it. */
const LAMP = { head: 1, tail: 2, inside: 3, room: 4 };

class Shell {
  constructor() {
    this.body = { p: [], n: [], c: [], d: [] };
    this.glass = { p: [], n: [], d: [] };
    this.tag = [0, 0, 0];
  }
  /** Four corners in order; n: the way it looks, or one normal for each corner. */
  quad(ps, n, hex, d = this.tag, glass = false) {
    const own = Array.isArray(n[0]),
      avg = own ? n.reduce((a, b) => a.map((v, i) => v + b[i]), [0, 0, 0]) : n,
      [a, b, c] = ps,
      u = b.map((v, i) => v - a[i]),
      v = c.map((v, i) => v - a[i]),
      g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      ok = g[0] * avg[0] + g[1] * avg[1] + g[2] * avg[2] >= 0,
      ix = ps.length == 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3],
      to = glass ? this.glass : this.body,
      col = glass ? null : lin(hex);
    for (const k of ok ? ix : [...ix].reverse()) {
      to.p.push(...ps[k]);
      to.n.push(...(own ? n[k] : n));
      to.d.push(...d);
      if (col) to.c.push(...col);
    }
  }
  box(w, h, l, hex, x, y, z, d, skip = '') {
    const [X0, X1, Y0, Y1, Z0, Z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - l / 2, z + l / 2];
    const q = (k, ps, n) => skip.includes(k) || this.quad(ps, n, hex, d);
    q(
      'r',
      [
        [X1, Y0, Z0],
        [X1, Y1, Z0],
        [X1, Y1, Z1],
        [X1, Y0, Z1],
      ],
      [1, 0, 0],
    );
    q(
      'l',
      [
        [X0, Y0, Z0],
        [X0, Y1, Z0],
        [X0, Y1, Z1],
        [X0, Y0, Z1],
      ],
      [-1, 0, 0],
    );
    q(
      't',
      [
        [X0, Y1, Z0],
        [X1, Y1, Z0],
        [X1, Y1, Z1],
        [X0, Y1, Z1],
      ],
      [0, 1, 0],
    );
    q(
      'b',
      [
        [X0, Y0, Z0],
        [X1, Y0, Z0],
        [X1, Y0, Z1],
        [X0, Y0, Z1],
      ],
      [0, -1, 0],
    );
    q(
      'f',
      [
        [X0, Y0, Z0],
        [X1, Y0, Z0],
        [X1, Y1, Z0],
        [X0, Y1, Z0],
      ],
      [0, 0, -1],
    );
    q(
      'k',
      [
        [X0, Y0, Z1],
        [X1, Y0, Z1],
        [X1, Y1, Z1],
        [X0, Y1, Z1],
      ],
      [0, 0, 1],
    );
  }
  /** Any shape of three.js. */
  add(g, hex, d = this.tag) {
    g = g.index ? g.toNonIndexed() : g;
    const c = lin(hex),
      n = g.attributes.position.count;
    this.body.p.push(...g.attributes.position.array);
    this.body.n.push(...g.attributes.normal.array);
    for (let i = 0; i < n; i++) {
      this.body.c.push(...c);
      this.body.d.push(...d);
    }
  }
  pole(x, y0, y1, z, hex = 0xe8b418) {
    this.add(new THREE.CylinderGeometry(0.018, 0.018, y1 - y0, 6, 1, true).translate(x, (y0 + y1) / 2, z), hex);
  }
  rail(x, y, z0, z1, hex = 0xe8b418) {
    this.add(
      new THREE.CylinderGeometry(0.016, 0.016, z1 - z0, 6, 1, true).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2),
      hex,
    );
  }
  wheel(x, z, r, w = 0.26, rim = 0x8d9093) {
    const s = Math.sign(x);
    this.add(new THREE.CylinderGeometry(r, r, w, 20).rotateZ(Math.PI / 2).translate(x, r, z), 0x0b0b0b);
    this.add(
      new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.02, 16)
        .rotateZ(Math.PI / 2)
        .translate(x + s * (w / 2 + 0.005), r, z),
      rim,
    );
    this.add(
      new THREE.CylinderGeometry(r * 0.2, r * 0.26, 0.06, 10)
        .rotateZ(Math.PI / 2)
        .translate(x + s * (w / 2 + 0.02), r, z),
      0x55585a,
    );
  }
  build() {
    const make = ({ p, n, c, d }) => {
      const g = new THREE.BufferGeometry(),
        set = (k, a, m) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), m));
      set('position', p, 3);
      set('normal', n, 3);
      if (c) set('color', c, 3);
      set('aDoor', d, 3);
      return g;
    };
    return { body: make(this.body), glass: make(this.glass) };
  }
}

/** One seat on the floor at y; dir -1 looks ahead, 1 looks back. */
function seat(S, x, y, z, dir, hex) {
  S.box(0.43, 0.09, 0.42, hex, x, y + 0.44, z, undefined, 'b');
  S.box(0.43, 0.62, 0.08, hex, x, y + 0.78, z - dir * 0.21, undefined, 'b');
  S.box(0.3, 0.16, 0.07, 0x2b2e33, x, y + 1.14, z - dir * 0.215, undefined, 'b');
  S.box(0.06, 0.4, 0.3, 0x3a3d40, x, y + 0.2, z, undefined, 'tb');
}

/**
 * A part of a vehicle. long, wide, high: metres; floor: of the room one can walk in; skirt: where the side begins.
 * paint(y, z, side): colour of the outside. windows: [from, to] heights, one or two rows. doors: [{ z, w, side }], side 1
 * right, -1 left, 0 both. front/back: { lean(y), round, sharp, face(y, t), lamps } or null for an open end with a gangway.
 */
function part(o) {
  const S = new Shell(),
    h = o.long / 2,
    w = o.wide / 2,
    top = o.high,
    seats = [],
    DT = o.doorTop ?? o.floor + 2.05,
    hips = o.hips ?? 0.34;
  // the cross-section, from the skirt to the middle of the roof
  const ys = [o.skirt + 0.1, o.floor, DT, ...o.windows.flat(), ...(o.lines ?? [])].filter(
      y => y > o.skirt + 0.09 && y < top - hips - 0.05,
    ),
    prof = [
      [w - 0.05, o.skirt],
      ...[...new Set(ys.map(y => Math.round(y * 1000) / 1000))].sort((a, b) => a - b).map(y => [w, y]),
      [w - 0.015, top - hips],
      [w - 0.07, top - hips * 0.55],
      [w - 0.2, top - hips * 0.2],
      [w - 0.5, top - 0.02],
      [0, top],
    ],
    up = prof.map((_, i) => {
      // normals of the cross-section, smooth over the curve of the roof
      const a = prof[Math.max(0, i - 1)],
        b = prof[Math.min(prof.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    });
  const ends = [
    [-1, o.front],
    [1, o.back],
  ];
  /** Where the side begins at height y, at the front (-1) or the back (1). */
  const start = (k, y) => {
    const e = k < 0 ? o.front : o.back;
    return k * (h - (e ? e.lean(y) + e.round : 0));
  };
  const isWin = y => o.windows.some(([a, b]) => y > a && y < b);
  // --- sides
  for (const s of [-1, 1]) {
    const mine = o.doors.filter(d => !d.side || d.side == s),
      cols = [];
    const gap = o.pillar ?? 0.1,
      size = o.bay ?? 1.5,
      stops = [...mine].sort((a, b) => a.z - b.z).map(d => [d.z - d.w / 2, d.z + d.w / 2]),
      z0 = -h + (o.blind?.[0] ?? 0.5),
      z1 = h - (o.blind?.[1] ?? 0.5),
      fill = (a, b) => {
        if (b - a < 0.35) return cols.push([a, b, 'wall']);
        const n = Math.max(1, Math.round((b - a) / size)),
          l = (b - a) / n;
        for (let i = 0; i < n; i++) {
          cols.push([a + i * l, a + i * l + gap / 2, 'post']);
          cols.push([a + i * l + gap / 2, a + (i + 1) * l - gap / 2, 'win']);
          cols.push([a + (i + 1) * l - gap / 2, a + (i + 1) * l, 'post']);
        }
      };
    let z = z0;
    for (const [a, b] of stops) {
      fill(z, a);
      cols.push([a, b, 'door']);
      z = b;
    }
    fill(z, z1);
    cols.unshift([null, z0, 'wall']);
    cols.push([z1, null, 'wall']);
    for (const [a, b, kind] of cols)
      for (let i = 0; i + 1 < prof.length; i++) {
        const [x0, y0] = prof[i],
          [x1, y1] = prof[i + 1],
          ym = (y0 + y1) / 2,
          A = y => a ?? start(-1, y),
          B = y => b ?? start(1, y),
          n0 = [s * up[i][0], up[i][1], 0],
          n1 = [s * up[i + 1][0], up[i + 1][1], 0],
          flat = i < prof.length - 6,
          ps = [
            [s * x0, y0, A(y0)],
            [s * x0, y0, B(y0)],
            [s * x1, y1, B(y1)],
            [s * x1, y1, A(y1)],
          ],
          zm = (A(ym) + B(ym)) / 2;
        if (kind == 'door' && ym > o.floor - 0.01 && ym < DT) continue;
        if (kind == 'win' && isWin(ym)) {
          S.quad(
            ps.map(([x, y, z]) => [x - s * GLASS_GAP, y, z]),
            [s, 0, 0],
            0,
            undefined,
            true,
          );
          continue;
        }
        const dark = kind == 'post' && isWin(ym) && !o.posts;
        S.quad(ps, flat ? [s, 0, 0] : [n0, n0, n1, n1], dark ? 0x101315 : o.paint(ym, zm, s));
        // the lining inside
        if (ym > o.floor && ym < top - hips)
          S.quad(
            ps.map(([x, y, z]) => [x - s * 0.06, y, z]),
            [-s, 0, 0],
            isWin(ym) ? 0x9a9d9c : (o.lining ?? 0xc9ccc9),
            [0, 0, LAMP.room],
          );
      }
    for (const d of mine) door(S, o, d, s, w, DT);
  }
  // --- front and back
  for (const [k, e] of ends) {
    if (e) nose(S, o, e, k, prof, h);
    else {
      // flat, with a way through
      const W = 0.55,
        H = o.floor + 2;
      for (let i = 0; i + 1 < prof.length; i++) {
        const [x0, y0] = prof[i],
          [x1, y1] = prof[i + 1],
          ym = (y0 + y1) / 2,
          hole = ym > o.floor && ym < H;
        for (const s of [-1, 1])
          S.quad(
            [
              [s * (hole ? W : 0), y0, k * h],
              [s * x0, y0, k * h],
              [s * x1, y1, k * h],
              [s * (hole ? W : 0), y1, k * h],
            ],
            [0, 0, k],
            0x23262a,
          );
      }
    }
  }
  // --- inside
  S.tag = [0, 0, LAMP.room];
  const a = start(-1, o.floor + 1) + 0.15,
    b = start(1, o.floor + 1) - 0.15,
    l = b - a,
    m = (a + b) / 2,
    ceil = o.ceil ?? top - hips * 0.55;
  S.box(o.wide - 0.1, 0.04, l, o.carpet ?? 0x4a4d52, 0, o.floor - 0.02, m, undefined, 'rlfk');
  S.quad(
    [
      [-w + 0.1, ceil, a],
      [w - 0.1, ceil, a],
      [w - 0.1, ceil, b],
      [-w + 0.1, ceil, b],
    ],
    [0, -1, 0],
    0xd8dad6,
  );
  for (const s of [-1, 1])
    S.quad(
      [
        [s * 0.42, ceil - 0.01, a + 0.3],
        [s * 0.56, ceil - 0.01, a + 0.3],
        [s * 0.56, ceil - 0.01, b - 0.3],
        [s * 0.42, ceil - 0.01, b - 0.3],
      ],
      [0, -1, 0],
      0xffffff,
      [0, 0, LAMP.inside],
    );
  if (o.cab) {
    // a wall behind the driver, with a window in it
    const z = -h + o.cab,
      y = o.floor;
    for (const s of [-1, 1]) S.box(w - 0.5, 1.05, 0.05, 0x3d4246, s * (w / 2 + 0.22), y + 0.52, z);
    S.box(o.wide - 0.15, 0.3, 0.05, 0x3d4246, 0, ceil - 0.16, z);
    S.box(1.3, 0.35, 0.45, 0x1c1f22, o.cabSide ?? -0.45, y + 0.8, z - o.cab * 0.5 - 0.35);
    seat(S, o.cabSide ?? -0.45, y, z - 0.45, -1, 0x22262b);
  }
  // seats in rows of two and two, with room at the doors
  const near = (z, r) => o.doors.some(d => Math.abs(d.z - z) < d.w / 2 + r);
  for (let z = a + (o.cab ?? 0) + 0.75, i = 0; z < b - 0.5; z += o.pitch ?? 0.82, i++) {
    if (near(z, 0.45)) continue;
    const dir = o.facing && i % 2 ? 1 : -1;
    for (const s of [-1, 1])
      for (const x of o.single && s == o.single ? [w - 0.33] : [w - 0.33, w - 0.79]) {
        seat(S, s * x, o.floor, z, dir, o.seat ?? 0x27406b);
        seats.push([s * x, z, dir]);
      }
  }
  for (const d of o.doors)
    for (const s of [-1, 1])
      for (const e of [-1, 1]) {
        S.pole(s * (w - 0.5), o.floor, ceil, d.z + e * (d.w / 2 + 0.12));
        if (e > 0) S.pole(s * 0.32, o.floor, ceil, d.z);
      }
  if (!o.bare) for (const s of [-1, 1]) S.rail(s * 0.42, ceil - 0.22, a + (o.cab ?? 0) + 0.3, b - 0.3);
  S.tag = [0, 0, 0];
  o.extra?.(S);
  return {
    ...S.build(),
    seats,
    floor: o.floor,
    room: [a + (o.cab ?? 0) + 0.2, b - 0.1],
    doors: o.doors,
    long: o.long,
    wide: o.wide,
    high: o.high,
    signs: o.signs ?? [],
    pivot: o.pivot ?? o.long * 0.36,
    driver: o.cab ? [o.cabSide ?? -0.45, -h + o.cab - 0.45] : null,
  };
}
/** Two leaves that slide apart along the side. */
function door(S, o, d, s, w, DT) {
  const x = s * (w + 0.012),
    y0 = o.floor - 0.02,
    y1 = DT - 0.02,
    hex = o.doorPaint ?? 0x22272b,
    half = d.w / 2;
  for (const k of [-1, 1]) {
    const e = d.w > 0.95 ? k : 1;
    if (d.w <= 0.95 && k < 0) continue;
    const z0 = d.w > 0.95 ? (k < 0 ? d.z - half : d.z + 0.01) : d.z - half,
      z1 = d.w > 0.95 ? (k < 0 ? d.z - 0.01 : d.z + half) : d.z + half,
      m = [e * (z1 - z0) * 0.96, s, 0],
      f = 0.07,
      face = (za, zb, ya, yb, col, glass) => {
        const ps = X => [
          [X, ya, za],
          [X, ya, zb],
          [X, yb, zb],
          [X, yb, za],
        ];
        if (glass) S.quad(ps(x - s * 0.015), [s, 0, 0], 0, m, true);
        else {
          S.quad(ps(x), [s, 0, 0], col, m);
          S.quad(ps(x - s * 0.045), [-s, 0, 0], 0x6d7174, m);
        }
      },
      g0 = y0 + 0.32;
    face(z0, z1, y0, g0, hex);
    face(z0, z0 + f, g0, y1, hex);
    face(z1 - f, z1, g0, y1, hex);
    face(z0 + f, z1 - f, y1 - 0.09, y1, hex);
    face(z0 + f, z1 - f, g0, y1 - 0.09, 0, true);
  }
  // the sill, and the edge of the opening
  S.box(0.16, 0.05, d.w, 0xc7a31e, s * (w - 0.07), o.floor, d.z);
  for (const k of [-1, 1]) S.box(0.07, y1 - y0, 0.03, 0x15181a, s * (w - 0.035), (y0 + y1) / 2, d.z + k * half);
}
/** A rounded end. t runs from 0 in the middle to 1 at the side. */
function nose(S, o, e, k, prof, h) {
  const J = 9,
    q = 2 / (e.sharp ?? 3),
    at = (i, j) => {
      const [x, y] = prof[Math.max(0, Math.min(prof.length - 1, i))],
        a = (Math.max(0, Math.min(J, j)) / J) * (Math.PI / 2);
      return [x * Math.sin(a) ** q, y, k * (h - e.lean(y) - e.round * (1 - Math.cos(a) ** q))];
    },
    normal = (i, j) => {
      const a = at(i - 1, j),
        b = at(i + 1, j),
        c = at(i, Math.max(0, j - 1)),
        d = at(i, Math.min(J, j + 1)),
        u = b.map((v, n) => v - a[n]),
        v = d.map((v, n) => v - c[n]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...n);
      if (l < 1e-9) return [0, 0.3, k];
      const r = (n[2] * k < 0 || (Math.abs(n[2]) < 1e-3 && n[0] < 0) ? -1 : 1) / l;
      return n.map(v => v * r);
    };
  for (let i = 0; i + 1 < prof.length; i++)
    for (let j = 0; j < J; j++) {
      const c = [
          [i, j],
          [i, j + 1],
          [i + 1, j + 1],
          [i + 1, j],
        ],
        ps = c.map(p => at(...p)),
        ns = c.map(p => normal(...p)),
        ym = (prof[i][1] + prof[i + 1][1]) / 2,
        f = e.face(ym, (j + 0.5) / J);
      for (const s of [1, -1]) {
        const mir = v => [v[0] * s, v[1], v[2]];
        if (f == 'glass') S.quad(ps.map(mir), ns.map(mir), 0, undefined, true);
        else S.quad(ps.map(mir), ns.map(mir), f);
      }
    }
  for (const { y, x, w, h: H, kind, hex } of e.lamps ?? []) {
    // lamps lie on the skin: look up how far back it is at each corner
    const skin = (x, y) => {
        const i = Math.max(
            1,
            prof.findIndex(p => p[1] >= y),
          ),
          [a, b] = [prof[i - 1], prof[i]],
          wide = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]),
          c = Math.min(1, Math.abs(x) / wide) ** (1 / q);
        return h - e.lean(y) - e.round * (1 - Math.sqrt(1 - c * c) ** q);
      },
      bump = (x, y, o) => [x + o * 0.5, y, k * (skin(x, y) + o)],
      box4 = o => [
        bump(x - w / 2, y - H / 2, o),
        bump(x + w / 2, y - H / 2, o),
        bump(x + w / 2, y + H / 2, o),
        bump(x - w / 2, y + H / 2, o),
      ],
      rim = [0.02, 0.02].map((_, i) => box4(i ? 0.018 : 0.012));
    for (const s of x < 0.1 ? [1] : [1, -1]) {
      const mir = v => [v[0] * s, v[1], v[2]],
        grow = rim[0].map(([X, Y, Z], i) => [X + (i % 3 ? 0.03 : -0.03), Y + (i > 1 ? 0.03 : -0.03), Z]);
      S.quad(grow.map(mir), [0, 0, k], 0x0a0b0c);
      S.quad(rim[1].map(mir), [0, 0, k], hex ?? 0xffffff, [0, 0, kind]);
    }
  }
}

// --- the fleet
const YELLOW = 0xf0b800,
  BLUE = 0x12358f,
  WHITE = 0xe9ebea,
  DARK = 0x15191c,
  GREY = 0x3a3f44,
  PALE = 0xf7f7f2;
const flat =
    (v = 0) =>
    () =>
      v,
  /** 0 below a, up to d above b. */
  slope = (a, b, d) => y => (y <= a ? 0 : y >= b ? d : ((y - a) / (b - a)) * d);

const busPaint = (y, z) => (y < 0.62 ? GREY : y > 2.5 ? WHITE : z < -3.6 || z > 4.6 ? YELLOW : WHITE),
  busNose = {
    lean: y => 0.02 + Math.max(0, y - 1.1) * 0.06 + Math.max(0, y - 2.7) * 0.25,
    round: 0.32,
    sharp: 4.2,
    face: (y, t) =>
      y > 1.05 && y < 2.52 && t < 0.93 ? 'glass' : y > 2.5 && y < 2.9 && t < 0.9 ? DARK : y < 0.55 ? GREY : YELLOW,
    lamps: [
      { y: 0.72, x: 0.92, w: 0.34, h: 0.15, kind: LAMP.head },
      { y: 0.5, x: 0.75, w: 0.2, h: 0.08, kind: LAMP.head },
    ],
  },
  busTail = {
    lean: flat(0.02),
    round: 0.16,
    sharp: 5,
    face: (y, t) => (y > 1.75 && y < 2.5 && t < 0.8 ? DARK : y < 0.6 ? GREY : YELLOW),
    lamps: [
      { y: 1.15, x: 1.08, w: 0.16, h: 0.42, kind: LAMP.tail, hex: 0xff1508 },
      { y: 2.7, x: 0.5, w: 0.4, h: 0.05, kind: LAMP.tail, hex: 0xff1508 },
    ],
  },
  busBase = {
    wide: 2.55,
    high: 3.05,
    floor: 0.38,
    skirt: 0.24,
    windows: [[1.1, 2.4]],
    lines: [0.62, 2.52],
    seat: 0x2b4a7c,
    single: 0,
    bay: 1.55,
    cab: 1.55,
    blind: [0.62, 0.45],
  };
const wheels = (zs, x, r) => S =>
    zs.forEach(z => {
      for (const s of [-1, 1]) {
        // a dark arch round the wheel
        S.add(
          new THREE.CircleGeometry(r + 0.1, 18, 0, Math.PI).rotateY((s * Math.PI) / 2).translate(s * (x + 0.006), r, z),
          0x0c0d0e,
        );
        S.box(0.01, r, 2 * r + 0.2, 0x0c0d0e, s * (x + 0.002), r * 0.72, z);
        S.wheel(s * (x - 0.1), z, r);
      }
    }),
  mirrors = S => {
    for (const s of [-1, 1]) {
      S.box(0.06, 0.06, 0.42, 0x111315, s * 1.24, 2.5, -6.1);
      S.box(0.2, 0.42, 0.12, 0x111315, s * 1.32, 2.2, -6.28);
    }
  },
  roofKit =
    (...list) =>
    S =>
      list.forEach(([z, l, w = 1.7, h = 0.26, y = 3.05]) => {
        S.box(w, h, l, 0xbfc4c4, 0, y + h / 2 - 0.03, z, undefined, 'b');
        S.box(w - 0.3, 0.03, l - 0.4, 0x7e8486, 0, y + h - 0.02, z, undefined, 'b');
      }),
  all =
    (...fs) =>
    S =>
      fs.forEach(f => f(S));

const MODELS = {
  bus: () =>
    part({
      ...busBase,
      long: 12,
      paint: busPaint,
      doors: [
        { z: -5.0, w: 1.2, side: 1 },
        { z: 0.3, w: 1.25, side: 1 },
        { z: 3.9, w: 1.25, side: 1 },
      ],
      front: busNose,
      back: busTail,
      signs: [
        ['to', 0, 2.72, -6.02, 0, 1.75, 0.24],
        ['to', 1.292, 2.66, -3.2, -Math.PI / 2, 1.4, 0.2],
        ['to', 0, 2.3, 6.02, Math.PI, 1.3, 0.2],
      ],
      pivot: 3,
      extra: all(wheels([-3.1, 2.75], 1.275, 0.48), mirrors, roofKit([-2, 2.6], [2.9, 3.4])),
    }),
  bend: () =>
    part({
      ...busBase,
      long: 10.6,
      paint: (y, z) => (y < 0.62 ? GREY : y > 2.5 ? WHITE : z < -3 ? YELLOW : WHITE),
      doors: [
        { z: -4.3, w: 1.2, side: 1 },
        { z: 0.9, w: 1.25, side: 1 },
      ],
      front: { ...busNose },
      back: null,
      signs: [
        ['to', 0, 2.72, -5.32, 0, 1.75, 0.24],
        ['to', 1.292, 2.66, -2.4, -Math.PI / 2, 1.4, 0.2],
      ],
      pivot: 2.9,
      extra: all(
        wheels([-2.5, 3.4], 1.275, 0.48),
        S => {
          for (const s of [-1, 1]) {
            S.box(0.06, 0.06, 0.42, 0x111315, s * 1.24, 2.5, -5.4);
            S.box(0.2, 0.42, 0.12, 0x111315, s * 1.32, 2.2, -5.58);
          }
        },
        roofKit([-1, 3]),
      ),
    }),
  trail: () =>
    part({
      ...busBase,
      long: 6.6,
      cab: 0,
      paint: (y, z) => (y < 0.62 ? GREY : y > 2.5 ? WHITE : z > 1.6 ? YELLOW : WHITE),
      doors: [{ z: -1.2, w: 1.25, side: 1 }],
      front: null,
      back: busTail,
      signs: [['to', 0, 2.3, 3.32, Math.PI, 1.3, 0.2]],
      pivot: 1.6,
      extra: all(wheels([1.3], 1.275, 0.48), roofKit([0.6, 3])),
    }),
  tramHead: () =>
    part({
      long: 7.9,
      wide: 2.65,
      high: 3.4,
      floor: 0.36,
      skirt: 0.16,
      hips: 0.4,
      windows: [[1.05, 2.45]],
      lines: [0.7, 2.75],
      seat: 0x8c2f2a,
      bay: 1.7,
      cab: 1.9,
      cabSide: 0,
      blind: [1.9, 0.4],
      lining: 0xd6d6cf,
      paint: (y, z) =>
        y > 2.45 && y < 2.95 ? DARK : y < 0.7 ? YELLOW : z < -2.2 && y > 1.05 && y < 2.45 ? DARK : WHITE,
      doors: [{ z: 1.1, w: 1.3, side: 1 }],
      doorPaint: 0xd9a400,
      front: {
        lean: y => slope(0.9, 3.0, 0.95)(y) + Math.max(0, y - 2.6) * 0.5,
        round: 0.85,
        sharp: 2.7,
        face: (y, t) =>
          y > 1.15 && y < 2.45 && t < 0.86
            ? 'glass'
            : y > 0.98 && y < 2.95 && t < 0.95
              ? DARK
              : y < 0.62
                ? GREY
                : YELLOW,
        lamps: [
          { y: 0.84, x: 0.82, w: 0.36, h: 0.13, kind: LAMP.head },
          { y: 0.66, x: 0.98, w: 0.18, h: 0.08, kind: LAMP.tail, hex: 0xff1508 },
        ],
      },
      back: null,
      signs: [
        ['to', 0, 2.66, -3.27, 0, 1.15, 0.18, -0.42],
        ['to', 1.345, 2.68, 1.1, -Math.PI / 2, 1.2, 0.18],
      ],
      pivot: 2.2,
      extra: S => {
        roofKit([1, 4, 1.9, 0.3, 3.4])(S);
        for (const s of [-1, 1]) for (const z of [-1.2, 0]) S.wheel(s * 0.75, z - 0.2, 0.3, 0.12);
      },
    }),
  tram: () =>
    part({
      long: 7.6,
      wide: 2.65,
      high: 3.4,
      floor: 0.36,
      skirt: 0.16,
      hips: 0.4,
      windows: [[1.05, 2.45]],
      lines: [0.7, 2.75],
      seat: 0x8c2f2a,
      bay: 1.7,
      blind: [0.4, 0.4],
      lining: 0xd6d6cf,
      paint: y => (y > 2.45 && y < 2.95 ? DARK : y < 0.7 ? YELLOW : WHITE),
      doors: [{ z: 0, w: 1.3, side: 1 }],
      doorPaint: 0xd9a400,
      front: null,
      back: null,
      pivot: 2.4,
      extra: S => {
        roofKit([0, 5, 1.9, 0.3, 3.4])(S);
        for (const s of [-1, 1]) for (const z of [-0.9, 0.9]) S.wheel(s * 0.75, z, 0.3, 0.12);
        arm(S, 3.62, 5.45);
      },
    }),
  sprinter: () => sprinter(true),
  sprinterMid: () => sprinter(false),
  double: () => double(true),
  doubleMid: () => double(false),
  fast: () => fast(true),
  fastMid: () => fast(false),
};
/** The arm on the roof that takes the current from the wire. */
function arm(S, y, wire, z = 0) {
  const t = (a, b, r) => {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A),
      g = new THREE.CylinderGeometry(r, r, d.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(...A.add(B).multiplyScalar(0.5));
    S.add(g, 0x2a2d30);
  };
  const m = (y + wire) / 2;
  S.box(1.3, 0.1, 1.7, 0x6f2f22, 0, y + 0.03, z);
  t([0, y + 0.1, z + 0.7], [0, m, z - 0.75], 0.05);
  for (const s of [-1, 1]) {
    t([s * 0.1, m, z - 0.75], [s * 0.4, wire - 0.06, z + 0.25], 0.028);
  }
  S.box(1.55, 0.05, 0.1, 0x1b1d1f, 0, wire - 0.03, z + 0.2);
  S.box(1.55, 0.05, 0.1, 0x1b1d1f, 0, wire - 0.03, z + 0.42);
}
const bogie = z => S => {
  for (const s of [-1, 1]) {
    S.box(0.14, 0.34, 2.9, 0x26292c, s * 1.08, 0.55, z);
    for (const q of [-1.25, 1.25]) S.wheel(s * 0.78, z + q, 0.46, 0.13, 0x6b6e70);
    S.box(0.1, 0.4, 0.5, 0x3a3d40, s * 1.14, 0.62, z);
  }
};
const trainSill = 1.06;
function sprinter(head) {
  const long = head ? 21.6 : 19.4;
  return part({
    long,
    wide: 2.9,
    high: 4.0,
    floor: trainSill,
    skirt: 0.42,
    hips: 0.5,
    windows: [[1.95, 3.0]],
    lines: [1.5, 1.72, 3.2],
    seat: 0x23418c,
    bay: 1.9,
    cab: head ? 2.9 : 0,
    cabSide: 0,
    blind: [head ? 3.4 : 0.6, 0.6],
    facing: true,
    pitch: 0.92,
    lining: 0xd9dcda,
    paint: (y, z) =>
      y < 0.9
        ? GREY
        : head && z < -long / 2 + 4.1 - (y - 1) * 0.55
          ? y > 1.5 && y < 3.2 && z > -long / 2 + 2.9
            ? PALE
            : YELLOW
          : y < 1.5
            ? PALE
            : y > 3.2 && y < 3.5
              ? PALE
              : BLUE,
    doors: [
      { z: head ? -2.6 : -5, w: 1.35, side: 0 },
      { z: head ? 5.6 : 5, w: 1.35, side: 0 },
    ],
    doorPaint: YELLOW,
    front: head
      ? {
          lean: y => slope(1.3, 3.6, 1.35)(y) + Math.max(0, y - 3.2) * 1.1,
          round: 1.0,
          sharp: 2.8,
          face: (y, t) =>
            y > 1.95 && y < 3.2 && t < 0.8 ? 'glass' : y > 1.5 && y < 3.45 && t < 0.88 ? DARK : y < 0.9 ? GREY : YELLOW,
          lamps: [
            { y: 1.34, x: 0.88, w: 0.34, h: 0.16, kind: LAMP.head },
            { y: 1.14, x: 0.94, w: 0.22, h: 0.09, kind: LAMP.tail, hex: 0xff1508 },
            { y: 3.5, x: 0, w: 0.2, h: 0.1, kind: LAMP.head },
          ],
        }
      : null,
    back: null,
    signs: head
      ? [
          ['to', 0, 3.3, -long / 2 + 1.14, 0, 1.2, 0.19, -0.5],
          ['to', 1.47, 2.82, 7.4, -Math.PI / 2, 1.3, 0.19],
        ]
      : [['to', 1.47, 2.82, -2.9, -Math.PI / 2, 1.3, 0.19]],
    pivot: long * 0.36,
    extra: all(bogie(-long / 2 + 3.6), bogie(long / 2 - 3.2), roofKit([head ? 1.5 : 0, 7, 2.1, 0.32, 3.98]), S => {
      S.box(2.5, 0.5, long - 11.5, 0x2a2e31, 0, 0.62, 0.2);
      if (!head) arm(S, 4.05, 5.5, -7);
    }),
  });
}
function double(head) {
  const long = 25.2;
  return part({
    long,
    wide: 2.85,
    high: 4.7,
    floor: 2.36,
    skirt: 0.3,
    hips: 0.62,
    doorTop: 0,
    windows: [
      [0.98, 1.78],
      [3.12, 3.92],
    ],
    lines: [0.8, 0.9, 1.98, 2.9, 2.3],
    seat: 0x2a3f78,
    bay: 1.95,
    blind: [head ? 5.6 : 2.6, 2.6],
    cab: 0,
    ceil: 4.5,
    bare: true,
    facing: true,
    pitch: 0.95,
    lining: 0xe0dfd8,
    paint: (y, z) =>
      y < 0.8 ? GREY : y < 1.98 || (y > 2.9 && y < 4.1) ? (head && z < -long / 2 + 3.4 ? YELLOW : BLUE) : YELLOW,
    doors: [],
    front: head
      ? {
          lean: y => slope(1.5, 4.3, 1.5)(y),
          round: 0.8,
          sharp: 3.1,
          face: (y, t) =>
            y > 2.3 && y < 3.12 && t < 0.82 ? 'glass' : y > 1.98 && y < 3.5 && t < 0.9 ? DARK : y < 0.8 ? GREY : YELLOW,
          lamps: [
            { y: 1.45, x: 0.9, w: 0.3, h: 0.18, kind: LAMP.head },
            { y: 1.2, x: 0.9, w: 0.24, h: 0.1, kind: LAMP.tail, hex: 0xff1508 },
            { y: 3.9, x: 0, w: 0.2, h: 0.12, kind: LAMP.head },
          ],
        }
      : null,
    back: null,
    signs: [['to', 1.445, 2.12, head ? -6.2 : -9.8, -Math.PI / 2, 1.3, 0.19]],
    pivot: long * 0.38,
    extra: all(bogie(-long / 2 + 3.4), bogie(long / 2 - 3.4), S => {
      // the lower deck, seen through its windows, and the doors at the ends, which stay shut in the model
      S.box(2.7, 0.04, long - 9, 0x4a4d52, 0, 0.42, head ? 1.5 : 0);
      for (let z = -7; z < 8; z += 1.9)
        for (const s of [-1, 1]) for (const x of [1.05, 0.6]) seat(S, s * x, 0.42, z, z % 3.8 ? 1 : -1, 0x2a3f78);
      for (const s of [-1, 1])
        for (const z of head ? [-7.6, 11.2] : [-11.2, 11.2]) {
          S.box(0.03, 2.0, 1.3, 0xd8dad6, s * 1.43, 1.85, z);
          for (const e of [-0.32, 0.32]) S.box(0.04, 0.95, 0.42, DARK, s * 1.435, 2.25, z + e);
          S.box(0.045, 2.0, 0.02, DARK, s * 1.436, 1.85, z);
        }
      for (let z = -long / 2 + 5; z < long / 2 - 3; z += 4.2)
        S.box(1.1, 0.1, 1.6, 0x8c9294, 0, 4.68, z, undefined, 'b');
      if (!head) arm(S, 4.68, 5.55, -9.6);
    }),
  });
}
function fast(head) {
  const long = 25.2;
  return part({
    long,
    wide: 2.92,
    high: 3.9,
    floor: 1.2,
    skirt: 0.3,
    hips: 0.62,
    windows: [[1.95, 2.82]],
    lines: [1.3, 1.45, 2.98],
    seat: 0x3b4450,
    bay: 1.95,
    cab: head ? 4.6 : 0,
    cabSide: 0,
    blind: [head ? 6.2 : 0.8, 0.8],
    pitch: 0.98,
    lining: 0xcbb999,
    carpet: 0x31404f,
    paint: y => (y < 0.7 ? 0x8c9194 : y > 1.3 && y < 1.45 ? 0xc01818 : y > 1.9 && y < 2.98 ? DARK : 0xf0f1f0),
    doors: [
      { z: head ? -5.2 : -11, w: 0.95, side: 0 },
      { z: 11, w: 0.95, side: 0 },
    ],
    doorPaint: 0xe3e5e5,
    front: head
      ? {
          lean: y => slope(0.9, 3.9, 3.6)(y),
          round: 2.2,
          sharp: 2.15,
          face: (y, t) =>
            y > 1.95 && y < 2.98 && t < 0.72
              ? DARK
              : y < 0.7
                ? 0x8c9194
                : y > 1.3 && y < 1.45 && t > 0.6
                  ? 0xc01818
                  : 0xf0f1f0,
          lamps: [
            { y: 1.3, x: 0.72, w: 0.3, h: 0.12, kind: LAMP.head },
            { y: 1.3, x: 1.0, w: 0.16, h: 0.1, kind: LAMP.tail, hex: 0xff1508 },
          ],
        }
      : null,
    back: null,
    signs: [['to', 1.48, 2.66, 8.2, -Math.PI / 2, 1.2, 0.17]],
    pivot: long * 0.38,
    extra: all(bogie(-long / 2 + 4.2), bogie(long / 2 - 3.4), S => {
      S.box(2.6, 0.45, long - 12, 0x6f7578, 0, 0.6, 0.3);
      if (!head) arm(S, 3.95, 5.5, -8);
    }),
  });
}
/** What fills the gap between two parts, 1 m long: bellows, with a floor to walk over. */
export function bellows(wide, high, floor, skirt) {
  const S = new Shell();
  for (let i = 0; i < 6; i++) {
    const z = -0.5 + (i + 0.5) / 6,
      d = i % 2 ? 0.08 : 0;
    for (const s of [-1, 1]) {
      S.box(
        0.07,
        high - skirt - 0.3,
        1 / 6,
        0x1d2023,
        s * (wide / 2 - 0.1 - d),
        (high + skirt) / 2 - 0.05,
        z,
        undefined,
        'tb',
      );
    }
    S.box(wide - 0.2 - d * 2, 0.07, 1 / 6, 0x1d2023, 0, high - 0.2 - d, z, undefined, 'rl');
  }
  S.box(1.2, 0.04, 1.2, 0x55595c, 0, floor - 0.015, 0);
  return S.build().body;
}

const made = {};
/** A part by name, made the first time it is needed. */
export const model = name => (made[name] ??= MODELS[name]());

/** What runs on a kind of line. parts: [model, turned round] from front to back; gap: room between two parts. */
export const FLEET = {
  bus: { parts: [['bus']], gap: 0 },
  long: { parts: [['bend'], ['trail']], gap: 0.9 },
  tram: { parts: [['tramHead'], ['tram'], ['tram'], ['tram'], ['tramHead', true]], gap: 0.55 },
  sprinter: { parts: [['sprinter'], ['sprinterMid'], ['sprinterMid'], ['sprinter', true]], gap: 0.6 },
  double: { parts: [['double'], ['doubleMid'], ['doubleMid'], ['double', true]], gap: 0.6 },
  fast: { parts: [['fast'], ['fastMid'], ['fastMid'], ['fastMid'], ['fastMid'], ['fast', true]], gap: 0.5 },
};
export const PARTS = Object.keys(MODELS);
