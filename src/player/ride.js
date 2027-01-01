// In a bus, a tram or a train: step in where the doors are open, walk around, sit down, and step out at another stop.
import * as THREE from 'three';
import { $ } from '../dom.js';
import { clamp } from '../math.js';
import { focus } from '../state.js';
import { camera } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import { ding } from '../audio.js';
import { crew, drawFigure, someone } from '../life/figure.js';
import { pose, sit } from '../life/pose.js';
import { rideNear, rides } from '../life/traffic.js';
import { floor, hit } from '../world/tiles.js';
import { toast } from '../ui/toast.js';
import { tr } from '../ui/lang.js';
import { goTo, hop, land, P, setBike } from './player.js';

/** How much lower one sits than one stands. */
export const SIT = 0.47;
const v = new THREE.Vector3(),
  inv = new THREE.Matrix4(),
  WHAT = { 0: 'tram', 2: 'train', 3: 'bus' },
  /** Direction of a part, as its own front sees it. */
  yawOf = p => p.a + (p.turned ? Math.PI : 0),
  world = (p, x, y, z) => v.set(x, y, z).applyMatrix4(p.matrix),
  turn = a => Math.atan2(Math.sin(a), Math.cos(a)),
  /** The sides of a part with open doors: only the platform side, which is on the right, unless a door is on both. */
  sides = (p, d) => (d.side ? [d.side] : p.turned ? [-1, 1] : [1, -1]);

/** Steps in when a door is open near by. Parts without doors of their own (two decks) let one in at their ends. */
const doorsOf = m =>
  m.doors.length
    ? m.doors
    : [
        { z: m.long / 2 - 1.4, w: 1.3, side: 0 },
        { z: 1.4 - m.long / 2, w: 1.3, side: 0 },
      ];
export function boardOffer() {
  if (P.ride || P.swim || P.climb || P.air || P.bike) return null;
  let best = null,
    least = 3.4;
  for (const q of rides) {
    if (Math.hypot(q.parts[0].x - P.x, q.parts[0].z - P.z) > 170) continue;
    q.parts.forEach((p, i) => {
      if (Math.hypot(p.x - P.x, p.z - P.z) > p.m.long) return;
      for (const d of doorsOf(p.m))
        for (const s of sides(p, d)) {
          world(p, (s * p.m.wide) / 2, 1.06, d.z);
          const r = Math.hypot(v.x - P.x, v.z - P.z);
          if (Math.abs(v.y - P.y) > 2.2 || r > 5) continue;
          q.hail = 0.5; // the driver has seen us
          if (q.open > 0.5 && r < least) ((least = r), (best = { q, i, d, s }));
        }
    });
  }
  if (!best) return null;
  const { q, i, d, s } = best;
  return {
    text: `step into ${WHAT[q.l.type]} ${q.l.name} to ${q.l.to}`,
    run: () => board(q, i, s * 0.55, d.z),
  };
}
function board(q, i, x, z) {
  hop();
  setBike(false);
  P.vx = P.vz = P.vy = P.v = 0;
  const p = q.parts[i],
    m = p.m;
  P.ride = {
    q,
    i,
    x: m.doors.length ? x : 0,
    z: clamp(z, ...m.room),
    sit: null,
    yaw: yawOf(p),
    far: q.l.type == 2 ? 24 : 15,
    told: -1,
  };
  toast('On board', 'Walk around, sit down with F, look from outside with V. At a stop F steps out.', 6000);
  carry(0);
}
/** Puts the player in the nearest vehicle of a kind that is under way. */
export function hail(type) {
  const r = rideNear(type);
  if (!r) return false;
  goTo(r.at[0], r.at[1]);
  P.ride = { q: r.q, i: 0, x: 0, z: null, sit: null, yaw: null, far: type == 2 ? 24 : 15, told: -1 };
  setBike(false);
  toast('On board', 'Walk around, sit down with F, look from outside with V. At a stop F steps out.', 6000);
  return true;
}
/** What F does on board. */
export function rideOffer() {
  const r = P.ride;
  if (!r?.q.parts.length) return null;
  if (r.q.open > 0.5 && r.q.at?.v === 0) return { text: 'step out', run: alight };
  if (r.sit) return { text: 'stand up', run: () => ((r.sit = null), hop()) };
  const m = r.q.parts[r.i].m;
  let best = null,
    least = 1.3;
  m.seats.forEach((s, k) => {
    const d = Math.hypot(s[0] - r.x, s[1] - r.z);
    if (d < least && !r.q.people?.some(o => o.i == r.i && o.k == k)) ((least = d), (best = s));
  });
  return best && { text: 'sit down', run: () => ((r.sit = best), hop()) };
}
/** Walking on board: keys to a place in the part we are in. */
export function aisle(dt, f, s) {
  const r = P.ride,
    p = r.q.parts[r.i];
  P.steer = 0;
  if (!p || r.z == null) return 0;
  if (r.sit && Math.hypot(f, s) > 0.5) {
    r.sit = null;
    hop();
  }
  if (r.sit) return r.q.at?.v ?? 0;
  const a = P.yaw - yawOf(p),
    l = Math.max(1, Math.hypot(f, s)) / 1.7,
    dx = (-Math.sin(a) * f + Math.cos(a) * s) / l,
    dz = (-Math.cos(a) * f - Math.sin(a) * s) / l,
    m = p.m,
    atDoor = m.doors.some(d => Math.abs(d.z - r.z) < d.w / 2 - 0.1),
    wide = atDoor ? m.wide / 2 - 0.35 : 0.26;
  r.x += clamp(clamp(r.x + dx * dt, -wide, wide) - r.x, -3 * dt, 3 * dt);
  r.z += dz * dt;
  P.bob += Math.hypot(dx, dz) * dt * 3.6;
  const out = r.z < m.room[0] ? -1 : r.z > m.room[1] ? 1 : 0;
  if (out) {
    // through the bellows, if there is another part there
    const j = r.i + out * (p.turned ? -1 : 1),
      n = r.q.parts[j],
      cab = out < 0 && m.driver;
    if (n && !cab && Math.abs(r.x) < 0.5) {
      world(p, r.x, m.floor, r.z + out * 0.9);
      v.applyMatrix4(inv.copy(n.matrix).invert());
      if (Math.abs(v.z) < n.m.long / 2) {
        hop();
        Object.assign(r, { i: j, x: clamp(v.x, -0.25, 0.25), z: clamp(v.z, ...n.m.room), yaw: yawOf(n) });
      } else r.z = clamp(r.z, m.room[0] - 1.4, m.room[1] + 1.4);
    } else r.z = clamp(r.z, ...m.room);
  }
  return r.q.at?.v ?? 0;
}
/** After the traffic has moved: the player goes along. */
export function carry(dt) {
  const r = P.ride,
    q = r.q,
    p = q.parts[r.i];
  if (!q.at) return terminus();
  if (!p || !rides.includes(q)) return;
  if (r.z == null) {
    // dropped in from the map: in the middle of the first part
    Object.assign(r, { z: clamp(0, ...p.m.room), yaw: yawOf(p) });
    P.yaw = yawOf(p);
    P.pitch = -0.02;
  }
  const a = yawOf(p);
  P.yaw += turn(a - r.yaw);
  r.yaw = a;
  const [x, z, dir] = r.sit ?? [r.x, r.z, -1];
  world(p, x, p.m.floor, z);
  const ox = P.x,
    oz = P.z;
  P.x = v.x;
  P.y = v.y - (r.sit ? SIT : 0);
  P.z = v.z;
  r.face = a + (dir > 0 ? Math.PI : 0);
  if (dt > 0) ((P.vx = (P.x - ox) / dt), (P.vz = (P.z - oz) / dt));
  focus.x = P.x;
  focus.z = P.z;
  show();
}
function show() {
  const r = P.ride,
    { l, at } = r.q,
    name = l.halts[at.stop]?.replace(/^Utrecht, /, '') ?? l.to;
  $('ride').hidden = false;
  const [b, s, t] = $('ride').children;
  b.textContent = l.name;
  s.textContent = `→ ${l.to}`;
  t.textContent = at.v == 0 ? name : `${tr('Next stop')}: ${name}`;
  if (at.stop != r.told && at.v > 0) {
    // the announcement, when it has just left
    if (r.told >= 0) {
      ding(784, 0, 0.05);
      ding(622, 0.22, 0.05);
    }
    r.told = at.stop;
  }
}
/** Out at a door: onto the side where there is something to stand on. */
function alight() {
  const r = P.ride,
    p = r.q.parts[r.i],
    list = doorsOf(p.m)
      .flatMap(d => sides(p, d).map((s, k) => ({ d, s, cost: Math.abs(d.z - r.z) + k * 6 })))
      .sort((a, b) => a.cost - b.cost);
  for (const { d, s } of list)
    for (let far = 0.7; far < 3; far += 0.3) {
      world(p, s * (p.m.wide / 2 + far), 0, d.z);
      const { c, h } = floor(v.x, v.z, p.y + 1.6);
      if (c == 1 || c == 9 || c == -1 || Math.abs(h - p.y) > 1.5 || hit(v.x, v.z, h, 0.3)) continue;
      const a = yawOf(p) - (s * Math.PI) / 2;
      leave(v.x, v.z);
      P.yaw = a;
      return;
    }
  leave(p.x + 2.5 * Math.cos(p.a), p.z - 2.5 * Math.sin(p.a));
}
function leave(x, z) {
  hop();
  P.ride = null;
  P.vx = P.vz = P.vy = 0;
  $('ride').hidden = true;
  const y = P.y;
  land(x, z);
  P.y = floor(x, z, y + 0.6).h;
}
/** The line goes on, but the map does not. */
function terminus() {
  const { q } = P.ride,
    last = q.l.at(q.l.stops.at(-1) ?? q.l.length);
  P.ride = null;
  $('ride').hidden = true;
  goTo(last[0] + last[3] * 3, last[1] - last[2] * 3);
  P.hop = null;
  toast('End of the line', 'This is where the map of this line ends.', 6000);
}

// --- who else is on board
const p = pose();
crew.push(() => {
  for (const q of rides) {
    q.people ??= fill(q);
    for (const { i, k, who } of q.people) {
      const part = q.parts[i];
      if (!part) continue;
      const [x, z, dir] = k < 0 ? [...part.m.driver, -1] : part.m.seats[k];
      world(part, x, part.m.floor, z);
      const d = camera.position.distanceTo(v);
      if (d > 34) continue;
      sit(p, U.time.value + k * 3, 0.46);
      p.yaw = 0.3 * Math.sin(U.time.value * 0.13 + k * 1.7);
      p.nod = k % 3 ? 0 : 0.3;
      drawFigure(v.x, v.y, v.z, yawOf(part) + (dir > 0 ? Math.PI : 0), who, p, d);
    }
  }
});
function fill(q) {
  const out = [],
    share = q.l.type == 2 ? 0.16 : 0.3;
  q.parts.forEach((part, i) => {
    if (part.m.driver && !i) out.push({ i, k: -1, who: someone() });
    part.m.seats.forEach((_, k) => Math.random() < share && out.length < 40 && out.push({ i, k, who: someone() }));
  });
  return out;
}
