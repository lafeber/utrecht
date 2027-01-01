// Utrecht Centraal. 3DBAG has no model of the hall, and the height model sees only its roof. This puts together what the
// BGT and the AHN do know: flat platforms, tracks between them, a floor above with stairs down, and the roofs.
import earcut from 'earcut';
import { STATION } from '../../src/world/landmarks.js';
import { distance, field, fillHoles, HOLE, N, sample, scan } from './grid.mjs';

const index = (x, y) => {
  const c = Math.floor((x + N / 4) * 2),
    r = Math.floor((N / 4 - y) * 2);
  return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c;
};
const median = a => a.sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)],
  spot = i => [((i % N) + 0.5) / 2 - N / 4, N / 4 - (Math.floor(i / N) + 0.5) / 2],
  isStair = f => /trap/.test(f.p.functie || ''),
  /** Length and direction of a cloud of cells: [middle, unit vector along it, how far along each cell lies]. */
  axis = cells => {
    const ps = cells.map(spot),
      m = [0, 1].map(k => ps.reduce((s, p) => s + p[k], 0) / ps.length);
    let xx = 0,
      xy = 0,
      yy = 0;
    for (const [x, y] of ps) {
      xx += (x - m[0]) ** 2;
      xy += (x - m[0]) * (y - m[1]);
      yy += (y - m[1]) ** 2;
    }
    const a = Math.atan2(2 * xy, xx - yy) / 2,
      u = [Math.cos(a), Math.sin(a)];
    return [m, u, ps.map(p => (p[0] - m[0]) * u[0] + (p[1] - m[1]) * u[1])];
  };

/** Whether any of the station lies within the field of this tile. */
export const near = g =>
  g.cx > STATION.x0 - 145 && g.cx < STATION.x1 + 145 && g.cy > STATION.y0 - 145 && g.cy < STATION.y1 + 145;
const inBox = (g, f) => {
  const r = f.rings?.[0];
  if (!r) return false;
  const x = r.reduce((s, p) => s + p[0], 0) / r.length + g.cx,
    y = r.reduce((s, p) => s + p[1], 0) / r.length + g.cy;
  return x > STATION.x0 && x < STATION.x1 && y > STATION.y0 && y < STATION.y1;
};

/** Before the heights are worked out: flattens platforms and tracks, and finds what lies a floor higher. */
export function prepare(g, L) {
  const { dtm, dsm } = g,
    seen = Float32Array.from(dtm), // before anything is made up
    platform = new Uint8Array(N * N);
  for (const f of L('kunstwerkdeel_vlak')) {
    if (f.p.type != 'perron') continue;
    const v = [];
    scan(f.rings, i => ((platform[i] = 1), dtm[i] != HOLE && v.push(dtm[i])));
    const h = v.length > 40 ? median(v) : STATION.platform;
    scan(f.rings, i => (dtm[i] = h));
    f.platform = h;
    f.rings = [f.rings[0]]; // what stands on it, or goes up from it, is drawn on top
  }
  for (const f of L('wegdeel')) {
    if (!/spoorbaan/.test(f.p.functie ?? '') || !inBox(g, f)) continue;
    const v = [];
    scan(f.rings, i => dtm[i] != HOLE && !platform[i] && v.push(dtm[i]));
    const h = v.length > 40 ? median(v) : STATION.track;
    scan(f.rings, i => dtm[i] == HOLE && !platform[i] && (dtm[i] = h));
  }
  const high = field(STATION.deck),
    floors = new Uint8Array(N * N),
    stairs = [];
  for (const name of ['wegdeel', 'overbruggingsdeel'])
    for (const f of L(name)) {
      // stairs to the tunnel below the tracks stay as they are
      if (!(+f.p.relatieve_hoogteligging >= 1) || !inBox(g, f)) continue;
      let cells = 0,
        known = 0;
      scan(f.rings, i => (cells++, seen[i] != HOLE && known++));
      // a small one that the scan did not see is a flight, or a landing between two
      if (isStair(f) || (cells < 130 && known < cells * 0.3)) {
        if (known < cells * 0.3) stairs.push(f);
        continue;
      }
      f.level = 'high';
      scan(f.rings, i => {
        floors[i] = 1;
        if (dtm[i] > 3.5 && dtm[i] < 8) high[i] = dtm[i];
        if (dtm[i] > 3) dtm[i] = HOLE;
      });
    }
  // the hall: a wide smooth roof high above the floor, that is not a tower
  const raw = new Uint8Array(N * N);
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = spot(i),
      X = x + g.cx,
      Y = y + g.cy;
    raw[i] =
      dsm[i] > STATION.deck + 5.5 &&
      dsm[i] < 25.5 &&
      X > STATION.x0 &&
      X < STATION.x1 &&
      Y > STATION.y0 &&
      Y < STATION.y1
        ? 1
        : 0;
  }
  // the register does not know the floor of the hall itself: it lies below the roof, as far as there are tracks
  const roof = keep(swell(swell(swell(raw, 2.5), -5.5), 3), 3000),
    inner = distance(i => !roof[i]),
    rails = new Uint8Array(N * N);
  for (const f of L('wegdeel')) if (/spoorbaan/.test(f.p.functie ?? '')) scan(f.rings, i => (rails[i] = 1));
  const byRails = distance(i => rails[i] || platform[i]),
    hall = keep(
      roof.map((v, i) => (v && inner[i] > 3 && byRails[i] < 7 && spot(i)[0] + g.cx < STATION.east ? 1 : 0)),
      2000,
    );
  outlines(hall, 1.2).forEach((ring, k) => {
    scan([ring], i => (floors[i] = 1));
    (g.layers.wegdeel ??= []).push({ id: `hall${k}`, p: { functie: 'voetpad' }, lev: 1, level: 'high', rings: [ring] });
  });
  return { platform, high, floors, stairs: joined(g, stairs, floors), raw, inner };
}

/**
 * The BGT draws every flight, landing and escalator by itself. Together they are one way down: a straight slope, as long
 * and as wide as all of them. Replaces them in the list of roads.
 */
function joined(g, stairs, floors) {
  const m = new Uint8Array(N * N),
    whose = new Map();
  for (const f of stairs) scan(f.rings, i => ((m[i] = 1), whose.set(i, f)));
  const byFloor = distance(i => floors[i]);
  const wide = swell(m, 2.9),
    seen = new Uint8Array(N * N),
    out = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || seen[s]) continue;
    const all = [s];
    seen[s] = 1;
    for (let k = 0; k < all.length; k++)
      for (const j of [all[k] - 1, all[k] + 1, all[k] - N, all[k] + N])
        if (j >= 0 && j < m.length && wide[j] && !seen[j]) {
          seen[j] = 1;
          all.push(j);
        }
    const part = all.filter(i => m[i]);
    if (part.length < 40) continue;
    const [c, u, along] = axis(part),
      v = [-u[1], u[0]],
      across = part.map(i => {
        const p = spot(i);
        return (p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1];
      }),
      [a0, a1, b0, b1] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)],
      at = (a, b) => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b];
    if (part.length < (a1 - a0) * (b1 - b0) * 4 * 0.6) {
      // a way down with corners in it: every flight stays where it is, and the height follows from how far one has walked
      const walked = new Map(),
        todo = all.filter(i => byFloor[i] < 1);
      for (const i of todo) walked.set(i, 0);
      const inAll = new Set(all);
      for (let k = 0; k < todo.length; k++)
        for (const j of [todo[k] - 1, todo[k] + 1, todo[k] - N, todo[k] + N])
          if (inAll.has(j) && !walked.has(j)) {
            walked.set(j, walked.get(todo[k]) + 1);
            todo.push(j);
          }
      const far = part.reduce((a, i) => Math.max(a, walked.get(i) ?? 0), 0);
      if (far < 16) continue;
      for (const f of new Set(part.map(i => whose.get(i))))
        out.push(Object.assign(f, { level: 'stair', lev: 0, walked, far }));
      continue;
    }
    out.push({
      id: `stairs${Math.round(c[0] + g.cx)}_${Math.round(c[1] + g.cy)}`,
      p: { functie: 'voetpad op trap' },
      lev: 0,
      level: 'stair',
      rings: [[at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]],
    });
  }
  const gone = new Set(stairs);
  g.layers.wegdeel = g.layers.wegdeel.filter(f => !gone.has(f)).concat(out);
  return out;
}

/** After the street is known: how high those slopes are. */
export function climb(S, street, stair) {
  for (const f of S.stairs) {
    const part = [];
    scan(f.rings, i => part.push(i));
    if (f.walked) {
      for (const i of part) {
        const t = 1 - (f.walked.get(i) ?? f.far) / f.far;
        stair[i] = street[i] + (STATION.deck - street[i]) * t;
      }
      continue;
    }
    if (part.length < 20) continue;
    const [, , along] = axis(part),
      lo = Math.min(...along),
      hi = Math.max(...along);
    // the upper end is the one deeper inside the hall
    const end = want => {
      const v = part.filter((_, k) => Math.abs(along[k] - want) < 2).map(i => S.inner[i]);
      return v.reduce((a, b) => a + b, 0) / (v.length || 1);
    };
    const tilt = end(hi) - end(lo),
      last = part.filter((_, k) => Math.abs(along[k] - (tilt > 0 ? hi : lo)) < 0.6).map(spot);
    f.up = [0, 1].map(k => last.reduce((a, p) => a + p[k], 0) / last.length);
    part.forEach((i, k) => {
      const q = (along[k] - lo) / (hi - lo || 1),
        t = Math.max(0, Math.min(1, (tilt > 0 ? q : 1 - q) * 1.06 - 0.03));
      stair[i] = street[i] + (STATION.deck - street[i]) * t;
    });
  }
}

/** Grows (r > 0) or shrinks a mask by r metres. */
const swell = (m, r) => {
  const d = distance(i => (r > 0 ? m[i] : !m[i]));
  return m.map((v, i) => (r > 0 ? (d[i] <= r ? 1 : 0) : v && d[i] > -r ? 1 : 0));
};
export const roofOf = (S, foot) => {
  let m = S.raw.map((v, i) => (v && !foot[i] ? 1 : 0));
  m = swell(swell(swell(m, 2.5), -5.5), 3);
  return keep(m, 3000);
};
/** Leaves out patches of fewer than n cells. */
function keep(m, n) {
  const seen = new Uint8Array(m.length),
    out = new Uint8Array(m.length);
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || seen[s]) continue;
    const part = [s];
    seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const c = part[k] % N;
      for (const j of [c ? part[k] - 1 : -1, c < N - 1 ? part[k] + 1 : -1, part[k] - N, part[k] + N])
        if (j >= 0 && j < m.length && m[j] && !seen[j]) {
          seen[j] = 1;
          part.push(j);
        }
    }
    if (part.length >= n) for (const i of part) out[i] = 1;
  }
  return out;
}
/** The outlines of a mask as polygons with few corners; holes are left out. */
function outlines(m, tolerance) {
  const next = new Map(),
    on = (r, c) => r >= 0 && c >= 0 && r < N && c < N && m[r * N + c],
    K = N + 1;
  // edges with the mask on their left
  const edge = (a, b) => next.set(a, [...(next.get(a) ?? []), b]);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      if (!on(r, c)) continue;
      const p = r * K + c;
      if (!on(r + 1, c)) edge(p + K, p + K + 1);
      if (!on(r, c + 1)) edge(p + K + 1, p + 1);
      if (!on(r - 1, c)) edge(p + 1, p);
      if (!on(r, c - 1)) edge(p, p + K);
    }
  const out = [];
  while (next.size) {
    const [s] = next.keys(),
      loop = [];
    let p = s;
    do {
      loop.push(p);
      const to = next.get(p),
        q = to.pop();
      if (!to.length) next.delete(p);
      p = q;
    } while (p != s && next.has(p));
    const pts = loop.map(p => [(p % K) / 2 - N / 4, N / 4 - Math.floor(p / K) / 2]);
    let area = 0;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      area += p[0] * q[1] - q[0] * p[1];
    });
    if (area > 40) out.push(thin(pts, tolerance));
  }
  return out;
}
/** Douglas and Peucker, for a closed line. */
function thin(pts, tolerance) {
  const far = (a, b) => {
    const A = pts[a],
      B = pts[b % pts.length],
      dx = B[0] - A[0],
      dy = B[1] - A[1],
      l = Math.hypot(dx, dy) || 1;
    let at = -1,
      most = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - A[0]) * dy - (pts[i][1] - A[1]) * dx) / l;
      if (d > most) ((most = d), (at = i));
    }
    return at < 0 ? [pts[a]] : [...far(a, at), ...far(at, b)];
  };
  let m = 0;
  pts.forEach((p, i) => {
    if (Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) > Math.hypot(pts[m][0] - pts[0][0], pts[m][1] - pts[0][1]))
      m = i;
  });
  return [...far(0, m), ...far(m, pts.length)];
}

const WHITE = [0.72, 0.73, 0.72],
  GREY = [0.42, 0.43, 0.44],
  STEEL = [0.5, 0.52, 0.54],
  PLAIN = 7;
/** Draws what stands at the station. out(rings3D, n, colour, kind) writes a flat shape; behind cuts a ring with a line. */
export function build({ g, S, built, roof, foot, parts, H, B, behind, clipStairs }) {
  const put = (ps, n, col, kind = PLAIN) => {
      // a fan is enough for what is convex; others go through earcut
      const u = Math.abs(n[1]) > 0.5 ? [1, 0, 0] : [n[2], 0, -n[0]],
        flat = ps.flatMap(p => (Math.abs(n[1]) > 0.5 ? [p[0], p[2]] : [p[0] * u[0] + p[2] * u[2], p[1]])),
        ix = ps.length < 5 ? [0, 1, 2, 0, 2, 3].slice(0, (ps.length - 2) * 3) : earcut(flat);
      for (let k = 0; k < ix.length; k += 3) {
        const [a, b, c] = [ps[ix[k]], ps[ix[k + 1]], ps[ix[k + 2]]],
          e = b.map((v, j) => v - a[j]),
          f = c.map((v, j) => v - a[j]),
          w =
            (e[1] * f[2] - e[2] * f[1]) * n[0] +
            (e[2] * f[0] - e[0] * f[2]) * n[1] +
            (e[0] * f[1] - e[1] * f[0]) * n[2];
        for (const p of w < 0 ? [a, c, b] : [a, b, c]) {
          B.pos.push(...p);
          B.nor.push(...n);
          B.col.push(...col);
          B.uv.push(p[0] * u[0] + p[2] * u[2], Math.abs(n[1]) > 0.5 ? p[2] : p[1]);
          B.par.push(1, 0, 0.3, kind);
        }
      }
    },
    here = (x, y) => x >= -H && x < H && y >= -H && y < H,
    post = (x, y, h0, h1, r, col = STEEL) => {
      if (!here(x, y)) return;
      for (let i = 0; i < 6; i++) {
        const [a, b] = [(i / 6) * 6.2832, ((i + 1) / 6) * 6.2832],
          m = (a + b) / 2,
          p = (q, h) => [x + Math.cos(q) * r, h, -(y + Math.sin(q) * r)];
        put([p(a, h0), p(b, h0), p(b, h1), p(a, h1)], [Math.cos(m), 0, -Math.sin(m)], col);
      }
    },
    bar = (a, b, r, col = STEEL) => {
      // a thin strut between two points [x, y, h]
      const d = [b[0] - a[0], b[2] - a[2], -(b[1] - a[1])],
        l = Math.hypot(...d),
        s =
          Math.hypot(d[0], d[2]) < 1e-3
            ? [1, 0, 0]
            : [d[2] / Math.hypot(d[0], d[2]), 0, -d[0] / Math.hypot(d[0], d[2])],
        up = [(d[1] * s[2] - d[2] * s[1]) / l, (d[2] * s[0] - d[0] * s[2]) / l, (d[0] * s[1] - d[1] * s[0]) / l],
        P = ([x, y, h], i, j) => [
          x + (s[0] * i + up[0] * j) * r,
          h + (s[1] * i + up[1] * j) * r,
          -y + (s[2] * i + up[2] * j) * r,
        ];
      for (const [i, j, q, w] of [
        [1, 1, 1, -1],
        [1, -1, -1, -1],
        [-1, -1, -1, 1],
        [-1, 1, 1, 1],
      ]) {
        const n = [
          s[0] * (i + q) + up[0] * (j + w),
          s[1] * (i + q) + up[1] * (j + w),
          s[2] * (i + q) + up[2] * (j + w),
        ].map(v => v / 2);
        put([P(a, i, j), P(a, q, w), P(b, q, w), P(b, i, j)], n, col);
      }
    },
    box = ring => {
      for (const [x, y, nx, ny] of [
        [H, 0, 1, 0],
        [-H, 0, -1, 0],
        [0, H, 0, 1],
        [0, -H, 0, -1],
      ])
        ring = ring.length > 2 ? behind(ring, x, y, nx, ny) : ring;
      return ring;
    },
    /** A slab: top, underside and sides; h(x, y) is its top. */
    slab = (ring, h, thick, top, side, step) => {
      const r = box(ring);
      if (r.length < 3) return;
      const xs = r.map(p => p[0]),
        ys = r.map(p => p[1]),
        s = step ?? 400;
      for (let x = Math.floor(Math.min(...xs) / s) * s; x < Math.max(...xs); x += s)
        for (let y = Math.floor(Math.min(...ys) / s) * s; y < Math.max(...ys); y += s) {
          let c = r;
          if (step)
            for (const [a, b, nx, ny] of [
              [x + s, 0, 1, 0],
              [x, 0, -1, 0],
              [0, y + s, 0, 1],
              [0, y, 0, -1],
            ])
              c = c.length > 2 ? behind(c, a, b, nx, ny) : c;
          if (c.length < 3) continue;
          const n = [h(x - 1, y) - h(x + 1, y), 2, h(x, y + 1) - h(x, y - 1)],
            l = Math.hypot(...n),
            up = n.map(v => v / l);
          put(
            c.map(p => [p[0], h(...p), -p[1]]),
            up,
            top,
          );
          put(
            c.map(p => [p[0], h(...p) - thick, -p[1]]),
            up.map(v => -v),
            side,
          );
        }
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          m = Math.max(1, Math.ceil(l / (step ?? 1e3)));
        for (let k = 0; k < m; k++) {
          let [a, b] = [k / m, (k + 1) / m].map(t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
          if (!here((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
          put(
            [
              [a[0], h(...a) - thick, -a[1]],
              [b[0], h(...b) - thick, -b[1]],
              [b[0], h(...b), -b[1]],
              [a[0], h(...a), -a[1]],
            ],
            [(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l],
            side,
          );
        }
      });
    };

  // --- the roof of the hall: waves, measured from the air, on slender columns
  const hall = roof,
    wave = field();
  // near its edge the scan also saw what stands beside it
  const deep = distance(i => !hall[i] || foot[i] || g.dsm[i] > 25.5 || g.dsm[i] < STATION.deck + 5.5);
  for (let i = 0; i < wave.length; i++) if (deep[i] > 2.4) wave[i] = g.dsm[i];
  const any = hall.some(v => v);
  if (any) {
    fillHoles(wave);
    for (let k = 0; k < 40; k++) {
      const w = Float32Array.from(wave);
      for (let i = N + 1; i < w.length - N - 1; i++)
        wave[i] = (w[i - 1] + w[i + 1] + w[i - N] + w[i + N] + w[i] * 2) / 6;
    }
    const h = (x, y) => sample(wave, x, y);
    for (const ring of outlines(hall, 1.2)) {
      slab(ring, h, 0.85, WHITE, [0.9, 0.9, 0.89], 4);
      // posts along the edge, where the glass front is
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
        if (l < 12) return;
        for (let d = 2; d < l; d += 4) {
          const x = p[0] + ((q[0] - p[0]) * d) / l - n[0] * 1.2,
            y = p[1] + ((q[1] - p[1]) * d) / l - n[1] * 1.2;
          if (S.floors[index(x, y)]) post(x, y, STATION.deck, h(x, y) - 0.8, 0.09, GREY);
        }
      });
    }
  }
  const wells = new Uint8Array(N * N);
  for (const f of S.stairs) scan(f.rings, i => (wells[i] = 1));
  const room = distance(i => wells[i]);
  for (const f of parts) {
    if (f.p.type != 'perron' || f.platform == null) continue;
    const cells = [];
    scan(f.rings, i => cells.push(i));
    if (cells.length < 600) continue;
    const [m, u, along] = axis(cells),
      v = [-u[1], u[0]],
      // the middle of the platform at a place along it
      rows = new Map();
    cells.forEach((i, k) => {
      const [x, y] = spot(i),
        d = (x + g.cx) * u[0] + (y + g.cy) * u[1],
        r = Math.round(d / 11),
        w = (x - m[0]) * v[0] + (y - m[1]) * v[1];
      if (Math.abs(d - r * 11) < 0.4) rows.set(r, [...(rows.get(r) ?? []), [w, along[k]]]);
    });
    for (const [r, ws] of rows) {
      const lo = Math.min(...ws.map(w => w[0])),
        hi = Math.max(...ws.map(w => w[0]));
      if (hi - lo < 3 || r % 2) continue;
      const w = (lo + hi) / 2,
        d = ws[0][1],
        x = m[0] + u[0] * d + v[0] * w,
        y = m[1] + u[1] * d + v[1] * w,
        i = index(x, y);
      if (!hall[i] || room[i] < 1.2) continue;
      const top = sample(wave, x, y) - 0.8;
      post(x, y, f.platform, top - 3.2, 0.26, WHITE);
      for (const [a, b] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ])
        if (here(x, y) && hall[index(x + a * 3.1, y + b * 3.1)])
          bar([x, y, top - 3.3], [x + a * 3.1, y + b * 3.1, sample(wave, x + a * 3.1, y + b * 3.1) - 0.8], 0.1, WHITE);
    }
  }

  // --- the floor of the hall: its underside and its edge
  for (const f of parts) {
    if (f.level != 'high') continue;
    for (const c of clipStairs(f))
      put(
        c.map(p => [p[0], STATION.deck - 0.7, -p[1]]),
        [0, -1, 0],
        GREY,
      );
    for (const ring of f.rings)
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length],
          l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (l < 0.05 || !here((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) return;
        const n = [(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l];
        put(
          [
            [p[0], STATION.deck - 0.7, -p[1]],
            [q[0], STATION.deck - 0.7, -q[1]],
            [q[0], STATION.deck - 0.01, -q[1]],
            [p[0], STATION.deck - 0.01, -p[1]],
          ],
          n,
          [0.5, 0.5, 0.49],
        );
      });
  }
  // railings round the stairs, open where one steps on
  for (const { rings, up } of S.stairs) {
    if (!up) continue;
    const r = rings[0],
      side = r.map((p, i) => [p, r[(i + 1) % r.length]]),
      gap = ([p, q]) => Math.hypot((p[0] + q[0]) / 2 - up[0], (p[1] + q[1]) / 2 - up[1]),
      open = Math.min(...side.map(gap));
    for (const s of side) {
      if (gap(s) == open) continue;
      const [p, q] = s,
        l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l],
        k = Math.max(1, Math.round(l / 1.6)),
        at = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      for (let i = 0; i < k; i++) {
        const [a, b] = [at(i / k), at((i + 1) / k)];
        if (!here(...a) || !S.floors[index(a[0] + n[0], a[1] + n[1])] || !S.floors[index(b[0] + n[0], b[1] + n[1])])
          continue;
        post(...a, STATION.deck, STATION.deck + 1.05, 0.03, GREY);
        for (const h of [0.35, 0.7, 1.05])
          bar([...a, STATION.deck + h], [...b, STATION.deck + h], h > 1 ? 0.035 : 0.015, GREY);
      }
    }
  }
  // --- roofs over the platforms outside the hall, flat, on a row of posts
  const low = new Uint8Array(N * N),
    byPlatform = distance(i => S.platform[i]);
  for (let i = 0; i < low.length; i++) {
    const over = g.dsm[i] - STATION.platform;
    low[i] = byPlatform[i] < 2 && !hall[i] && !foot[i] && built[i] == HOLE && over > 2.9 && over < 6 ? 1 : 0;
  }
  const canopy = keep(swell(swell(low, 1.5), -1.5), 400);
  for (const ring of outlines(canopy, 0.9)) {
    const v = [];
    scan([ring], i => canopy[i] && g.dsm[i] != HOLE && v.push(g.dsm[i]));
    if (!v.length) continue;
    const h = median(v);
    slab(ring, () => h, 0.3, [0.46, 0.47, 0.47], [0.66, 0.67, 0.66]);
  }
  for (const f of parts) {
    if (f.p.type != 'perron' || f.platform == null) continue;
    const cells = [];
    scan(f.rings, i => canopy[i] && cells.push(i));
    if (cells.length < 300) continue;
    const [m, u, along] = axis(cells);
    for (let d = Math.ceil(Math.min(...along) / 9) * 9; d < Math.max(...along); d += 9) {
      const x = m[0] + u[0] * d,
        y = m[1] + u[1] * d,
        i = index(x, y);
      if (canopy[i] && room[i] > 1) post(x, y, f.platform, g.dsm[i] - 0.2, 0.13, [0.3, 0.33, 0.36]);
    }
  }
  // --- platforms: a pale edge, and a wall down to the tracks
  for (const f of parts) {
    if (f.p.type != 'perron' || f.platform == null) continue;
    const ring = f.rings[0];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 0.05) return;
      const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l],
        k = Math.ceil(l / 10);
      for (let s = 0; s < k; s++) {
        const [a, b] = [s / k, (s + 1) / k].map(t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
        if (!here((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
        const y = f.platform,
          P = ([x, z], d, h) => [x - n[0] * d, h, -(z - n[1] * d)];
        put([P(a, 0, y - 1.2), P(b, 0, y - 1.2), P(b, 0, y + 0.02), P(a, 0, y + 0.02)], [n[0], 0, -n[1]], GREY, 8);
        put(
          [P(a, 0, y + 0.02), P(b, 0, y + 0.02), P(b, 0.35, y + 0.02), P(a, 0.35, y + 0.02)],
          [0, 1, 0],
          [0.6, 0.59, 0.55],
          8,
        );
        put(
          [P(a, 0.8, y + 0.015), P(b, 0.8, y + 0.015), P(b, 0.9, y + 0.015), P(a, 0.9, y + 0.015)],
          [0, 1, 0],
          [0.75, 0.75, 0.72],
        );
      }
    });
  }
}
