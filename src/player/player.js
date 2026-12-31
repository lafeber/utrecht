import * as THREE from 'three';
import { $ } from '../dom.js';
import { clamp, lerp } from '../math.js';
import { focus, game, origin } from '../state.js';
import { camera } from '../render/engine.js';
import { floor, free, hit, place, stream, tiles } from '../world/tiles.js';
import { resetPeople } from '../people.js';
import { audio } from '../audio.js';
import { cockpit } from './cockpit.js';
import { joy, keys } from './input.js';
export const P = {
  x: 15,
  y: 0,
  vy: 0,
  z: 5,
  yaw: Math.PI / 2,
  pitch: 0.12,
  v: 0,
  vx: 0,
  vz: 0,
  bike: false,
  bob: 0,
  steer: 0,
};
export const from = new THREE.Vector3(),
  fromQ = new THREE.Quaternion();
export function setBike(b) {
  P.bike = b;
  cockpit.visible = b && game.mode == 'play';
  $('bBike').textContent = b ? 'Walk' : 'Take the bike';
}
export function goTo(x, y) {
  if (Math.hypot(x - origin.x, y - origin.y) > 4000) {
    Object.assign(origin, { x: Math.round(x), y: Math.round(y) });
    for (const t of tiles.values()) place(t);
  }
  P.x = x - origin.x;
  P.z = origin.y - y;
  P.vx = P.vz = P.v = 0;
  focus.x = P.x;
  focus.z = P.z;
  game.pendingSpot = true;
  resetPeople();
  stream();
}
export function begin(bike) {
  $('start').classList.add('off');
  from.copy(camera.position);
  fromQ.copy(camera.quaternion);
  game.landT = 0;
  game.mode = 'land';
  setBike(bike);
  $('c').focus();
  audio();
  try {
    $('c')
      .requestPointerLock?.()
      ?.catch?.(() => {});
  } catch {}
}
/** Puts the player on the ground at a spot. */
export function land(x, z) {
  P.x = x;
  P.z = z;
  P.y = floor(x, z).h;
  P.vy = 0;
}
export function move(dt) {
  const k = (...c) => (c.some(q => keys.has(q)) ? 1 : 0);
  let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - joy.y,
    s = k('KeyD') - k('KeyA') + joy.x,
    turn = k('ArrowLeft') - k('ArrowRight');
  const run = k('ShiftLeft', 'ShiftRight'),
    sn = Math.sin(P.yaw),
    cs = Math.cos(P.yaw);
  if (P.bike) {
    P.v += (f > 0 ? (run ? 9.5 : 6) - P.v : f < 0 ? -1.2 - P.v : -P.v) * dt * (f > 0 ? 0.7 : f < 0 ? 2.2 : 0.35);
    P.steer = lerp(P.steer, clamp(turn - s, -1, 1), Math.min(1, dt * 6));
    P.yaw += P.steer * dt * clamp(Math.abs(P.v) * 0.45, 0, 1.5);
    P.vx = -sn * P.v;
    P.vz = -cs * P.v;
  } else {
    P.yaw += turn * dt * 1.9;
    P.steer = 0;
    const l = Math.max(1, Math.hypot(f, s)),
      sp = run ? 6.5 : 3;
    f *= sp / l;
    s *= sp / l;
    P.vx = lerp(P.vx, -sn * f + cs * s, Math.min(1, dt * 10));
    P.vz = lerp(P.vz, -cs * f - sn * s, Math.min(1, dt * 10));
  }
  const stuck = hit(P.x, P.z, P.y, 0.25),
    nx = P.x + P.vx * dt,
    nz = P.z + P.vz * dt;
  if (stuck) {
    const p = free(P.x, P.z);
    if (p) land(...p);
  } else if (!hit(nx, nz, P.y)) {
    P.x = nx;
    P.z = nz;
  } else if (!hit(nx, P.z, P.y)) {
    P.x = nx;
    P.vz = 0;
    P.v *= 0.96;
  } else if (!hit(P.x, nz, P.y)) {
    P.z = nz;
    P.vx = 0;
    P.v *= 0.96;
  } else {
    P.vx = P.vz = 0;
    P.v *= 0.3;
  }
  // feet on the ground: up a step at once, down with gravity
  const { h } = floor(P.x, P.z, P.y);
  if (P.y > h + 0.3 || P.vy < 0) {
    P.vy -= 9.8 * dt;
    P.y = Math.max(h, P.y + P.vy * dt);
    if (P.y == h) P.vy = 0;
  } else P.y = lerp(P.y, h, Math.min(1, dt * 14));
  const sp = Math.hypot(P.vx, P.vz);
  P.bob += sp * dt * (P.bike ? 1.1 : 3.6);
  return sp;
}
export const eye = new THREE.Vector3(),
  eQ = new THREE.Quaternion(),
  eE = new THREE.Euler(0, 0, 0, 'YXZ');
export function eyePose(sp) {
  eye.set(P.x, P.y + (P.bike ? 1.72 : 1.68) + Math.sin(P.bob) * Math.min(sp, 3) * (P.bike ? 0.004 : 0.012), P.z);
  eE.set(P.pitch, P.yaw, P.bike ? P.steer * Math.min(P.v, 6) * 0.018 : 0);
  eQ.setFromEuler(eE);
}
