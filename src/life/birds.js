// Pigeons that walk about on squares and take off when somebody comes; a heron that fishes where it is quiet.
import * as THREE from 'three';
import { clamp, rnd } from '../math.js';
import { focus, game, happened } from '../state.js';
import { U } from '../render/uniforms.js';
import { cls, floor } from '../world/tiles.js';
import { waterAt } from '../water/index.js';
import { heron, pigeon } from './animals.js';
import { herd } from './moving.js';

const N = 26,
  flock = [],
  birds = herd(pigeon(), N),
  tall = herd(heron(), 1),
  o = new THREE.Object3D(),
  H = { on: false, x: 0, y: 0, z: 0, a: 0, fly: 0, wait: 0 };
for (let i = 0; i < N; i++)
  flock.push({
    i,
    x: 1e9,
    y: 0,
    z: 0,
    a: 0,
    fly: 0,
    t: rnd(9),
    tone: [0x7d8796, 0x69717f, 0x8f98a5, 0x4c525c, 0xa7a29a][i % 5],
  });
let spot = null,
  look = 0;
const walkable = (x, z) => {
  const c = cls(x, z);
  return c == 4 || c == 5 || c == 2 || c == 10;
};
/** A new place for the flock: an open spot, out of sight or far enough. */
function settle() {
  for (let k = 0; k < 12; k++) {
    const a = rnd(6.283),
      r = rnd(48, 16),
      x = focus.x + Math.cos(a) * r,
      z = focus.z + Math.sin(a) * r;
    let open = 0;
    for (let i = 0; i < 8; i++) if (walkable(x + Math.cos(i * 0.785) * 3.5, z + Math.sin(i * 0.785) * 3.5)) open++;
    if (open > 6) return { x, z };
  }
  return null;
}
function fish() {
  for (let k = 0; k < 20; k++) {
    const a = rnd(6.283),
      r = rnd(60, 22),
      x = focus.x + Math.cos(a) * r,
      z = focus.z + Math.sin(a) * r,
      g = floor(x, z);
    if (g.c != 2 && g.c != 4) continue;
    for (let i = 0; i < 8; i++) {
      const b = i * 0.785,
        h = waterAt(x - Math.sin(b) * 1, z - Math.cos(b) * 1);
      if (h != null && g.h - h < 2.2) return Object.assign(H, { on: true, x, y: g.h, z, a: b, fly: 0 });
    }
  }
}
export function moveBirds(dt, P) {
  const now = U.time.value,
    night = U.night.value > 0.6;
  birds.clear();
  tall.clear();
  if ((look -= dt) < 0) {
    look = 3;
    if (!spot || Math.hypot(spot.x - focus.x, spot.z - focus.z) > 75) {
      spot = settle();
      if (spot)
        for (const b of flock) {
          b.x = spot.x + rnd(3.5, -3.5);
          b.z = spot.z + rnd(3.5, -3.5);
          b.y = floor(b.x, b.z).h;
          b.a = rnd(6.283);
          b.fly = 0;
        }
    }
    if (!H.on || Math.hypot(H.x - focus.x, H.z - focus.z) > 90) {
      H.on = false;
      if (!night) fish();
    }
  }
  const near = game.mode == 'play',
    fast = near ? Math.hypot(P.vx, P.vz) : 0,
    splash = now - happened.splash.t < 0.5;
  if (spot && !night)
    for (const b of flock) {
      const dx = b.x - P.x,
        dz = b.z - P.z,
        d = near ? Math.hypot(dx, dz) : 99;
      if (
        !b.fly &&
        (d < 1.6 + fast * 0.55 || (splash && d < 30) || (flock[(b.i + 1) % N].fly > 0.25 && rnd() < dt * 5))
      ) {
        b.fly = 1e-3;
        b.a = Math.atan2(-dx, -dz) + rnd(0.9, -0.9);
        b.high = rnd(9, 5);
        b.stay = rnd(7, 4);
        b.turn = rnd(0.9, -0.9);
      }
      let swing = 0,
        tilt;
      b.t += dt;
      if (b.fly) {
        b.fly += dt;
        const v = Math.min(9, 2 + b.fly * 6),
          back = b.fly > b.stay;
        if (back) {
          // home again, or to where the flock has gone
          const g = Math.atan2(-(spot.x + Math.sin(b.i * 7) * 3 - b.x), -(spot.z + Math.cos(b.i * 5) * 3 - b.z));
          b.a += clamp(Math.atan2(Math.sin(g - b.a), Math.cos(g - b.a)), -1, 1) * dt * 2.5;
        } else b.a += b.turn * dt;
        b.x -= Math.sin(b.a) * v * dt;
        b.z -= Math.cos(b.a) * v * dt;
        const h = floor(b.x, b.z).h,
          home = Math.hypot(b.x - spot.x, b.z - spot.z);
        b.y +=
          ((back && home < 14 ? h + Math.max(0, home - 3) * 0.6 : Math.max(h, 0) + b.high) - b.y) *
          dt *
          (back ? 1.6 : 1.1);
        if (back && home < 4.5 && b.y < h + 0.6 && walkable(b.x, b.z)) {
          b.fly = 0;
          b.y = h;
        }
        swing = 0.25 + Math.sin(now * 34 + b.i) * 0.95;
        tilt = back ? 0.1 : 0.3 * Math.exp(-b.fly);
      } else {
        // a few steps, a peck
        const step = Math.sin(b.t * 0.9 + b.i) > 0.1;
        if (step) {
          b.a += Math.sin(b.t * 1.3 + b.i * 2) * dt * 1.5;
          const x = b.x - Math.sin(b.a) * 0.28 * dt,
            z = b.z - Math.cos(b.a) * 0.28 * dt;
          if (walkable(x, z) && Math.hypot(x - spot.x, z - spot.z) < 5.5) {
            b.x = x;
            b.z = z;
            b.y = floor(x, z).h;
          } else b.a += dt * 3;
        }
        tilt = step ? 0 : -0.75 * Math.max(0, Math.sin(b.t * 5 + b.i));
      }
      o.position.set(b.x, b.y, b.z);
      o.rotation.set(tilt, b.a, 0, 'YXZ');
      o.scale.setScalar(1.05);
      o.updateMatrix();
      // folded wings lie along the body: turned far down
      birds.put(o.matrix, { swing: b.fly ? swing : -1.45, paint: b.tone });
    }
  if (H.on) {
    const d = near ? Math.hypot(H.x - P.x, H.z - P.z) : 99;
    if (!H.fly && d < 7) H.fly = 1e-3;
    let swing = -1.5;
    if (H.fly) {
      H.fly += dt;
      const v = Math.min(8, 1 + H.fly * 3);
      H.x -= Math.sin(H.a) * v * dt;
      H.z -= Math.cos(H.a) * v * dt;
      H.a += 0.12 * dt;
      H.y += Math.min(3, H.fly * 2.2) * dt;
      swing = 0.15 + Math.sin(now * 8) * 0.6;
      if (H.fly > 16) H.on = false;
    }
    o.position.set(H.x, H.y, H.z);
    o.rotation.set(0, H.a, 0, 'YXZ');
    o.scale.setScalar(1);
    o.updateMatrix();
    tall.put(o.matrix, { swing });
  }
  birds.finish();
  tall.finish();
}

/** Where the pigeons are, and whether they are in the air. */
export const flockAt = () => {
  const b = spot && flock.find(q => Math.hypot(q.x - focus.x, q.z - focus.z) < 40);
  return b ? { x: b.x, z: b.z, up: b.fly > 0 } : null;
};
