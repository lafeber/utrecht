// What stands and lies in the street. Places come from the BGT; what it does not know (planters, strings of lights, marks on
// the road, parked cars) is made up and kept sparse.
import { edges } from './mesh.mjs';

/** The order is that of THINGS in src/props/street.js. */
export const KIND = {
  bench: 0,
  bin: 1,
  pillar: 2,
  shelter: 3,
  cabinet: 4,
  gully: 5,
  manhole: 6,
  hydrant: 7,
  bollard: 8,
  rack: 9,
  planter: 10,
  sign: 11,
  statue: 12,
  picnic: 13,
  fountain: 14,
};
const WHITE = [0.72, 0.72, 0.7],
  KERB = [0.36, 0.355, 0.335];

/**
 * ctx: { L, at, spot, inside, hash, trim, parts, terrace, block, level }. Returns lists of numbers: things (x, z, turn, height
 * and a kind in `kinds`), hedges, cars, lights.
 */
export function furnish({ L, at, spot, inside, hash, trim, parts, terrace, block, level, station }) {
  const things = [],
    kinds = [],
    hedges = [],
    cars = [],
    bulbs = [];
  const add = (k, x, n, turn, h) => {
    things.push(x, -n, turn, h);
    kinds.push(k);
  };
  /** Turns something towards the most open side: away from walls, water and trees. */
  const open = (x, n) => {
    let best = [-1, 0];
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854;
      let d = 0;
      while (d < 9 && ![9, 12, 1].includes(spot(x + Math.sin(a) * d, n - Math.cos(a) * d).c)) d += 0.75;
      // water is what one likes to look at
      if (spot(x + Math.sin(a) * d, n - Math.cos(a) * d).c == 1) d += 6;
      if (d > best[0]) best = [d, a];
    }
    return best[1];
  };
  const points = (layer, fn) => {
    for (const f of L(layer)) {
      if (!f.at || !inside(f.at) || f.lev < 0) continue;
      const o = spot(...f.at);
      if (o.c == 9) continue;
      const k = fn(f.p.plus_type ?? '', o);
      if (k == null) continue;
      add(k, f.at[0], f.at[1], k >= 5 && k <= 7 ? hash(f.at[0]) * 6.28 : open(...f.at), o.h);
      if (![5, 6, 7, 8].includes(k)) block(f.at[0], f.at[1]);
    }
  };
  points('straatmeubilair', t =>
    /bank/.test(t)
      ? KIND.bench
      : /reclamezuil/.test(t)
        ? KIND.pillar
        : /abri/.test(t)
          ? KIND.shelter
          : /kunstobject|monument/.test(t)
            ? KIND.statue
            : /picknick/.test(t)
              ? KIND.picnic
              : /fontein/.test(t)
                ? KIND.fountain
                : /fietsenrek/.test(t)
                  ? KIND.rack
                  : /bloembak|plantenbak/.test(t)
                    ? KIND.planter
                    : null,
  );
  points('bak', t => (/afval/.test(t) ? KIND.bin : /bloem|plant/.test(t) ? KIND.planter : null));
  points('kast', () => KIND.cabinet);
  points('bord', () => KIND.sign);
  points('put', (t, o) =>
    o.c == 1 ? null : /kolk/.test(t) ? KIND.gully : /brand/.test(t) ? KIND.hydrant : KIND.manhole,
  );
  for (const f of L('waterinrichtingselement_punt'))
    if (f.at && inside(f.at) && spot(...f.at).c == 1) add(KIND.bollard, f.at[0], f.at[1], 0, level);

  // hedges, in pieces of a metre
  for (const f of L('vegetatieobject_lijn'))
    for (let i = 0; i + 1 < f.line.length; i++) {
      const [a, b] = [f.line[i], f.line[i + 1]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0.5; d < l; d += 0.9) {
        const p = [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
        if (!inside(p)) continue;
        const o = spot(...p);
        if (o.c == 9 || o.c == 1) continue;
        hedges.push(p[0], -p[1], Math.atan2(b[1] - a[1], b[0] - a[0]), o.h);
        block(...p);
      }
    }

  // kerbs: where a footpath meets the road
  const flat = (ps, c) => trim.face(ps, c);
  for (const [f, , c] of parts) {
    if (c != 4 || f.level != 'street' || f.lev > 0) continue;
    edges(f.rings, 5, (a, b, nx, ny) => {
      const mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2,
        o = spot(mx + nx * 0.45, my + ny * 0.45),
        S = at('street', mx, my);
      if ((o.c != 5 && o.c != 6) || Math.abs(o.h - S) > 0.3) return;
      const P = (p, d, h) => [p[0] + nx * d, at('street', ...p) + h, -(p[1] + ny * d)],
        up = 0.055,
        order = ps => {
          // face up, whichever way the edge runs
          const [p, q, r] = ps,
            y = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
          return y < 0 ? [...ps].reverse() : ps;
        };
      flat(order([P(a, -0.13, up), P(b, -0.13, up), P(b, 0.02, up), P(a, 0.02, up)]), KERB);
      const side = [P(a, 0.02, up), P(b, 0.02, up), P(b, 0.02, -0.06), P(a, 0.02, -0.06)],
        e = [side[1][0] - side[0][0], side[1][2] - side[0][2]];
      flat(e[1] * nx + e[0] * ny > 0 ? [...side].reverse() : side, KERB);
    });
  }

  // rails: in the street for a tram, on sleepers for a train
  for (const f of L('spoor')) {
    if (!f.line || f.lev < 0) continue;
    const train = !/tram/.test(f.p.functie ?? ''),
      top = train ? 0.2 : 0.022,
      steel = [0.3, 0.29, 0.28],
      high = p => {
        const o = spot(...p);
        // below the hall of the station the tracks stay down
        return o.c == 9 || o.c == 1 || (station && o.h > at('street', ...p) + 4) ? at('street', ...p) : o.h;
      };
    let rest = 0;
    for (let i = 0; i + 1 < f.line.length; i++) {
      const [a, b] = [f.line[i], f.line[i + 1]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.05) continue;
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        n = Math.max(1, Math.ceil(l / 12)),
        // across: metres to the left; up: metres above the bed
        P = (d, across, up) => {
          const c = [a[0] + u[0] * d, a[1] + u[1] * d];
          return [c[0] - u[1] * across, high(c) + up, -(c[1] + u[0] * across)];
        };
      for (let k = 0; k < n; k++) {
        const d0 = (k * l) / n,
          d1 = ((k + 1) * l) / n;
        if (!inside([a[0] + (u[0] * (d0 + d1)) / 2, a[1] + (u[1] * (d0 + d1)) / 2])) continue;
        for (const s of [-0.7525, 0.7525]) {
          flat([P(d0, s - 0.035, top), P(d1, s - 0.035, top), P(d1, s + 0.035, top), P(d0, s + 0.035, top)], steel);
          if (!train) continue;
          const rust = [0.19, 0.12, 0.085];
          flat([P(d0, s - 0.035, 0.04), P(d1, s - 0.035, 0.04), P(d1, s - 0.035, top), P(d0, s - 0.035, top)], rust);
          flat([P(d1, s + 0.035, 0.04), P(d0, s + 0.035, 0.04), P(d0, s + 0.035, top), P(d1, s + 0.035, top)], rust);
        }
      }
      if (train)
        for (rest = rest % 0.9; rest < l; rest += 0.9)
          if (inside([a[0] + u[0] * rest, a[1] + u[1] * rest]))
            flat(
              [
                P(rest - 0.13, -1.28, 0.07),
                P(rest + 0.13, -1.28, 0.07),
                P(rest + 0.13, 1.28, 0.07),
                P(rest - 0.13, 1.28, 0.07),
              ],
              [0.33, 0.32, 0.3],
            );
      rest -= l;
    }
  }

  // marks on the road: a bicycle now and then, and give-way triangles where a cycleway ends at a road
  const mark = (x, n, a, shape) => {
    const c = Math.cos(a),
      s = Math.sin(a),
      y = spot(x, n).h + 0.018;
    for (const poly of shape) {
      const ps = poly.map(([u, v]) => [x + u * c - v * s, y, -(n + u * s + v * c)]),
        [p, q, r] = ps,
        up = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
      flat(up < 0 ? ps.reverse() : ps, WHITE);
    }
  };
  const bar = (x0, y0, x1, y1, w = 0.07) => {
    const l = Math.hypot(x1 - x0, y1 - y0),
      [a, b] = [(-(y1 - y0) / l) * (w / 2), ((x1 - x0) / l) * (w / 2)];
    return [
      [x0 + a, y0 + b],
      [x1 + a, y1 + b],
      [x1 - a, y1 - b],
      [x0 - a, y0 - b],
    ];
  };
  const ring = (x, y, r) =>
    Array.from({ length: 12 }, (_, i) =>
      bar(
        x + Math.cos(i * 0.5236) * r,
        y + Math.sin(i * 0.5236) * r,
        x + Math.cos((i + 1) * 0.5236) * r,
        y + Math.sin((i + 1) * 0.5236) * r,
      ),
    );
  const BICYCLE = [
    ...ring(-0.48, 0, 0.3),
    ...ring(0.48, 0, 0.3),
    bar(-0.48, 0, -0.2, 0.48),
    bar(-0.2, 0.48, 0.34, 0.48),
    bar(0.48, 0, 0.3, 0.62),
    bar(-0.48, 0, -0.02, 0),
    bar(-0.02, 0, 0.34, 0.48),
    bar(-0.02, 0, -0.24, 0.58),
    bar(-0.36, 0.6, -0.14, 0.6, 0.09),
    bar(0.3, 0.62, 0.46, 0.66),
  ];
  for (const f of L('wegdeel')) {
    if (!/fietspad/.test(f.p.functie ?? '') || f.level != 'street' || f.lev > 0) continue;
    const r = f.rings[0];
    let last = null;
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        turn = Math.atan2(v, u);
      let area = 0;
      for (let q = 0; q < r.length; q++)
        area += r[q][0] * r[(q + 1) % r.length][1] - r[(q + 1) % r.length][0] * r[q][1];
      const s = area > 0 ? 1 : -1,
        nx = -v * s,
        ny = u * s; // inwards
      for (let d = 8; d < l - 2; d += 38) {
        const p = [a[0] + u * d + nx * 0.85, a[1] + v * d + ny * 0.85];
        if (!inside(p) || spot(...p).c != 6 || (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 30)) continue;
        last = p;
        mark(p[0], p[1], s > 0 ? turn - Math.PI / 2 + Math.PI / 2 : turn, BICYCLE);
      }
      if (l > 1.4 && l < 5) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (
          !inside(m) ||
          spot(m[0] - nx * 0.7, m[1] - ny * 0.7).c != 5 ||
          spot(m[0] + nx * 1.2, m[1] + ny * 1.2).c != 6
        )
          continue;
        const k = Math.floor(l / 0.55);
        for (let q = 0; q < k; q++) {
          const c = [a[0] + u * (q + 0.5) * (l / k) + nx * 0.25, a[1] + v * (q + 0.5) * (l / k) + ny * 0.25];
          mark(c[0], c[1], Math.atan2(ny, nx) - Math.PI / 2, [
            [
              [-0.19, 0.5],
              [0.19, 0.5],
              [0, 0],
            ],
          ]);
        }
      }
    }
  }

  // parked cars, on the bays that are there for them
  for (const f of L('wegdeel')) {
    if (!/parkeervlak/.test(f.p.functie ?? '') || f.level != 'street' || f.lev > 0) continue;
    const r = f.rings[0];
    let best = null;
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!best || l > best.l) best = { a, b, l };
    }
    const u = [(best.b[0] - best.a[0]) / best.l, (best.b[1] - best.a[1]) / best.l];
    let n = [-u[1], u[0]],
      deep = 0;
    for (const p of r) {
      const d = (p[0] - best.a[0]) * n[0] + (p[1] - best.a[1]) * n[1];
      if (Math.abs(d) > Math.abs(deep)) deep = d;
    }
    if (deep < 0) ((n = [-n[0], -n[1]]), (deep = -deep));
    const along = deep < 3.6,
      step = along ? 5.9 : 2.6,
      reach = along ? 2.1 : 2.4;
    if (deep < 1.7) continue;
    for (let d = step / 2 + 0.3; d < best.l - step / 2; d += step) {
      const p = [
        best.a[0] + u[0] * d + n[0] * Math.min(deep / 2, along ? 1.1 : 2.5),
        best.a[1] + u[1] * d + n[1] * Math.min(deep / 2, along ? 1.1 : 2.5),
      ];
      if (!inside(p) || hash(p[0] * 3.1 + p[1]) > 0.72) continue;
      const turn = along ? Math.atan2(u[0], -u[1]) : Math.atan2(n[0], -n[1]),
        o = spot(...p),
        f0 = [Math.sin(turn), -Math.cos(turn)];
      if ([-reach, 0, reach].some(q => ![5, 7, 4].includes(spot(p[0] + f0[0] * q, p[1] + f0[1] * q).c))) continue;
      cars.push(p[0], -p[1], turn + (hash(p[0]) > 0.5 ? Math.PI : 0), o.h);
      for (let q = -2.1; q <= 2.1; q += 0.45)
        for (const w of [-0.75, -0.3, 0.3, 0.75]) block(p[0] + f0[0] * q - f0[1] * w, p[1] + f0[1] * q + f0[0] * w);
    }
  }

  // above the terraces: strings of lights, and a planter here and there
  for (let i = 0; i + 4 < terrace.length; i += 4) {
    const [x, z, turn, h] = terrace.slice(i, i + 4),
      [X, Z, , H] = terrace.slice(i + 4, i + 8);
    if (hash(x * 1.7 + z) < 0.5) {
      const s = 1.55;
      add(KIND.planter, x + Math.sin(turn) * s, -(z + Math.cos(turn) * s), turn, h);
    }
    if (Math.hypot(X - x, Z - z) > 3.2 || Math.abs(H - h) > 0.4) continue;
    const m = 7;
    let was = null;
    for (let q = 0; q <= m; q++) {
      const t = q / m,
        p = [x + (X - x) * t, h + 2.62 - 0.16 * Math.sin(t * Math.PI), z + (Z - z) * t];
      if (was) trim.bar(was, p, 0.012, 0.012, [0.03, 0.03, 0.03]);
      if (q < m) bulbs.push(p[0], p[2], 0, p[1]);
      was = p;
    }
  }
  return { things, kinds, hedges, cars, bulbs };
}
