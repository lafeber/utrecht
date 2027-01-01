// Buses, trams and trains on their own lines, at the times of the timetable; vans for the shops. And who must wait for whom.
import * as THREE from 'three';
import { focus, game, origin } from '../state.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { bellows, bus, carriage, tram, tramHead } from '../props/vehicles.js';
import { floor } from '../world/tiles.js';
import timetable from '../assets/lines.json';
import { along, measure, runs } from './lines.js';

/** What is on the road near the player: { x, z, a, v, r }. */
export const traffic = [];
const KINDS = {
    0: { parts: [-1, 0, 0, 1], gap: 9.3, speed: 7, dwell: 22, paint: 0xe9e4d2, reach: 420 },
    2: { parts: [-2, 2, 2, 2, 2, -2], gap: 25.6, speed: 16, dwell: 70, paint: 0xe3b92c, reach: 650 },
    3: { parts: [3], gap: 12, speed: 6.5, dwell: 16, paint: 0xd7dbd8, reach: 380 },
  },
  make = (g, n) => {
    const I = new THREE.InstancedMesh(g, mats.car, n);
    I.castShadow = I.receiveShadow = true;
    I.frustumCulled = false;
    I.count = 0;
    scene.add(I);
    return I;
  },
  mesh = {
    bus: make(bus, 12),
    tram: make(tram, 12),
    head: make(tramHead, 12),
    carriage: make(carriage, 48),
    bellows: make(bellows, 24),
  },
  lines = timetable.lines.map(l => measure(l, [136800, 455860])),
  held = new Map(),
  o = new THREE.Object3D(),
  col = new THREE.Color();
let list = [],
  tick = 0,
  ride = -1e6;
function put(I, at, a, hex, flip = false) {
  if (I.count >= I.instanceMatrix.count) return;
  o.position.set(at.x, at.y, at.z);
  o.rotation.set(at.p ?? 0, a + (flip ? Math.PI : 0), 0, 'YXZ');
  o.scale.setScalar(1);
  o.updateMatrix();
  I.setMatrixAt(I.count, o.matrix);
  I.setColorAt(I.count++, col.setHex(hex));
}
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
  if ((tick -= dt) < 0) {
    tick = 1.5;
    list = [];
    for (const l of lines) {
      const K = KINDS[l.type];
      if (X < l.box[0] - K.reach || X > l.box[2] + K.reach || Y < l.box[1] - K.reach || Y > l.box[3] + K.reach)
        continue;
      for (const r of runs(l, now, K.speed, K.dwell)) list.push({ l, K, start: r, key: `${l.id},${r}` });
    }
  }
  traffic.length = 0;
  for (const m of Object.values(mesh)) m.count = 0;
  for (const q of list) {
    const h = held.get(q.key) ?? 0,
      s = along(q.l, now - q.start - h, q.K.speed, q.K.dwell);
    if (s == null) {
      held.delete(q.key);
      continue;
    }
    const A = q.l.at(s.d),
      x = A[0] - origin.x,
      z = origin.y - A[1];
    if (Math.hypot(x - focus.x, z - focus.z) > q.K.reach) continue;
    const a = Math.atan2(-A[2], A[3]);
    // for who stands in the way it waits; a train does not
    if (q.l.type != 2 && s.v > 0 && blocked(x, z, a, P, q)) held.set(q.key, h + dt);
    const v = s.v;
    if (q.l.type != 2) traffic.push({ x, z, a, v, key: q.key, tram: q.l.type == 0 });
    q.K.parts.forEach((part, i) => {
      const f = q.l.type == 3 ? 3.5 : q.K.gap * 0.36,
        b0 = q.l.at(s.d - i * q.K.gap + f),
        b1 = q.l.at(s.d - i * q.K.gap - f),
        px = (b0[0] + b1[0]) / 2 - origin.x,
        pz = origin.y - (b0[1] + b1[1]) / 2,
        yaw = Math.atan2(-(b0[0] - b1[0]), b0[1] - b1[1]),
        y0 = ground(b0[0] - origin.x, origin.y - b0[1], q.y),
        y1 = ground(b1[0] - origin.x, origin.y - b1[1], q.y),
        y = y0 == null || y1 == null ? (y0 ?? y1 ?? q.y ?? 0) : (y0 + y1) / 2,
        tilt = y0 == null || y1 == null ? 0 : Math.atan2(y0 - y1, 2 * f);
      if (!i) q.y = y + 1;
      if (i && q.l.type == 3) return;
      const at = { x: px, y: y + 0.02, z: pz, p: Math.abs(tilt) < 0.15 ? tilt : 0 },
        I = part == 3 ? mesh.bus : Math.abs(part) == 1 ? mesh.head : part == 0 ? mesh.tram : mesh.carriage;
      put(I, at, yaw, q.K.paint, i == q.K.parts.length - 1 && i > 0);
      if (i) traffic.push({ x: px, z: pz, a: yaw, v, key: q.key });
    });
  }
  for (const m of Object.values(mesh)) {
    m.visible = m.count > 0;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
function blocked(x, z, a, P, self) {
  const fx = -Math.sin(a),
    fz = -Math.cos(a),
    test = (X, Z, near, far, wide) => {
      const f = (X - x) * fx + (Z - z) * fz,
        s = (X - x) * fz - (Z - z) * fx;
      return f > near && f < far && Math.abs(s) < wide;
    };
  if (game.mode == 'play' && !P.swim && test(P.x, P.z, 2, 15, 1.9)) return true;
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
    if (Math.abs(f) < 6 && Math.abs(s) < 1.65 && Math.abs(P.y - (floor(t.x, t.z, P.y + 1).h ?? P.y)) < 2) {
      const d = (1.65 - Math.abs(s)) * (Math.sign(s) || 1);
      P.x += -fz * d;
      P.z += fx * d;
      hit = true;
    }
  }
  return hit;
}
