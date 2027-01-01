// Everyone in the street: who walks, talks, sits, walks the dog or cycles, and what they do about you.
import * as THREE from 'three';
import { touch } from '../dom.js';
import { clamp, rnd } from '../math.js';
import { focus, game, happened } from '../state.js';
import { camera } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import { thingsNear } from '../props/scatter.js';
import { bicycle, cargoBike } from '../props/bicycle.js';
import { cls, floor } from '../world/tiles.js';
import { dog } from './animals.js';
import { clearFigures, crew, drawFigure, figures, finishFigures, someone } from './figure.js';
import { herd } from './moving.js';
import { gasp, phone, pose, ride, sit, stand, walk } from './pose.js';
import { traffic } from './traffic.js';

const N = touch ? { walk: 20, talk: 4, sit: 8, ride: 8 } : { walk: 44, talk: 8, sit: 16, ride: 20 };
/** How busy it is, as a factor; the settings for quality change it. */
export const crowd = { k: 1 };
const list = [],
  p = pose(),
  o = new THREE.Object3D(),
  bikesNear = herd(bicycle(true), 24),
  bikesFar = herd(bicycle(false), 40),
  cargo = herd(cargoBike(), 6),
  dogs = herd(dog(), 6);
let n = 0;
for (const [kind, count] of Object.entries(N))
  for (let i = 0; i < count; i++) {
    const u = rnd();
    list.push({
      kind,
      i: n++,
      rank: (i + 0.5) / count,
      look: someone(),
      mate: (kind == 'walk' && u < 0.3) || kind == 'talk' || (kind == 'ride' && u < 0.16) ? someone() : null,
      dog: kind == 'walk' && u > 0.9,
      phone: kind == 'walk' && u > 0.55 && u < 0.72 ? (u < 0.62 ? 'ear' : 'eyes') : null,
      cargo: kind == 'ride' && u > 0.9,
      paint: [0x1a1a1a, 0x1a1a1a, 0x1c3a2c, 0x24405e, 0x6e1f1f, 0x8a8d90, 0xb08a2e, 0x3f6f78, 0xc9c4b4][
        Math.floor(rnd(9))
      ],
      fur: [0x6b4426, 0x1d1a18, 0xd9cdb4, 0x9a6a3a, 0x8a8a88][Math.floor(rnd(5))],
      x: 1e9,
      y: 0,
      z: 0,
      a: 0,
      goal: 0,
      v: 0,
      s: 0,
      t: rnd(9),
      think: rnd(0.3),
      roll: 0,
      tilt: 0,
      on: false,
    });
  }
const may = (k, c) => (k == 'ride' ? c == 5 || c == 6 || c == 10 : c == 4 || c == 10 || (c == 1 && U.ice.value > 0.5)),
  level = (q, x, z) => {
    if (!may(q.kind, cls(x, z))) return false;
    return Math.abs(floor(x, z, q.y + 0.5).h - q.y) < 0.6;
  };
/** How far someone could go on in a direction, up to max. */
function free(q, a, max, step) {
  let d = step;
  while (d <= max && level(q, q.x - Math.sin(a) * d, q.z - Math.cos(a) * d)) d += step;
  return d - step;
}
/** Places to sit near the player: chairs on terraces, benches. */
function seats() {
  const out = [];
  for (const t of thingsNear('table', focus.x, focus.z, 60))
    for (const s of [-1, 1])
      out.push({
        x: t.x + Math.cos(t.r) * s * 0.66,
        z: t.z - Math.sin(t.r) * s * 0.66,
        y: t.y,
        a: t.r + (s * Math.PI) / 2,
        h: 0.47,
      });
  for (const t of thingsNear('thing0', focus.x, focus.z, 60))
    for (const s of [-0.45, 0.45])
      out.push({
        x: t.x + Math.cos(t.r) * s - Math.sin(t.r) * 0.02,
        z: t.z - Math.sin(t.r) * s,
        y: t.y,
        a: t.r,
        h: 0.47,
      });
  return out;
}
function appear(q, far) {
  q.on = false;
  if (q.kind == 'sit') {
    const all = seats().filter(s => !list.some(o => o.on && o.kind == 'sit' && Math.hypot(o.x - s.x, o.z - s.z) < 0.3));
    if (!all.length) return;
    const s = all[Math.floor(rnd(all.length))];
    Object.assign(q, { x: s.x, z: s.z, y: s.y, a: s.a, h: s.h, on: true });
    return;
  }
  for (let k = 0; k < 6; k++) {
    const a = rnd(6.283),
      r = far ? rnd(95, 55) : rnd(85, 9),
      x = focus.x + Math.cos(a) * r,
      z = focus.z + Math.sin(a) * r;
    if (!may(q.kind, cls(x, z))) continue;
    q.x = x;
    q.z = z;
    q.y = floor(x, z).h;
    // along the street, not across it
    let best = -1;
    for (let b = 0; b < 8; b++) {
      const t = (b * Math.PI) / 4 + rnd(0.5),
        d = free(q, t, 14, 0.7) + rnd(2);
      if (d > best) ((best = d), (q.a = q.goal = t));
    }
    if (best < 3) continue;
    q.s =
      q.kind == 'ride'
        ? q.cargo
          ? rnd(4.2, 3.4)
          : rnd(5.6, 3.8)
        : q.kind == 'walk'
          ? q.phone == 'eyes'
            ? 0.9
            : rnd(1.65, 1.05)
          : 0;
    q.v = q.s;
    q.on = true;
    return;
  }
}
const playing = () => game.mode == 'play';
/** Chooses where to go, a few times per second. */
function think(q, P) {
  const R = { x: Math.cos(q.goal), z: -Math.sin(q.goal) },
    F = { x: -Math.sin(q.goal), z: -Math.cos(q.goal) };
  if (q.kind == 'ride') {
    let best = -1,
      to = q.goal;
    for (const d of [0, -0.16, 0.16, -0.36, 0.36, -0.65, 0.65, -1, 1, -1.45, 1.45]) {
      const s = free(q, q.goal + d, 11, 0.8) - Math.abs(d) * 4;
      if (s > best) ((best = s), (to = q.goal + d));
    }
    if (best < 1.2) to = q.goal + (q.i % 2 ? 2.2 : -2.2);
    // on the right half of the road
    const side = s => {
        let d = 0;
        while (d < 5 && level(q, q.x + R.x * s * (d + 0.4), q.z + R.z * s * (d + 0.4))) d += 0.4;
        return d;
      },
      r = side(1),
      l = side(-1);
    q.left = l;
    if (r + l > 2) to -= clamp(r - Math.min(1.1, (r + l) * 0.28), -1.2, 1.2) * 0.2;
    q.goal = to;
    // give way: to who is right ahead, and to who comes from the right
    let v = q.s;
    const look = (x, z, pace, wide) => {
      const dx = x - q.x,
        dz = z - q.z,
        f = dx * F.x + dz * F.z,
        s = dx * R.x + dz * R.z;
      if (f > 0.2 && f < 2.2 + q.v * 0.7 && Math.abs(s) < 0.75 + wide)
        v = Math.min(v, Math.max(0, pace, (f - 1.8) * 0.8));
      else if (f > 0.5 && f < 6 && s > 0 && s < 5 && pace > 1) v = Math.min(v, q.s * 0.45);
    };
    for (const b of list)
      if (b != q && b.on && b.kind != 'sit' && Math.abs(b.x - q.x) < 7 && Math.abs(b.z - q.z) < 7) {
        const same = Math.cos(b.a - q.a);
        // who comes the other way keeps right as well
        if (b.kind == 'ride' && same < -0.5) continue;
        look(b.x, b.z, b.kind == 'ride' ? b.v * Math.max(0, same) : 0.2, 0);
      }
    for (const b of traffic) look(b.x, b.z, b.v * Math.max(0, Math.cos(b.a - q.a)), 1);
    if (playing() && !P.swim) look(P.x, P.z, Math.hypot(P.vx, P.vz) * 0.8, 0);
    q.pace = v;
  } else {
    let best = -1,
      to = q.goal;
    const k = q.i % 2 ? 1 : -1;
    for (const d of [0, k * 0.2, -k * 0.2, k * 0.5, -k * 0.5, k * 0.9, -k * 0.9, k * 1.4, -k * 1.4]) {
      const s = free(q, q.goal + d, 5, 0.5) - Math.abs(d) * 1.2;
      if (s > best) ((best = s), (to = q.goal + d));
    }
    if (best < 0.6) to = q.goal + k * 2.4;
    q.pace = q.s;
    // not through each other: both a little to the right
    for (const b of list) {
      if (b == q || !b.on || b.kind == 'ride') continue;
      const dx = b.x - q.x,
        dz = b.z - q.z,
        f = dx * F.x + dz * F.z,
        s = dx * R.x + dz * R.z;
      if (f > 0 && f < 2.6 && Math.abs(s) < 0.7) {
        if (level(q, q.x + F.x + R.x * 0.8, q.z + F.z + R.z * 0.8)) to -= 0.35;
        else q.pace *= 0.5;
      }
    }
    q.goal = to;
  }
}
/** What the player does to them. */
function react(q, P, now) {
  q.face = null;
  q.fright = 0;
  const dx = P.x - q.x,
    dz = P.z - q.z,
    d = Math.hypot(dx, dz);
  const S = happened.splash,
    since = now - S.t;
  if (since < 6 && Math.hypot(S.x - q.x, S.z - q.z) < 38 && q.kind != 'ride') {
    q.face = Math.atan2(-(S.x - q.x), -(S.z - q.z));
    q.fright = Math.min(1, since * 3) * clamp((3.4 - since) * 1.4, 0, 1) * (q.i % 3 ? 1 : 0.15);
    return 0;
  }
  if (!playing() || P.swim) return 1;
  const fast = Math.hypot(P.vx, P.vz);
  if (now - happened.bell < 2.2 && d < 13 && q.kind != 'sit') {
    // a bell: look round, and out of the way
    q.face = Math.atan2(-dx, -dz);
    if (q.kind != 'ride' && d < 9 && fast > 1) {
      const s = Math.sign(dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) || 1, // on which side of the player's path
        x = q.x - Math.cos(P.yaw) * s * 0.03,
        z = q.z + Math.sin(P.yaw) * s * 0.03;
      if (level(q, x, z)) ((q.x = x), (q.z = z));
    }
    return 0.6;
  }
  if (d < 1.1 && q.kind != 'sit') {
    const x = q.x - (dx / (d || 1)) * 0.02,
      z = q.z - (dz / (d || 1)) * 0.02;
    if (level(q, x, z)) ((q.x = x), (q.z = z));
    q.face = Math.atan2(-dx, -dz);
    return 0;
  }
  if (d < 2.6 && fast > 2.5) q.face = Math.atan2(-dx, -dz);
  return 1;
}
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
let empty = 0;
export function people(dt, P) {
  const now = U.time.value,
    busy = crowd.k * (1 - 0.6 * U.night.value) * (1 - 0.45 * (U.rain?.value ?? 0));
  clearFigures();
  for (const h of [bikesNear, bikesFar, cargo, dogs]) h.clear();
  empty -= dt;
  for (const q of list) {
    if (q.rank > busy) {
      q.on = false;
      continue;
    }
    if (!q.on || Math.abs(q.x - focus.x) + Math.abs(q.z - focus.z) > 140) {
      if (q.kind == 'sit' && empty > 0) continue;
      appear(q, q.x < 1e8 && dt < 0.1 && now > 5);
      if (!q.on) continue;
    }
    const will = react(q, P, now);
    if (q.kind == 'ride' || q.kind == 'walk') {
      if ((q.think -= dt) < 0) {
        q.think = q.kind == 'ride' ? 0.16 : 0.3;
        think(q, P);
      }
      const t = clamp(turn(q.a, q.goal), -1, 1) * (q.kind == 'ride' ? 2.4 : 3.5);
      q.a += t * dt;
      q.v += (q.pace * will - q.v) * Math.min(1, dt * (q.kind == 'ride' ? 1.8 : 5)) || 0;
      q.tilt += (clamp((t * q.v) / 9.8, -0.3, 0.3) - q.tilt) * Math.min(1, dt * 5);
      const x = q.x - Math.sin(q.a) * q.v * dt,
        z = q.z - Math.cos(q.a) * q.v * dt;
      if (level(q, x, z)) {
        q.x = x;
        q.z = z;
      } else {
        // against a wall: turn on the spot, or start again somewhere else
        q.v *= 0.8;
        q.goal += dt * 3 * (q.i % 2 ? 1 : -1);
        if ((q.stuck = (q.stuck ?? 0) + dt) > 4) ((q.stuck = 0), (q.on = false));
      }
      q.y += (floor(q.x, q.z, q.y + 0.5).h - q.y) * Math.min(1, dt * 12);
      q.t += q.kind == 'ride' ? (q.v * dt * 0.45) / 0.345 : (q.v * dt * Math.PI) / (0.62 + 0.16 * q.v);
      q.roll += (q.v * dt) / 0.345;
    } else q.t += dt;
    draw(q, now);
  }
  if (empty < 0) empty = 2;
  for (const f of crew) f(dt);
  finishFigures();
  for (const h of [bikesNear, bikesFar, cargo, dogs]) h.finish();
}
/** The same person, drawn beside `q` (side metres to the left) if they are not alone. */
function draw(q, now) {
  const d = Math.hypot(q.x - camera.position.x, q.z - camera.position.z, q.y + 1 - camera.position.y),
    L = { x: -Math.cos(q.a), z: Math.sin(q.a) };
  for (let m = 0; m < (q.mate ? 2 : 1); m++) {
    const who = m ? q.mate : q.look,
      t = q.t + m * 1.9;
    let x = q.x,
      z = q.z,
      a = q.a;
    p.yaw = p.nod = 0;
    if (q.kind == 'ride') {
      if (m) {
        if (!(q.left > 1.6)) continue;
        x += L.x * 0.95;
        z += L.z * 0.95;
      }
      ride(p, t);
      const calm = q.v < 0.4;
      if (calm) {
        // a foot on the ground while waiting
        p.hipL = 0.1;
        p.kneeL = 0.12;
      }
      const tilt = calm ? 0.09 : q.tilt;
      if (q.mate) p.yaw = (m ? -1 : 1) * 0.5 * Math.max(0, Math.sin(now * 0.3 + q.i));
      if (q.face != null) p.yaw = clamp(turn(a, q.face), -1.2, 1.2);
      drawFigure(x + Math.sin(a) * 0.2, q.y, z + Math.cos(a) * 0.2, a, who, p, d, tilt);
      o.position.set(x, q.y, z);
      o.rotation.set(0, a, tilt, 'YXZ');
      o.scale.setScalar(1);
      o.updateMatrix();
      (q.cargo && !m ? cargo : d < figures.detail ? bikesNear : bikesFar).put(o.matrix, {
        spin: -q.roll,
        turn: clamp(q.tilt * 1.2, -0.4, 0.4),
        paint: m ? 0x24405e : q.paint,
        extra: (q.i + m) % 3 == 0 ? 1 : 0,
      });
      continue;
    }
    if (q.kind == 'sit') sit(p, t + q.i, q.h);
    else if (q.v > 0.15) {
      if (m) {
        x += L.x * 0.62;
        z += L.z * 0.62;
      }
      walk(p, t, q.v);
    } else {
      if (m) {
        if (q.kind == 'talk') {
          // face to face
          x -= Math.sin(a) * 0.95;
          z -= Math.cos(a) * 0.95;
          a += Math.PI;
        } else {
          x += L.x * 0.62;
          z += L.z * 0.62;
        }
      }
      stand(p, now + q.i + m * 3);
      if (q.kind == 'talk') {
        // hands that tell the story, in turns
        const k = Math.max(0, Math.sin(now * 0.35 + q.i + m * Math.PI));
        p.armR += k * (0.45 + 0.2 * Math.sin(now * 3.1 + q.i));
        p.elbowR += k * (1.1 + 0.3 * Math.sin(now * 2.3));
        p.nod = 0.08 * Math.sin(now * 1.7 + m * 2);
      }
    }
    if (q.mate && q.kind == 'walk') p.yaw = (m ? -1 : 1) * 0.55 * Math.max(0, Math.sin(now * 0.4 + q.i + m));
    if (q.phone) phone(p, q.phone == 'eyes');
    if (q.face != null) {
      const k = turn(a, q.face);
      if (q.kind == 'sit') p.yaw = clamp(k, -1.3, 1.3);
      else {
        p.yaw = clamp(k, -1.1, 1.1);
        if (Math.abs(k) > 1 && q.v < 0.3) a += k - p.yaw;
      }
    }
    if (q.fright) gasp(p, q.fright);
    if (q.dog && !m) p.armL = Math.max(p.armL, 0.3);
    drawFigure(x, m && q.kind == 'talk' ? floor(x, z, q.y + 0.5).h : q.y, z, a, who, p, d);
  }
  if (q.dog) {
    // it runs a little ahead, from left to right, on the left side
    const ahead = 1.15 + 0.25 * Math.sin(now * 0.7 + q.i),
      side = 0.45 + 0.2 * Math.sin(now * 0.5),
      x = q.x + L.x * side - Math.sin(q.a) * ahead,
      z = q.z + L.z * side - Math.cos(q.a) * ahead;
    if (level(q, x, z)) {
      o.position.set(x, floor(x, z, q.y + 0.5).h, z);
      o.rotation.set(0, q.a + 0.25 * Math.sin(now * 0.6 + q.i), 0, 'YXZ');
      o.scale.setScalar(0.85 + (q.i % 4) * 0.12);
      o.updateMatrix();
      dogs.put(o.matrix, { spin: now * (q.v > 0.15 ? 9 : 5), swing: q.v > 0.15 ? 0.55 : 0.06, paint: q.fur });
    }
  }
}
/** Who is near enough to hear: those who sit or talk, or those who cycle. */
export const crowdNear = (x, z, r, cycling = false) =>
  list
    .filter(q => q.on && (cycling ? q.kind == 'ride' : q.kind == 'sit' || q.mate) && Math.hypot(q.x - x, q.z - z) < r)
    .map(q => ({ x: q.x, z: q.z, fem: q.look.fem }));
/** Sends everyone away, so they come back around the new spot. */
export function resetPeople() {
  for (const q of list) {
    q.x = 1e9;
    q.on = false;
  }
  empty = 0;
}
