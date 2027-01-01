import * as THREE from 'three';
import { $ } from '../dom.js';
import { clamp, lerp } from '../math.js';
import { focus, game, happened, origin } from '../state.js';
import { floor, free, hit, ladders, out, place, stream, tiles } from '../world/tiles.js';
import { resetPeople } from '../life/people.js';
import { audio } from '../audio.js';
import { DEPTH } from '../config.js';
import { U } from '../render/uniforms.js';
import { field, level, waterAt, waterHeight } from '../water/index.js';
import { bubbles, splash } from '../water/splash.js';
import { shove } from '../water/float.js';
import { crash, plunge } from '../audio.js';
import { EYES, landing, swimStep, TALL } from './swim.js';
import { aboard, ashore, my, seatOf, steer, swimmer } from '../water/boats.js';
import { BOATS } from '../water/hull.js';
import { own, park, rideOn } from './bike.js';
import { toast } from '../ui/toast.js';
import { settings } from '../settings.js';
import { joy, keys } from './input.js';
import { aisle } from './ride.js';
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
  air: false, // jumped, and not down yet
  swim: 0, // how much of the body is under water
  climb: null, // on the way out of the water
  ride: null, // in a bus, a tram or a train: see ride.js
  hop: null, // the eye on its way from one seat to another
};
/** Seen from behind, or through one's own eyes. */
export const view = { third: false };
export function setBike(b) {
  P.bike = b;
  P.v = 0;
  P.steer = 0;
  own.fall = 0;
}
export function goTo(x, y) {
  if (Math.hypot(x - origin.x, y - origin.y) > 4000) {
    Object.assign(origin, { x: Math.round(x), y: Math.round(y) });
    for (const t of tiles.values()) place(t);
  }
  P.x = x - origin.x;
  P.z = origin.y - y;
  P.vx = P.vz = P.v = P.swim = 0;
  P.climb = P.ride = null;
  focus.x = P.x;
  focus.z = P.z;
  game.pendingSpot = true;
  resetPeople();
  stream();
}
export function begin(bike) {
  $('start').classList.add('off');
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
  P.y = floor(x, z, P.climb ? P.climb.b[1] : 1e3).h;
  P.vy = 0;
  P.swim = 0;
  P.air = false;
}
export function move(dt) {
  const k = (...c) => (c.some(q => keys.has(q)) ? 1 : 0);
  let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - joy.y,
    s = k('KeyD') - k('KeyA') + joy.x,
    turn = k('ArrowLeft') - k('ArrowRight');
  const run = k('ShiftLeft', 'ShiftRight'),
    sn = Math.sin(P.yaw),
    cs = Math.cos(P.yaw);
  if (U.ice.value && (my.boat || P.swim) && !P.climb) {
    // it froze over while we were in it
    if (my.boat) disembark();
    P.swim = 0;
    P.y = Math.max(P.y, level);
  }
  if (P.climb && !P.swim) return climbing(dt);
  if (P.ride) {
    P.yaw += turn * dt * 1.9;
    return aisle(dt, f, s);
  }
  if (my.boat) return sail(dt, f, s - turn, k('KeyE') - k('KeyQ'));
  if (P.swim) {
    P.yaw += turn * dt * 1.9;
    return swimming(dt, f, s, run, k('Space') || joy.up, k('KeyC', 'ControlLeft'));
  }
  if (P.bike) {
    if (own.fall) {
      // down on the ground for a moment
      own.fall = Math.min(1, own.fall + dt * 2.6);
      P.v *= Math.exp(-4 * dt);
      if ((own.down += dt) > 1.5) {
        setBike(false);
        park(P);
      }
      f = s = turn = 0;
    }
    const why = rideOn(P, f, run, dt);
    if (why && !own.fall) {
      own.fall = 0.01;
      own.down = 0;
      crash(P.v);
      toast(why[0], why[1], 4000);
    }
    P.steer = lerp(P.steer, clamp(turn - s, -1, 1), Math.min(1, dt * 6));
    // a turn needs speed, and at speed it gets wide
    P.yaw += P.steer * dt * clamp(Math.abs(P.v) * 0.5, 0, 1.5) * (1 - 0.035 * Math.abs(P.v));
    P.vx = -sn * P.v;
    P.vz = -cs * P.v;
  } else {
    P.yaw += turn * dt * 1.9;
    P.steer = 0;
    const l = Math.max(1, Math.hypot(f, s)),
      sp = run ? 6.5 : 3;
    f *= sp / l;
    s *= sp / l;
    // on the ice one glides, and goes faster than on foot
    const ice = U.ice.value > 0.5 && floor(P.x, P.z, P.y).c == 1,
      grip = Math.min(1, dt * (ice ? (f || s ? 0.9 : 0.25) : 10)),
      far = ice ? 2.1 : 1;
    P.vx = lerp(P.vx, (-sn * f + cs * s) * far, grip);
    P.vz = lerp(P.vz, (-cs * f - sn * s) * far, grip);
  }
  // someone in the air or in the water may go where there is water; on a bike the quay is not a wall either
  const over = P.air ? (x, z) => near(x, z) : null,
    nx = P.x + P.vx * dt,
    nz = P.z + P.vz * dt;
  if (hit(P.x, P.z, P.y, 0.25, true, over)) {
    if (waterAt(P.x, P.z) != null || P.air) {
      // too close to a quay while falling: slide away from it
      const [a, b] = out(P.x, P.z, P.y);
      P.x += a * dt * 2.5;
      P.z += b * dt * 2.5;
    } else {
      const p = free(P.x, P.z);
      if (p) land(...p);
    }
  } else if (!hit(nx, nz, P.y, 0.35, true, over)) {
    P.x = nx;
    P.z = nz;
  } else if (!hit(nx, P.z, P.y, 0.35, true, over)) {
    P.x = nx;
    P.vz = 0;
    P.v *= 0.96;
  } else if (!hit(P.x, nz, P.y, 0.35, true, over)) {
    P.z = nz;
    P.vx = 0;
    P.v *= 0.96;
  } else {
    P.vx = P.vz = 0;
    P.v *= 0.3;
  }
  const { c, h } = floor(P.x, P.z, P.y);
  if (c == 1 && !U.ice.value) {
    // over the edge: down, until the water takes over
    P.vy -= 9.8 * dt;
    P.y += P.vy * dt;
    if (P.y < h) enter();
  } else if (P.air || P.y > h + 0.3 || P.vy < 0) {
    // feet on the ground: up a step at once, down with gravity
    P.vy -= 9.8 * dt;
    P.y = Math.max(h, P.y + P.vy * dt);
    if (P.y == h) {
      P.vy = 0;
      P.air = false;
    }
  } else P.y = lerp(P.y, h, Math.min(1, dt * 14));
  const sp = Math.hypot(P.vx, P.vz);
  P.bob += sp * dt * (P.bike ? 1.1 : 3.6);
  return sp;
}
/** Whether there is water within a metre and a half. */
function near(x, z) {
  for (let i = 0; i < 8; i++)
    if (waterAt(x + Math.cos(i * 0.785) * 1.5, z + Math.sin(i * 0.785) * 1.5) != null) return true;
  return false;
}
export function jump() {
  if (game.mode != 'play' || P.ride || P.swim || P.air || P.bike || P.vy < 0) return;
  P.air = true;
  P.vy = 4.3;
}
function enter() {
  const speed = Math.hypot(P.vy, P.vx * 0.5, P.vz * 0.5);
  P.air = false;
  P.swim = 0.01;
  if (P.bike) {
    setBike(false);
    park(P, true);
    toast('There goes your bike', 'It lies on the bottom now. From the quay you can fish it up.', 6000);
  }
  splash(P.x, P.z, speed);
  shove(P.x, P.z, speed * 0.06);
  plunge(speed);
  U.wet.value = 1;
  happened.splash = { x: P.x, z: P.z, t: U.time.value };
}
/** In a boat: the keys go to the boat, the eye goes along. */
function sail(dt, f, s, lean) {
  const b = my.boat,
    a = b.a;
  steer(dt, f, clamp(s, -1, 1), lean);
  P.yaw += turnOf(a);
  P.x = b.x;
  P.z = b.z;
  P.y = b.y;
  P.vx = b.vx;
  P.vz = b.vz;
  P.swim = 0;
  return Math.hypot(b.vx, b.vz);
}
let heading = null;
/** How far the boat has turned since the last time. */
function turnOf(a) {
  const d = heading == null ? 0 : Math.atan2(Math.sin(a - heading), Math.cos(a - heading));
  heading = a;
  return d;
}
export const hop = () => (P.hop = { t: 0, x: eye.x, y: eye.y, z: eye.z });
export function embark(boat) {
  hop();
  setBike(false);
  P.swim = P.v = P.vx = P.vz = P.vy = 0;
  P.climb = null;
  P.air = false;
  aboard(boat);
  heading = null;
  P.yaw = boat.a + Math.PI;
  P.pitch = -0.08;
  swimmer(null);
  toast(...HELP[boat.kind]);
}
const HELP = {
  canoe: [
    'Canoe',
    'W paddles in turns, A and D on one side, S backwards. Lean with Q and E, but not too far. F steps out.',
    8000,
  ],
  pedalo: ['Pedal boat', 'W and S pedal, A and D steer. You will not tip it over. F steps out.', 7000],
  sloop: ['Electric sloop', 'W and S set the throttle, which stays there. A and D turn the wheel. F steps out.', 8000],
};
/** Out of the boat: onto the quay when it is near, else into the water. */
export function disembark() {
  const b = my.boat;
  hop();
  ashore();
  const to = landing(b.x, b.z, level, floor, hit);
  if (to) {
    P.climb = null;
    land(to[0], to[2]);
    P.y = to[1];
  } else overboard(b);
}
export function overboard(b) {
  const s = BOATS[b.kind].wide + 0.45;
  P.x = b.x + Math.cos(b.a) * s;
  P.z = b.z - Math.sin(b.a) * s;
  if (waterAt(P.x, P.z) == null) ((P.x = b.x), (P.z = b.z));
  P.y = level - 1.2;
  P.swim = 0.5;
  P.vx = P.vz = P.vy = 0;
  U.wet.value = 1;
}
/** The canoe went over. */
export function capsize() {
  const b = my.boat;
  hop();
  ashore();
  overboard(b);
  toast('You went over', 'Swim to it and press F to try again.', 5000);
}
/** Off the ice. */
export function offIce() {
  if (!U.ice.value || P.swim || floor(P.x, P.z, P.y).c != 1) return null;
  const to = landing(P.x, P.z, level, floor, hit);
  return to && { text: 'climb onto the quay', run: () => climb([to[0], to[1], to[2]]) };
}
let last = 0,
  stuck = 0,
  rest = 0;
/** In the water. Steps of 1/60 s, whatever the frame rate. */
function swimming(dt, f, s, run, up, down) {
  if (P.climb) return climbing(dt);
  const sn = Math.sin(P.yaw),
    cs = Math.cos(P.yaw),
    dive = P.pitch < -0.35 || P.y + EYES < level - 0.3 ? Math.sin(P.pitch) : 0, // below water one swims where one looks
    l = Math.max(1, Math.hypot(f, s)),
    flat = Math.cos(P.pitch * (dive ? 1 : 0)),
    wish = {
      x: ((-sn * f * flat + cs * s) / l) * 1,
      z: ((-cs * f * flat - sn * s) / l) * 1,
      up: clamp(up - down + (f / l) * dive * 1.3, -1, 1),
    };
  rest += dt;
  while (rest >= 1 / 60) {
    rest -= 1 / 60;
    const top = waterHeight(P.x, P.z),
      ox = P.x,
      oz = P.z,
      was = P.y;
    P.swim = Math.max(0.01, swimStep(P, top, level - DEPTH, wish, run, 1 / 60));
    const X = P.x + P.vx / 60,
      Z = P.z + P.vz / 60,
      y = Math.min(P.y, level - 0.9), // the edge of a quay is out of reach, also for someone who bobs
      ok = (x, z) => !hit(x, z, y, 0.32, true);
    if (ok(X, Z)) {
      P.x = X;
      P.z = Z;
    } else if (ok(X, P.z)) ((P.x = X), (P.vz *= 0.5));
    else if (ok(P.x, Z)) ((P.z = Z), (P.vx *= 0.5));
    else {
      const [a, b] = out(P.x, P.z, y);
      P.x += a / 60;
      P.z += b / 60;
      P.vx = P.vz = 0;
    }
    // the body pushes water aside, less so when it is deeper down
    const deep = Math.max(0, 1 - Math.max(0, top - (P.y + TALL)) * 1.4);
    field.push(ox, oz, P.x, P.z, 0.3, 0.2 * deep);
    if (Math.abs(P.y - was) > 0.004 && deep > 0.2)
      field.around(P.x, P.z, 0.6, (o, d2) => (field.h[o] += (P.y - was) * -0.5 * deep * Math.exp(-d2 * 4)));
    if (P.y + EYES > top) U.wet.value = Math.max(U.wet.value, last < 0 ? 1 : 0);
    last = P.y + EYES - top;
  }
  const sp = Math.hypot(P.vx, P.vz);
  P.bob += dt * (1.6 + sp * 2);
  if (last < 0 && Math.random() < dt * (P.vy < -2 ? 90 : 3))
    bubbles(P.x - sn * 0.3, P.y + EYES - 0.15, P.z - cs * 0.3, P.vy < -2 ? 5 : 3, 0.35);
  if ((f > 0 || up) && last > -0.6) leave(sn, cs);
  // a pond with nothing but steep sides: whoever keeps trying gets out in the end
  stuck = (f > 0 || up) && sp < 0.25 && last > -0.6 ? stuck + dt : 0;
  if (stuck > 5 && !P.climb) {
    const to = landing(P.x, P.z, level, floor, hit);
    if (to) climb(to);
    stuck = 0;
  }
  return sp;
}
/** Out of the water: up a ladder, or onto what is low enough straight ahead. */
function leave(sn, cs) {
  const list = ladders(P.x, P.z),
    l = list?.find(([a, b]) => Math.hypot(a - P.x, b - P.z) < 1.4);
  if (l) {
    const to = landing(l[0], l[1], level, floor, hit);
    if (to) return climb(to);
  }
  const { c, h } = floor(P.x - sn * 0.85, P.z - cs * 0.85, level + 0.5);
  // without a ladder a quay is too high; but where the map knows of no ladders, anything will do
  if (c == 1 || c == 9 || c == -1 || h - level > (list ? 1.25 : 4.5)) return;
  // a spot to stand on, a little further if there is a railing on the edge
  for (let d = 0.8; d < 2.2; d += 0.2) {
    const X = P.x - sn * d,
      Z = P.z - cs * d,
      o = floor(X, Z, level + 0.5);
    if (o.c != 1 && !hit(X, Z, o.h, 0.3)) return climb([X, o.h, Z]);
  }
}
function climb(to) {
  P.climb = { t: 0, for: 0.7 + Math.max(0, to[1] - level) * 0.45, a: [P.x, P.y, P.z], b: to };
  P.vx = P.vy = P.vz = 0;
}
function climbing(dt) {
  const c = P.climb;
  c.t = Math.min(1, c.t + dt / c.for);
  const y = Math.min(1, c.t / 0.75),
    q = clamp((c.t - 0.6) / 0.4, 0, 1);
  P.x = lerp(c.a[0], c.b[0], q * q * (3 - 2 * q));
  P.z = lerp(c.a[2], c.b[2], q * q * (3 - 2 * q));
  P.y = lerp(c.a[1], c.b[1], y * (2 - y)) + Math.sin(y * 9) * 0.03;
  if (c.t == 1) {
    land(P.x, P.z);
    P.climb = null;
  }
  return 0;
}
export const eye = new THREE.Vector3(),
  eQ = new THREE.Quaternion(),
  eE = new THREE.Euler(0, 0, 0, 'YXZ');
const back = new THREE.Vector3();
export function eyePose(sp, dt = 0) {
  const calm = settings.calm ? 0 : 1,
    bob = !calm ? 0 : P.swim ? 0.025 : Math.min(sp, 3) * (P.bike ? 0 : 0.012),
    sn = Math.sin(P.yaw),
    cs = Math.cos(P.yaw);
  let roll = P.swim ? Math.sin(P.bob * 0.5) * 0.02 : 0,
    pitch = P.pitch;
  if (my.boat && game.mode == 'play') {
    const b = my.boat,
      d = P.yaw - b.a - Math.PI;
    seatOf(eye, dt);
    roll = -(b.r * Math.cos(d) - b.p * Math.sin(d)) * 0.8;
    pitch += (b.p * Math.cos(d) + b.r * Math.sin(d)) * 0.8;
  } else if (P.bike) {
    const t = own.tilt + own.fall * 1.25,
      sit = 0.42, // a little behind the shoulders, so the handlebar is in view
      hum = (own.hum ?? 0) * (Math.sin(U.time.value * 71) + Math.sin(U.time.value * 97 + 1)) * (view.third ? 0 : calm);
    eye.set(
      P.x - cs * Math.sin(t) * 1.7 + sn * sit,
      P.y + (view.third ? 1.74 : 1.66) * Math.cos(t) + own.shake + hum,
      P.z + sn * Math.sin(t) * 1.7 + cs * sit,
    );
    roll = t * (own.fall ? 1 : 0.75) * (calm || 0.15);
    pitch -= own.brake * 0.035;
  } else eye.set(P.x, P.y + EYES + Math.sin(P.bob) * bob, P.z);
  eE.set(pitch, P.yaw, roll);
  eQ.setFromEuler(eE);
  if (P.hop) {
    // a step or a jump from one place to the other
    P.hop.t = Math.min(1, P.hop.t + dt / 0.7);
    const t = P.hop.t,
      k = t * t * (3 - 2 * t);
    eye.set(lerp(P.hop.x, eye.x, k), lerp(P.hop.y, eye.y, k) + Math.sin(t * Math.PI) * 0.25, lerp(P.hop.z, eye.z, k));
    if (t == 1) P.hop = null;
  }
  seen.copy(eye);
  if (view.third && game.mode == 'play') {
    // behind and above, as far as the walls allow
    const far = P.ride ? P.ride.far : my.boat ? 6 : P.bike ? 4.2 : 3.2;
    if (P.ride) eye.y += 1.2;
    back.set(0, 0, 1).applyEuler(new THREE.Euler(P.pitch - 0.12, P.yaw, 0, 'YXZ'));
    let d = 0.3;
    for (; d < far; d += 0.25) {
      const x = eye.x + back.x * d,
        z = eye.z + back.z * d,
        g = floor(x, z, eye.y);
      if (!P.ride && (g.c == 9 || g.c == -1)) break;
      if (P.ride ? g.c != 9 && eye.y + back.y * d < g.h + 0.5 : eye.y + 0.25 + back.y * d < g.h + 0.35) break;
    }
    d = Math.max(0.3, d - 0.35);
    seen.addScaledVector(back, d);
    seen.y += 0.25;
  }
}
/** Where the camera stands; the eye itself, unless seen from behind. */
export const seen = new THREE.Vector3();
