// Buses, trams and trains on their own lines, at the times of the timetable; vans for the shops. And who must wait for whom.
import * as THREE from 'three';
import { focus, game, origin } from '../state.js';
import { clamp } from '../math.js';
import { FLEET, model } from '../props/transit.js';
import { clearFleet, drawFold, drawPart, finishFleet, paintSigns } from './fleet.js';
import { floor } from '../world/tiles.js';
import timetable from '../assets/lines.json';
import { along, measure, runs } from './lines.js';

/** What is on the road near the player: { x, z, a, v, half }. */
export const traffic = [];
/** The vehicles near the player, with their parts: see `draw` below. */
export const rides = [];
const KINDS = {
    0: { speed: 7.5, dwell: 24, reach: 420 },
    2: { speed: 17, dwell: 75, reach: 650 },
    3: { speed: 6.5, dwell: 18, reach: 380 },
  },
  /** What runs on a line: long buses where many go, the big trains for intercities. */
  fleet = l =>
    l.type == 0
      ? 'tram'
      : l.type == 3
        ? l.times.length > 75
          ? 'long'
          : 'bus'
        : /^ICE|^EC|^ES/.test(l.name)
          ? 'fast'
          : /^S/.test(l.name)
            ? 'sprinter'
            : 'double',
  lines = timetable.lines.map(l => measure(l, [136800, 455860], timetable.names)),
  held = new Map(),
  known = new Map();
lines.forEach((l, i) => Object.assign(l, { cell: i, kind: fleet(l) }));
let list = [],
  tick = 0,
  ride = -1e6,
  painted = false;
const o = new THREE.Object3D();
/** The height of the road or the track; under a roof or a bridge the lowest floor, on a bridge the bridge. */
function ground(x, z, y) {
  const g = floor(x, z, y ?? 2.5);
  return g.c == 9 || g.c == -1 || g.c == 1 ? null : g.h;
}
export function moveTraffic(dt, P) {
  // the timetable runs in real time, and jumps to the hour of the game when nobody is looking
  ride += dt;
  const late = Math.abs(((ride - game.seconds + 43200 + 864e5) % 86400) - 43200);
  if (late > 1.8e4 || (late > 5400 && !traffic.length)) ride = game.seconds;
  const now = ride % 86400,
    X = focus.x + origin.x,
    Y = origin.y - focus.z;
  if (!painted) {
    painted = true;
    paintSigns(lines);
  }
  if ((tick -= dt) < 0) {
    tick = 1.5;
    list = [];
    for (const l of lines) {
      const K = KINDS[l.type];
      if (X < l.box[0] - K.reach || X > l.box[2] + K.reach || Y < l.box[1] - K.reach || Y > l.box[3] + K.reach)
        continue;
      for (const r of runs(l, now, K.speed, K.dwell)) list.push(rideOf(l, r));
    }
    for (const k of known.keys()) if (!list.includes(known.get(k))) known.delete(k);
  }
  traffic.length = rides.length = 0;
  clearFleet();
  for (const q of list) {
    const h = held.get(q.key) ?? 0,
      s = along(q.l, now - q.start - h, q.K.speed, q.K.dwell);
    q.at = s;
    if (s == null) {
      held.delete(q.key);
      continue;
    }
    const A = q.l.at(s.d),
      x = A[0] - origin.x,
      z = origin.y - A[1],
      far = Math.hypot(x - focus.x, z - focus.z);
    if (far > q.K.reach) continue;
    const a = Math.atan2(-A[2], A[3]);
    // for who stands in the way it waits; a train does not
    if (q.l.type != 2 && s.v > 0 && blocked(x, z, a, P, q)) held.set(q.key, h + dt);
    // and it waits a little for who is at the door
    else if (s.wait > 0 && s.wait < 1.5 && q.patience > 0 && q.hail > 0) {
      q.patience -= dt;
      held.set(q.key, h + dt);
    }
    if (s.v > 1) q.patience = 12;
    q.hail = Math.max(0, q.hail - dt);
    // the doors open once it stands, and close before it leaves
    const want = s.v == 0 && s.wait > 2.2 && q.K.dwell - s.wait > 0.6 ? 1 : 0;
    q.open += clamp(want - q.open, -dt / 1.3, dt / 1.3);
    layOut(q, s.d);
    rides.push(q);
    for (const p of q.parts)
      traffic.push({ x: p.x, z: p.z, a: p.a, v: s.v, key: q.key, tram: q.l.type == 0, half: p.m.long / 2 });
    if (far < 320) draw(q);
  }
  for (const q of parked) draw(q);
  finishFleet();
}
function rideOf(l, start) {
  const key = `${l.id},${start}`;
  if (!known.has(key))
    known.set(key, { l, K: KINDS[l.type], start, key, open: 0, hail: 0, patience: 12, parts: [], y: undefined });
  return known.get(key);
}
/** Puts the parts of a vehicle one behind the other on its line. */
function layOut(q, d) {
  const F = FLEET[q.l.kind],
    ms = F.parts.map(([n]) => model(n)),
    total = ms.reduce((s, m) => s + m.long + F.gap, -F.gap);
  // a bus stops with its front door at the stop, rails with their middle
  let at = q.l.type == 3 ? d + 4.5 : d + total / 2;
  ms.forEach((m, i) => {
    const mid = at - m.long / 2;
    at -= m.long + F.gap;
    const f = m.pivot,
      b0 = q.l.at(mid + f),
      b1 = q.l.at(mid - f),
      y0 = ground(b0[0] - origin.x, origin.y - b0[1], q.y),
      y1 = ground(b1[0] - origin.x, origin.y - b1[1], q.y),
      y = y0 == null || y1 == null ? (y0 ?? y1 ?? (q.y == null ? 0 : q.y - 1)) : (y0 + y1) / 2,
      tilt = y0 == null || y1 == null ? 0 : Math.atan2(y0 - y1, 2 * f),
      p = (q.parts[i] ??= { matrix: new THREE.Matrix4(), y: y + 0.02, tilt: 0 }),
      turned = !!F.parts[i][1],
      yaw = Math.atan2(-(b0[0] - b1[0]), b0[1] - b1[1]);
    if (!i) q.y = y + 1;
    // the map has steps where the street has none
    const rise = y + 0.02 - p.y;
    p.y += Math.abs(rise) > 6 ? rise : clamp(rise, -0.07, 0.07);
    p.tilt += ((Math.abs(tilt) < 0.12 ? tilt : 0) - p.tilt) * 0.08;
    Object.assign(p, {
      m,
      name: F.parts[i][0],
      turned,
      x: (b0[0] + b1[0]) / 2 - origin.x,
      z: origin.y - (b0[1] + b1[1]) / 2,
      a: yaw,
    });
    o.position.set(p.x, p.y, p.z);
    o.rotation.set(turned ? -p.tilt : p.tilt, yaw + (turned ? Math.PI : 0), 0, 'YXZ');
    o.updateMatrix();
    p.matrix.copy(o.matrix);
  });
}
function draw(q) {
  const n = q.parts.length,
    F = FLEET[q.l.kind];
  q.parts.forEach((p, i) => {
    const e = q.open * q.open * (3 - 2 * q.open);
    drawPart(p.name, p.matrix, p.turned ? 0 : e, p.turned ? e : 0, i == 0 ? 1 : i == n - 1 ? -1 : 0, q.l.cell);
    if (!i) return;
    const b = q.parts[i - 1];
    drawFold(
      q.l.kind,
      b.matrix,
      (b.turned ? -1 : 1) * (b.m.long / 2 - 0.05),
      p.matrix,
      (p.turned ? 1 : -1) * (p.m.long / 2 - 0.05),
    );
  });
  return F;
}
/** Vehicles that stand still somewhere, for test views: [line, x, y, direction in degrees, doors open]. */
const parked = [];
export function park(name, x, y, deg, open) {
  const l = lines.find(l => l.name == name),
    a = (deg * Math.PI) / 180,
    [ux, uy] = [Math.sin(a), Math.cos(a)],
    q = { l: { ...l, at: d => [x + ux * d, y + uy * d, ux, uy] }, open, parts: [] };
  layOut(q, 0);
  parked.push(q);
}
/** The ride of a kind nearest to the player that still has a while to go; for who wants to step in anywhere. */
export function rideNear(type) {
  const now = ride % 86400;
  let best = null,
    least = 1e9;
  for (const l of lines) {
    if (l.type != type) continue;
    const K = KINDS[type];
    for (const r of runs(l, now, K.speed, K.dwell)) {
      const s = along(l, now - r, K.speed, K.dwell);
      if (!s || l.length - s.d < 900 || s.d < 60) continue;
      const p = l.at(s.d),
        d = Math.hypot(p[0] - origin.x - focus.x, origin.y - p[1] - focus.z);
      if (d < least) ((least = d), (best = { q: rideOf(l, r), at: p }));
    }
  }
  if (best && !list.includes(best.q)) list.push(best.q);
  return best;
}
function blocked(x, z, a, P, self) {
  const fx = -Math.sin(a),
    fz = -Math.cos(a),
    test = (X, Z, near, far, wide) => {
      const f = (X - x) * fx + (Z - z) * fz,
        s = (X - x) * fz - (Z - z) * fx;
      return f > near && f < far && Math.abs(s) < wide;
    };
  if (game.mode == 'play' && !P.swim && !P.ride && test(P.x, P.z, 2, 15, 1.9)) return true;
  return traffic.some(t => t.key != self.key && Math.cos(t.a - a) > 0.3 && test(t.x, t.z, 4, 19, 1.5));
}
/** The tram line next to a spot: metres to the left of its middle and its direction; null further than 1.2 m. */
export function railNear(x, z) {
  const X = x + origin.x,
    Y = origin.y - z;
  for (const l of lines) {
    if (l.type != 0 || X < l.box[0] - 2 || X > l.box[2] + 2 || Y < l.box[1] - 2 || Y > l.box[3] + 2) continue;
    const r = l.near(X, Y, 1.2);
    if (r) return r;
  }
  return null;
}
/** Keeps the player out of a vehicle: pushes sideways, and returns whether it touched. */
export function bump(P) {
  let hit = false;
  for (const t of traffic) {
    const fx = -Math.sin(t.a),
      fz = -Math.cos(t.a),
      dx = P.x - t.x,
      dz = P.z - t.z,
      f = dx * fx + dz * fz,
      s = dx * -fz + dz * fx;
    if (Math.abs(f) < t.half + 0.3 && Math.abs(s) < 1.65 && Math.abs(P.y - (floor(t.x, t.z, P.y + 1).h ?? P.y)) < 2) {
      const d = (1.65 - Math.abs(s)) * (Math.sign(s) || 1);
      P.x += -fz * d;
      P.z += fx * d;
      hit = true;
    }
  }
  return hit;
}
