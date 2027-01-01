// Where is the ground? Reads the height model together with the BGT and finds three levels:
// the street, the wharves along the canals, and stairs in between.
import { gunzipSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { polys } from '../../src/world/worker/polygons.js';
import { BASE, T } from '../../src/config.js';
import { distance, EDGE, field, fillHoles, HOLE, N, sample, scan } from './grid.mjs';

import { climb, near, prepare } from './station.mjs';

const cache = new Map();
export function readRaw(dir, tx, ty) {
  const k = `${tx}_${ty}`;
  if (!cache.has(k)) {
    const p = join(dir, `${k}.json.gz`);
    const raw = existsSync(p) ? JSON.parse(gunzipSync(readFileSync(p))) : null,
      // small things in the street, from scripts/more.mjs
      more = join(dir, '..', 'more', `${k}.json`);
    if (raw && existsSync(more)) Object.assign(raw.bgt, JSON.parse(readFileSync(more)));
    cache.set(k, raw);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
  }
  return cache.get(k);
}
const heights = h => (h.a ??= new Int16Array(Uint8Array.from(Buffer.from(h.d, 'base64')).buffer));

/** Everything the raw files say about a tile and its surroundings. */
export function gather(dir, tx, ty) {
  const cx = (tx + 0.5) * T,
    cy = (ty + 0.5) * T,
    dtm = field(),
    dsm = field(),
    layers = {},
    seen = new Set();
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const raw = readRaw(dir, tx + a, ty + b);
      if (!raw) continue;
      for (const [h, out] of [
        [raw.dtm, dtm],
        [raw.dsm, dsm],
      ]) {
        const v = heights(h),
          x0 = h.box[0] - cx,
          y1 = h.box[3] - cy;
        // only the tile itself, without its margin, so every cell has one source
        for (let r = 0; r < T * 2; r++) {
          const R = Math.round((EDGE - (b + 0.5) * T) * 2) + r,
            sr = Math.round((y1 - (b + 0.5) * T) * 2) + r;
          if (R < 0 || R >= N) continue;
          for (let c = 0; c < T * 2; c++) {
            const C = Math.round((EDGE + (a - 0.5) * T) * 2) + c,
              sc = Math.round(((a - 0.5) * T - x0) * 2) + c;
            if (C < 0 || C >= N || sr < 0 || sc < 0 || sr >= h.h || sc >= h.w) continue;
            const q = v[sr * h.w + sc];
            if (q > -32000) out[R * N + C] = q / 100 - BASE;
          }
        }
      }
      for (const [name, list] of Object.entries(raw.bgt))
        for (const f of list) {
          if (seen.has(name + f.id)) continue;
          seen.add(name + f.id);
          const g = f.geometry,
            p = f.properties,
            lev = +p.relatieve_hoogteligging || 0,
            to = q => [q[0] - cx, q[1] - cy];
          const near = pts => pts.some(q => Math.abs(q[0]) < EDGE && Math.abs(q[1]) < EDGE);
          const add = o => (layers[name] ??= []).push({ id: f.id, p, lev, ...o });
          if (g.type == 'Point') {
            const q = to(g.coordinates);
            if (near([q])) add({ at: q });
          } else if (/LineString/.test(g.type)) {
            for (const l of g.type == 'LineString' ? [g.coordinates] : g.coordinates)
              if (near(l.map(to))) add({ line: l.map(to) });
          } else
            for (const poly of polys(g)) {
              const rings = poly.map(r => r.slice(0, -1).map(to)).filter(r => r.length > 2);
              if (rings.length && (near(rings[0]) || big(rings[0]))) add({ rings });
            }
        }
    }
  return { tx, ty, cx, cy, dtm, dsm, layers, own: readRaw(dir, tx, ty) };
}
const big = r => {
  const x = r.map(p => p[0]),
    y = r.map(p => p[1]);
  return Math.min(...x) < EDGE && Math.max(...x) > -EDGE && Math.min(...y) < EDGE && Math.max(...y) > -EDGE;
};

const median = (a, q = 0.5) => (a.length ? a.sort((x, y) => x - y)[Math.floor((a.length - 1) * q)] : null);
const isStair = f => /trap/.test(f.p.functie || '');

/** Adds level ('street', 'low', 'stair', 'deck') to every ground feature and returns the height fields. */
export function terrain(g) {
  const L = n => g.layers[n] ?? [],
    { dtm } = g;
  const water = new Uint8Array(N * N);
  for (const f of L('waterdeel')) if (f.lev <= 0) scan(f.rings, i => (water[i] = 1));
  const wet = distance(i => water[i]);

  // the usual height around a spot: 70th percentile per 8 m block, over 5 x 5 blocks
  const B = 16,
    m = Math.ceil(N / B),
    blocks = Array.from({ length: m * m }, () => []);
  for (let r = 0; r < N; r += 2)
    for (let c = 0; c < N; c += 2)
      if (dtm[r * N + c] != HOLE) blocks[((r / B) | 0) * m + ((c / B) | 0)].push(dtm[r * N + c]);
  const usual = (() => {
    const memo = new Map();
    return i => {
      const r = ((i / N) | 0) / B,
        c = (i % N) / B,
        k = (r | 0) * m + (c | 0);
      if (!memo.has(k)) {
        const all = [];
        for (let a = -2; a <= 2; a++)
          for (let b = -2; b <= 2; b++) {
            const R = (r | 0) + a,
              C = (c | 0) + b;
            if (R >= 0 && C >= 0 && R < m && C < m) all.push(...blocks[R * m + C]);
          }
        memo.set(k, median(all, 0.7) ?? 0);
      }
      return memo.get(k);
    };
  })();

  // Wharves: flat, close to the water, and well below what is usual around them.
  const ground = [
    'scheiding_vlak',
    'wegdeel',
    'onbegroeidterreindeel',
    'begroeidterreindeel',
    'ondersteunendwegdeel',
    'ondersteunendwaterdeel',
    'overbruggingsdeel',
    'kunstwerkdeel_vlak',
  ];
  for (const n of ground)
    for (const f of L(n)) {
      f.level = 'street';
      if (isStair(f)) {
        f.level = 'stair';
        f.lev = 0; // some stairs down to a wharf are filed as a level of their own
        continue;
      }
      const v = [];
      let near = 0,
        cells = 0,
        ref = 0;
      scan(f.rings, i => {
        cells++;
        if (wet[i] < 9) near++;
        ref += usual(i);
        if (dtm[i] != HOLE) v.push(dtm[i]);
      });
      if (!cells) continue;
      const deck = n == 'overbruggingsdeel' && f.p.type_overbruggingsdeel == 'dek';
      const mid = median(v),
        flat = v.length && median(v, 0.85) - median(v, 0.15) < 0.9;
      const low = (mid != null && flat && near / cells > 0.6 && mid < ref / cells - 1.5) || f.p.type == 'steiger';
      if (n == 'kunstwerkdeel_vlak' && f.p.plus_type == 'keermuur') f.level = 'wall';
      else if (low) f.level = 'low';
      else if (deck) f.level = 'deck';
      else if (f.lev < 0 && near / cells > 0.6) f.level = 'low'; // the wharf goes on under a bridge
    }

  const station = near(g) ? prepare(g, L) : null;
  const street = Float32Array.from(dtm),
    low = field(),
    stair = field();
  const cut = f => scan(f.rings, i => (street[i] = HOLE));
  for (const f of L('waterdeel')) if (f.lev <= 0) cut(f);
  for (const n of ground)
    for (const f of L(n)) {
      if (f.level == 'low') scan(f.rings, i => (low[i] = f.p.type == 'steiger' ? HOLE : dtm[i]));
      if (f.level == 'stair') scan(f.rings, i => (stair[i] = dtm[i]));
      if (f.level != 'street') cut(f);
    }
  for (const f of L('scheiding_vlak')) if (f.p.type != 'kademuur' || f.level == 'low') cut(f);
  // whatever else lies deep beside the water does not belong to the street either
  for (let i = 0; i < street.length; i++)
    if (street[i] != HOLE && wet[i] < 11 && street[i] < usual(i) - 1.9 && low[i] == HOLE && stair[i] == HOLE)
      street[i] = HOLE;

  // Water: the canals of the city stand at about 0.6 m NAP; elsewhere a little below the lowest bank.
  const bank = [];
  for (let i = 0; i < dtm.length; i += 3) if (dtm[i] != HOLE && wet[i] > 0.5 && wet[i] < 2.5) bank.push(dtm[i]);
  const p10 = median(bank, 0.1) ?? 0.9 - BASE,
    level = Math.abs(p10 + BASE - 1) < 0.9 ? 0.58 - BASE : p10 - 0.35;
  const lowMask = low.map(v => (v == HOLE ? 0 : 1)),
    lowKnown = lowMask.some(v => v);
  fillHoles(street);
  // a wharf is flat: what sticks out is a parasol, a stair or the wall behind it
  for (let i = 0; i < low.length; i++) if (low[i] > level + 1.5) low[i] = HOLE;
  if (lowKnown) fillHoles(low);
  else low.fill(level + 0.45);
  if (lowKnown) climbable(L('wegdeel').filter(isStair), stair, street, low, lowMask);
  if (station) {
    station.deep = distance(i => !station.raw[i]);
    climb(station, street, stair, station.deep);
  }
  fillHoles(stair);
  const soft = Float32Array.from(street);
  for (let r = 1; r < N - 1; r++)
    for (let c = 1; c < N - 1; c++) {
      const i = r * N + c;
      // smooth the noise of the scan, but keep a step a step
      const v = [street[i - 1], street[i + 1], street[i - N], street[i + N]].filter(
        q => Math.abs(q - street[i]) < 0.25,
      );
      soft[i] = v.length ? (street[i] * 2 + v.reduce((a, b) => a + b, 0)) / (2 + v.length) : street[i];
    }
  for (let i = 0; i < low.length; i++) low[i] = Math.max(low[i], level + 0.25);
  const fields = { street: soft, low, stair, wall: soft, deck: soft, high: station?.high };
  return { water, wet, level, fields, at: (lv, x, n) => sample(fields[lv], x, n), L, station };
}

/**
 * The scan sees stairs badly: they are narrow, and hidden by bridges and trees. Where one links two levels, make it a
 * steady climb from the lowest to the highest ground it touches, following its longest way through.
 */
function climbable(stairs, stair, street, low, lowMask) {
  for (const f of stairs) {
    const cells = [],
      at = new Set();
    scan(f.rings, i => {
      cells.push(i);
      at.add(i);
    });
    if (cells.length < 4) continue;
    const known = cells.map(i => stair[i]).filter(v => v != HOLE);
    // does it reach a wharf, and what lies above?
    let bottom = null;
    for (const i of cells)
      for (let r = -4; r <= 4; r++)
        for (let c = -4; c <= 4; c++) {
          const j = i + r * N + c;
          if (lowMask[j] && !at.has(j)) bottom = Math.min(bottom ?? 99, low[j]);
        }
    if (bottom == null) continue;
    const top = cells.reduce((a, i) => a + street[i], 0) / cells.length;
    if (top - bottom < 1.5) continue;
    const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : (top + bottom) / 2;
    if (
      known.length &&
      Math.max(...known) - Math.min(...known) < 0.5 &&
      Math.min(Math.abs(mean - top), Math.abs(mean - bottom)) < 0.4
    )
      continue;
    // steps from the cell that is surest to be low
    const reach = from => {
      const d = new Map([[from, 0]]),
        q = [from];
      for (let k = 0; k < q.length; k++)
        for (const j of [q[k] - 1, q[k] + 1, q[k] - N, q[k] + N])
          if (at.has(j) && !d.has(j)) {
            d.set(j, d.get(q[k]) + 1);
            q.push(j);
          }
      return [d, q.at(-1)];
    };
    const [, a] = reach(cells[0]),
      [da, b] = reach(a),
      long = da.get(b) || 1,
      guess = i => (stair[i] == HOLE ? null : stair[i]);
    // which end is up? ask the scan, else the ground around the ends
    let tilt = 0;
    for (const i of cells) if (guess(i) != null && da.has(i)) tilt += (da.get(i) / long - 0.5) * (guess(i) - mean);
    if (Math.abs(tilt) < 0.2) {
      const near = i => {
        let s = 0;
        for (let r = -4; r <= 4; r++)
          for (let c = -4; c <= 4; c++) {
            const j = i + r * N + c;
            if (at.has(j) || j < 0 || j >= low.length) continue;
            s += lowMask[j] ? -1 : 0.5;
          }
        return s;
      };
      tilt = near(b) - near(a);
    }
    for (const i of cells) {
      if (!da.has(i)) continue;
      const t = tilt >= 0 ? da.get(i) / long : 1 - da.get(i) / long;
      stair[i] = bottom + (top - bottom) * Math.min(1, Math.max(0, t * 1.1 - 0.05));
    }
  }
}
