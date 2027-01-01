// Sailing: the boat you are in, and the others that are under way.
import * as THREE from 'three';
import { clamp, lerp } from '../math.js';
import { game } from '../state.js';
import { camera, scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { knock, plunge } from '../audio.js';
import { crew, drawFigure, someone } from '../life/figure.js';
import { pose, sit } from '../life/pose.js';
import { U } from '../render/uniforms.js';
import { floor } from '../world/tiles.js';
import { field, level, waterAt, waterHeight } from './index.js';
import { boats, moor, SHAPES, unmoor } from './float.js';
import { BOATS, bounce, hull, sailStep } from './hull.js';
import { paddle, tour } from './craft.js';
import { splash } from './splash.js';

/** The boat of the player, or null. */
export const my = { boat: null, go: { push: 0, side: 0, rudder: 0, lean: 0 }, stroke: 0, hand: 0, low: 0 };
const mesh = (g, m = mats.prop) => {
  const M = new THREE.Mesh(g, m);
  M.castShadow = M.receiveShadow = true;
  M.visible = false;
  scene.add(M);
  return M;
};
const shown = Object.fromEntries(Object.entries(SHAPES).map(([k, g]) => [k, mesh(g())])),
  blade = mesh(paddle()),
  cruiser = mesh(tour()),
  NAMES = { canoe: 'the canoe', pedalo: 'the pedal boat', sloop: 'the sloop' };
/** Room between the water and what hangs over it: a bridge, mostly. 99 under the open sky. */
export function headroom(x, z) {
  const g = floor(x, z);
  return g.c == 1 || g.c == 9 ? 99 : g.h - 0.5 - level;
}
const wet = (x, z) => {
  const h = waterAt(x, z);
  return h != null && Math.abs(h - level) < 0.4 && headroom(x, z) > 0.75;
};
/** What the player could step into: { text, run }. */
export function boarding(P, take) {
  let best = null,
    d = 3.6;
  for (const b of boats) {
    const q = Math.hypot(b.x - P.x, b.z - P.z) - BOATS[b.kind].wide;
    if (q < d && P.y - level < 5) ((d = q), (best = b));
  }
  return best && { text: `step into ${NAMES[best.kind]}`, run: () => take(best) };
}
export function aboard(b) {
  unmoor(b);
  my.boat = hull(b.kind, b.x, b.z, b.a, b.y);
  my.boat.tone = b.tone;
  my.stroke = 0;
}
/** Leaves the boat where it is. */
export function ashore() {
  const b = my.boat;
  my.boat = null;
  shown[b.kind].visible = blade.visible = false;
  moor(b);
}
/** Keys to what the boat does. a: -1 left to 1 right. */
export function steer(dt, f, a, lean) {
  const b = my.boat,
    go = my.go;
  go.lean = lerp(go.lean, -lean, Math.min(1, dt * 3));
  if (b.kind == 'canoe') {
    // A paddles on the left, which sends the bow to the right; W takes turns
    const want = f || a ? 1 : 0;
    if (want && my.stroke <= 0) {
      my.stroke = 1;
      my.hand = a ? (a < 0 ? 1 : -1) : my.hand > 0 ? -1 : 1;
      my.back = f < 0;
      my.dip = false;
    }
    my.stroke = Math.max(0, my.stroke - dt / 0.82);
    const t = 1 - my.stroke,
      pull = my.stroke > 0 && t < 0.58 ? Math.sin((t / 0.58) * Math.PI) : 0;
    go.push = pull * (my.back ? -0.8 : a && !f ? 0.75 : 1) * 1.15;
    go.side = -pull * my.hand * (my.back ? -1 : 1) * (a ? 105 : 42);
    go.rudder = 0;
    // each stroke rocks it a little
    go.lean += pull * my.hand * dt * 0.35;
    if (pull > 0.5 && !my.dip) {
      my.dip = true;
      const s = my.hand * 0.55;
      field.drop(
        b.x + Math.cos(b.a) * s + Math.sin(b.a) * 0.3,
        b.z - Math.sin(b.a) * s + Math.cos(b.a) * 0.3,
        0.16,
        0.05,
      );
      plunge(0.4);
    }
  } else if (b.kind == 'pedalo') {
    go.push = lerp(go.push, f, Math.min(1, dt * 2));
    go.rudder = lerp(go.rudder, -a, Math.min(1, dt * 4));
    go.side = -a * 40 * Math.abs(go.push);
    my.stroke = (my.stroke + go.push * dt * 5) % 6.2832;
  } else {
    // the throttle stays where it is put
    go.push = clamp(go.push + f * dt * 0.9, -0.45, 1);
    if (!f && Math.abs(go.push) < 0.08) go.push = lerp(go.push, 0, dt * 3);
    go.rudder = lerp(go.rudder, -a, Math.min(1, dt * 2.5));
    go.side = -a * 160;
  }
}
let quiet = 0;
/** One step of the waves. Returns true when the boat has gone over. */
export function sailing(dt) {
  const b = my.boat;
  if (b) {
    const x = b.x,
      z = b.z,
      S = BOATS[b.kind];
    sailStep(b, waterHeight, my.go, dt);
    const hard = bounce(b, wet);
    quiet -= dt;
    if (hard > 0.25 && quiet < 0) {
      quiet = 0.35;
      knock(hard, b.kind == 'sloop' ? 0.7 : 1);
      if (b.kind == 'sloop') my.go.push *= 0.3;
    }
    for (const o of boats) hitBoat(b, S.mass, o);
    // the bow pushes water up, and it closes behind the stern
    const sn = Math.sin(b.a),
      cs = Math.cos(b.a),
      u = Math.hypot(b.vx, b.vz),
      deep = S.draft * 0.5;
    if (u > 0.05)
      for (const f of [0.7, 0, -0.75])
        field.push(
          x + sn * S.half * f,
          z + cs * S.half * f,
          b.x + sn * S.half * f,
          b.z + cs * S.half * f,
          S.wide * (f ? 0.75 : 1),
          deep * (f > 0 ? 1.1 : 0.8),
        );
    if (b.kind != 'canoe' && Math.abs(my.go.push) > 0.1)
      field.around(b.x - sn * S.half * 1.15, b.z - cs * S.half * 1.15, 0.5, (o, d2) => {
        field.foam[o] = Math.min(1, field.foam[o] + Math.abs(my.go.push) * dt * 5 * Math.exp(-d2 * 3));
        field.h[o] += Math.sin(U.time.value * 23) * 0.002 * Math.abs(my.go.push);
        field.calm = false;
      });
    if (b.over) {
      splash(b.x, b.z, 3);
      plunge(3);
    }
  }
  for (const c of cruisers) cruise(c, dt);
  return !!b?.over;
}
/** Two boats that meet: both give way, the lightest the most. */
function hitBoat(b, mass, o) {
  const dx = o.x - b.x,
    dz = o.z - b.z,
    reach = BOATS[b.kind].half + BOATS[o.kind].half;
  if (dx * dx + dz * dz > reach * reach) return;
  const A = axis(b),
    B = axis(o);
  for (const p of A)
    for (const q of B) {
      const ex = q[0] - p[0],
        ez = q[1] - p[1],
        d = Math.hypot(ex, ez) || 1e-3,
        gap = p[2] + q[2] - d;
      if (gap <= 0) continue;
      const nx = ex / d,
        nz = ez / d,
        m = BOATS[o.kind].mass,
        v = (o.vx - b.vx) * nx + (o.vz - b.vz) * nz;
      b.x -= (nx * gap * m) / (m + mass);
      b.z -= (nz * gap * m) / (m + mass);
      o.x += (nx * gap * mass) / (m + mass);
      o.z += (nz * gap * mass) / (m + mass);
      if (v < 0) {
        const j = (-1.3 * v) / (1 / m + 1 / mass);
        b.vx -= (nx * j) / mass;
        b.vz -= (nz * j) / mass;
        o.vx += (nx * j) / m;
        o.vz += (nz * j) / m;
        o.vr += 0.3 * v;
        b.va += ((p[0] - b.x) * nz - (p[1] - b.z) * nx) * j * -0.0004;
        if (v < -0.3 && quiet < 0) ((quiet = 0.35), knock(-v, 0.8));
      }
      return;
    }
}
/** A hull as three circles: [x, z, radius]. */
const axis = b => {
  const { half, wide } = BOATS[b.kind];
  return [-0.62, 0, 0.62].map(f => [
    b.x + Math.sin(b.a) * half * f,
    b.z + Math.cos(b.a) * half * f,
    wide * (f > 0 ? 0.85 : 1),
  ]);
};

// --- others under way: a tour boat and a sloop with friends, that keep to the right and look for open water
const cruisers = [
  {
    kind: 'tour',
    half: 5.7,
    wide: 1.35,
    speed: 1.35,
    seats: [
      [-0.72, 1.55],
      [0.72, 1.55],
      [-0.72, 0.4],
      [0.72, 0.4],
      [-0.72, -0.75],
      [0.72, -1.9],
      [-0.72, 2.7],
      [0, -5.1],
    ],
  },
  {
    kind: 'party',
    half: 2.8,
    wide: 1.05,
    speed: 1.7,
    seats: [
      [0.3, -2.2],
      [-0.45, -2.2],
      [-0.5, 0.55],
      [0.4, 0.55],
    ],
  },
].map(c => ({
  ...c,
  on: false,
  x: 0,
  z: 0,
  y: 0,
  a: 0,
  goal: 0,
  v: 0,
  p: 0,
  r: 0,
  t: 0,
  far: 0,
  people: c.seats.map(() => someone()),
}));
const room = (x, z, a, w) =>
  wet(x, z) && wet(x + Math.cos(a) * w, z - Math.sin(a) * w) && wet(x - Math.cos(a) * w, z + Math.sin(a) * w);
const ahead = (c, a, max) => {
  let d = 1;
  while (d < max && room(c.x + Math.sin(a) * d, c.z + Math.cos(a) * d, a, c.wide * 0.85)) d += 1;
  return d;
};
/** Now and then: puts a boat back near (x, z) when it has sailed off. */
export function launch(x, z) {
  for (const c of cruisers) {
    if (c.on && Math.hypot(c.x - x, c.z - z) < 110) continue;
    c.on = false;
    if (level == null) continue;
    for (let k = 0; k < 14 && !c.on; k++) {
      const a = Math.random() * 6.283,
        r = 25 + Math.random() * 60;
      c.x = x + Math.cos(a) * r;
      c.z = z + Math.sin(a) * r;
      for (let h = 0; h < 6.2; h += 0.35)
        if (room(c.x, c.z, h, c.wide) && ahead(c, h, 16) > 15 && ahead(c, h + Math.PI, 8) > 7) {
          Object.assign(c, { on: true, a: h, goal: h, v: 0, y: level });
          break;
        }
    }
  }
}
function cruise(c, dt) {
  if (!c.on) return;
  if ((c.t -= dt) < 0) {
    c.t = 0.3;
    let best = -1e9,
      to = c.goal;
    const nose = { x: c.x, z: c.z, wide: c.wide };
    for (const d of [0, 0.12, -0.12, 0.3, -0.3, 0.55, -0.55, 0.9, -0.9, 1.4, -1.4]) {
      const f = ahead(nose, c.a + d, 26),
        s = f - Math.abs(d) * 5;
      if (s > best) ((best = s), (to = c.a + d), (c.far = f));
    }
    // keep to starboard: a little to the right while there is room
    if (c.far > 9 && ahead({ ...nose, x: c.x - Math.cos(c.a) * 1.4, z: c.z + Math.sin(c.a) * 1.4 }, c.a, 10) > 9)
      to -= 0.05;
    c.goal = best < 3 ? c.a + 1.5 : to;
    // it waits for who is in the way
    const P = my.boat ?? c.swimmer;
    c.stop = false;
    if (P) {
      const dx = P.x - c.x,
        dz = P.z - c.z,
        f = dx * Math.sin(c.a) + dz * Math.cos(c.a),
        s = dx * Math.cos(c.a) - dz * Math.sin(c.a);
      c.stop = f > 0 && f < c.half + 5 && Math.abs(s) < c.wide + 1.2;
    }
  }
  const turn = clamp(Math.atan2(Math.sin(c.goal - c.a), Math.cos(c.goal - c.a)), -0.5, 0.5) * 0.45,
    x = c.x,
    z = c.z;
  c.v += ((c.stop ? 0 : c.speed * clamp(c.far / 10, 0.25, 1)) - c.v) * dt * 0.7;
  c.a += turn * Math.min(1, c.v + 0.2) * dt;
  c.x += Math.sin(c.a) * c.v * dt;
  c.z += Math.cos(c.a) * c.v * dt;
  if (!wet(c.x, c.z)) {
    // stuck after all: another one will come
    c.on = false;
    return;
  }
  const sn = Math.sin(c.a),
    cs = Math.cos(c.a),
    bow = waterHeight(c.x + sn * c.half * 0.6, c.z + cs * c.half * 0.6),
    stern = waterHeight(c.x - sn * c.half * 0.6, c.z - cs * c.half * 0.6);
  c.y += ((bow + stern) / 2 - c.y) * Math.min(1, dt * 5);
  c.p += ((bow - stern) / (c.half * 1.2) - c.p) * dt * 3;
  c.r += (-turn * c.v * 0.12 + Math.sin(U.time.value * 1.1 + c.half) * 0.012 - c.r) * dt * 2;
  for (const f of [0.75, 0, -0.75])
    field.push(
      x + sn * c.half * f,
      z + cs * c.half * f,
      c.x + sn * c.half * f,
      c.z + cs * c.half * f,
      c.wide * 0.85,
      0.12,
    );
  // who swims is pushed aside
  const P = c.swimmer;
  if (P && !my.boat) {
    const dx = P.x - c.x,
      dz = P.z - c.z,
      f = clamp(dx * sn + dz * cs, -c.half, c.half),
      ex = dx - sn * f,
      ez = dz - cs * f,
      d = Math.hypot(ex, ez) || 1;
    if (d < c.wide + 0.3) ((P.x += (ex / d) * (c.wide + 0.3 - d)), (P.z += (ez / d) * (c.wide + 0.3 - d)));
  }
}
export const swimmer = P => cruisers.forEach(c => (c.swimmer = P));

// --- drawing
const o = new THREE.Object3D(),
  v = new THREE.Vector3(),
  p = pose(),
  party = mesh(SHAPES.sloop(), mats.prop);
const seat = (M, x, y, z) => v.set(x, y, z).applyMatrix4(M);
/** Where the player sits: fills `eye`, lower under a bridge. */
export function seatOf(eye, dt) {
  const b = my.boat,
    S = BOATS[b.kind];
  let room = 99;
  for (const f of [-0.5, 0.3, 1.2]) room = Math.min(room, headroom(b.x + Math.sin(b.a) * f, b.z + Math.cos(b.a) * f));
  my.low = lerp(my.low, clamp(S.eye - (room - 0.2), 0, S.eye - 0.5), Math.min(1, dt * 6));
  place(b);
  return eye.copy(seat(o.matrix, b.kind == 'pedalo' ? 0.36 : b.kind == 'sloop' ? 0.3 : 0, S.eye - my.low, S.seat));
}
function place(b) {
  o.position.set(b.x, b.y, b.z);
  // + roll lifts port; + pitch lifts the bow
  o.rotation.set(-b.p, b.a, b.r, 'YXZ');
  o.scale.setScalar(1);
  o.updateMatrix();
}
export function drawBoats() {
  const b = my.boat;
  for (const [k, M] of Object.entries(shown)) M.visible = b?.kind == k && game.mode == 'play';
  blade.visible = b?.kind == 'canoe' && game.mode == 'play';
  if (b) {
    place(b);
    shown[b.kind].matrixAutoUpdate = false;
    shown[b.kind].matrix.copy(o.matrix);
    shown[b.kind].matrixWorldNeedsUpdate = true;
    if (b.kind == 'canoe') {
      // the blade goes in at the front, comes out behind, and swings back through the air
      const t = 1 - my.stroke,
        pull = t < 0.58 ? t / 0.58 : 1 - (t - 0.58) / 0.42,
        up = t < 0.58 || my.stroke == 0 ? 0 : Math.sin(((t - 0.58) / 0.42) * Math.PI),
        way = my.back ? -1 : 1,
        h = my.hand || 1,
        idle = my.stroke == 0;
      const B = new THREE.Object3D(),
        y = idle ? 0.62 : 0.86 + up * 0.14,
        ahead = idle ? 0.34 : 0.34 + way * (0.16 - pull * 0.32),
        swing = idle ? 0.5 : way * (-0.5 + pull * 1),
        tilt = h * (idle ? 1.25 : 0.58 + up * 0.4);
      B.position.set(h * -0.12, y, S0 + ahead);
      B.rotation.set(swing, 0, tilt, 'YXZ');
      my.lunge = idle ? 0 : way * (0.5 - pull);
      // where the hands go: the shoulders are 0.5 m above the seat
      const shoulder = 0.78,
        mid = 0.42 * Math.cos(tilt);
      my.grips = [
        [shoulder - y, ahead],
        [shoulder - y + mid * Math.cos(swing), ahead - mid * Math.sin(swing)],
      ];
      B.updateMatrix();
      blade.matrixAutoUpdate = false;
      blade.matrix.multiplyMatrices(o.matrix, B.matrix);
      blade.matrixWorldNeedsUpdate = true;
    }
  }
  for (const [c, M] of [
    [cruisers[0], cruiser],
    [cruisers[1], party],
  ]) {
    M.visible = c.on;
    if (!c.on) continue;
    place(c);
    M.matrixAutoUpdate = false;
    M.matrix.copy(o.matrix);
    M.matrixWorldNeedsUpdate = true;
  }
}
const S0 = BOATS.canoe.seat;
/** People on board of the others. */
crew.push(() => {
  for (const c of cruisers) {
    if (!c.on || Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 90) continue;
    place(c);
    const M = o.matrix.clone();
    c.seats.forEach(([x, z], i) => {
      seat(M, x, 0.02, z);
      const d = v.distanceTo(camera.position);
      p.yaw = 0.7 * Math.sin(U.time.value * 0.23 + i * 2);
      p.nod = 0;
      sit(p, U.time.value + i * 3, 0.46);
      // who sits at the front of the sloop looks back at the others
      drawFigure(v.x, v.y, v.z, c.a + Math.PI + (c.kind == 'party' && i > 1 ? Math.PI : 0), c.people[i], p, d, 0);
    });
  }
});
