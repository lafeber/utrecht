// Moored sloops and ducks. They ride the same waves the player makes, and make waves themselves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { origin } from '../state.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { box, cyl, tint } from '../props/geometry.js';
import { canoe, pedalo, sloop } from './craft.js';
import { BOATS } from './hull.js';
import { field, level, waterAt, waterHeight } from './index.js';

const hash = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const duck = mergeGeometries([
  tint(new THREE.SphereGeometry(0.13, 10, 8).scale(0.85, 0.62, 1.45).translate(0, 0.05, 0), 0x8d8478),
  tint(new THREE.ConeGeometry(0.06, 0.16, 6).rotateX(-1.9).translate(0, 0.1, 0.22), 0x3a342e),
  cyl(0.035, 0.045, 0.1, 0xe9e6df, 0, 0.13, -0.14),
  tint(new THREE.SphereGeometry(0.055, 9, 7).scale(1, 1, 1.15).translate(0, 0.2, -0.16), 0x0e4a33),
  box(0.035, 0.016, 0.06, 0xd9a52c, 0, 0.19, -0.235),
]);
const NB = 9,
  ND = 10,
  make = (g, n) => {
    const m = new THREE.InstancedMesh(g, mats.prop, n);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
  },
  duckMesh = make(duck, ND),
  meshes = { canoe: make(canoe(), NB), pedalo: make(pedalo(), NB), sloop: make(sloop(), NB) },
  o = new THREE.Object3D(),
  colour = new THREE.Color();
export const SHAPES = { canoe, pedalo, sloop };
const TONES = {
  sloop: [0xffffff, 0x9fb7c9, 0xd8c9a0, 0x8fae98, 0xc98f84],
  canoe: [0xb0402c, 0x2f6a4a, 0xd9a52c, 0x2f5f8f, 0xd8d4c4],
  pedalo: [0xffffff, 0xf0d890, 0xa8d0dc, 0xe8b0a0, 0xffffff],
};
export const boats = [],
  ducks = [];

const water = (x, z) => {
  const h = waterAt(x, z);
  return h != null && Math.abs(h - level) < 0.4;
};
const open = (x, z, r) => {
  for (let i = 0; i < 8; i++) if (!water(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r)) return false;
  return water(x, z);
};
/** How far the water goes on in a direction, up to `max`. */
const reach = (x, z, a, max) => {
  let d = 0;
  while (d < max && water(x + Math.sin(a) * d, z + Math.cos(a) * d)) d += 0.25;
  return d;
};
/** A mooring in a square of the map: along the quay, with room for boats to pass. Always the same for the same square. */
function mooring(i, j) {
  if (hash(i, j) > 0.62) return null;
  for (let k = 0; k < 7; k++) {
    const x = (i + hash(i + k, j + 0.3)) * 22 - origin.x,
      z = (j + hash(i + 0.7, j + k)) * 22 + origin.y;
    if (!open(x, z, 1.2)) continue;
    let best = [0, 0];
    for (let a = 0; a < Math.PI; a += 0.13) {
      const l = Math.min(reach(x, z, a, 9), reach(x, z, a + Math.PI, 9));
      if (l > best[0]) best = [l, a];
    }
    const [l, a] = best;
    if (l < 3.4) continue;
    // to the nearer side
    const r = reach(x, z, a + Math.PI / 2, 14),
      s = reach(x, z, a - Math.PI / 2, 14),
      d = Math.min(r, s) - 1.35;
    if (d < 0 || r + s < 5.5) continue;
    const t = r < s ? a + Math.PI / 2 : a - Math.PI / 2,
      X = x + Math.sin(t) * d,
      Z = z + Math.cos(t) * d;
    if (reach(X, Z, a, 3) < 2.8 || reach(X, Z, a + Math.PI, 3) < 2.8) continue;
    const u = hash(i + 0.5, j + 0.2),
      kind = u < 0.5 ? 'sloop' : u < 0.8 ? 'canoe' : 'pedalo';
    return { x: X, z: Z, a: a + (hash(j, i) > 0.5 ? Math.PI : 0), kind, tone: TONES[kind][Math.floor(hash(X, 3) * 5)] };
  }
  return null;
}
const known = new Map(),
  gone = new Set(); // moorings whose boat the player took
export function unmoor(b) {
  boats.splice(boats.indexOf(b), 1);
  if (b.key != 'mine') gone.add(b.key);
}
/** Ties a boat up where it lies. There is one at a time: the last that was left behind. */
export function moor(b) {
  const i = boats.findIndex(q => q.key == 'mine');
  if (i >= 0) boats.splice(i, 1);
  boats.push({ ...b, key: 'mine', p: 0, r: 0, vp: 0, vr: 0, home: { x: b.x, z: b.z, a: b.a } });
}
/** Looks what floats around (x, z); once in a while is enough. */
export function gather(x, z) {
  if (level == null) {
    boats.length = ducks.length = 0;
    return;
  }
  const near = [],
    ci = Math.floor((x + origin.x) / 22),
    cj = Math.floor((z - origin.y) / 22);
  for (let i = ci - 4; i <= ci + 4; i++)
    for (let j = cj - 4; j <= cj + 4; j++) {
      const k = `${i},${j}`;
      if (!known.get(k)) known.set(k, mooring(i, j));
      const b = known.get(k);
      if (b) near.push([Math.hypot(b.x - x, b.z - z), k, b]);
    }
  near.sort((a, b) => a[0] - b[0]);
  const want = near
    .filter((v, i) => near.slice(0, i).every(w => Math.hypot(v[2].x - w[2].x, v[2].z - w[2].z) > 6.5))
    .slice(0, NB);
  for (let i = boats.length - 1; i >= 0; i--)
    if (
      !want.some(w => w[1] == boats[i].key) &&
      !(boats[i].key == 'mine' && Math.hypot(boats[i].x - x, boats[i].z - z) < 150)
    )
      boats.splice(i, 1);
  for (const [, key, m] of want)
    if (!gone.has(key) && !boats.some(b => b.key == key))
      boats.push({
        key,
        home: m,
        kind: m.kind,
        tone: m.tone,
        x: m.x,
        z: m.z,
        a: m.a,
        y: level,
        vx: 0,
        vy: 0,
        vz: 0,
        va: 0,
        p: 0,
        r: 0,
        vp: 0,
        vr: 0,
      });
  for (let i = ducks.length - 1; i >= 0; i--) if (Math.hypot(ducks[i].x - x, ducks[i].z - z) > 75) ducks.splice(i, 1);
  for (let k = 0; ducks.length < ND && k < 24; k++) {
    const a = Math.random() * 6.283,
      r = 7 + Math.random() * 50,
      X = x + Math.cos(a) * r,
      Z = z + Math.sin(a) * r;
    if (open(X, Z, 0.7))
      ducks.push({ x: X, z: Z, y: level, vy: 0, a: Math.random() * 6.283, v: 0.2, t: Math.random() * 9, w: 0 });
  }
}
/** One step of 1/60 s. `who` is the swimmer, or null. */
export function stepFloats(dt, who, boat = null) {
  const scare = who ?? boat;
  for (const b of boats) {
    const sn = Math.sin(b.a),
      cs = Math.cos(b.a),
      h = (f, s) => waterHeight(b.x + sn * f + cs * s, b.z + cs * f - sn * s),
      bow = h(1.8, 0),
      stern = h(-1.8, 0),
      left = h(0, 0.75),
      right = h(0, -0.75),
      mean = (bow + stern + left + right) / 4,
      was = mean - b.y;
    // it wants to float level with the water below it: a damped spring for height, pitch and roll
    b.vy += ((mean - b.y) * 34 - b.vy * 4.2) * dt;
    b.vp += (((stern - bow) / 3.6 - b.p) * 20 - b.vp * 2.6) * dt;
    b.vr += (((left - right) / 1.5 - b.r) * 26 - b.vr * 1.9) * dt;
    b.y += b.vy * dt;
    b.p += b.vp * dt;
    b.r += b.vr * dt;
    // pulled along by the slope of the water, held by two ropes
    b.vx +=
      (((stern - bow) / 3.6) * sn * 4 + ((right - left) / 1.5) * cs * 2 + (b.home.x - b.x) * 1.3 - b.vx * 0.9) * dt;
    b.vz +=
      (((stern - bow) / 3.6) * cs * 4 - ((right - left) / 1.5) * sn * 2 + (b.home.z - b.z) * 1.3 - b.vz * 0.9) * dt;
    b.va += ((b.home.a - b.a) * 1.2 - b.va * 0.9) * dt;
    if (who) {
      // a swimmer bumps into it: both give way, the boat the least
      const dx = who.x - b.x,
        dz = who.z - b.z,
        f = dx * sn + dz * cs,
        s = dx * cs - dz * sn,
        L = BOATS[b.kind].half - 0.2,
        lf = Math.max(-L, Math.min(L, f)),
        ex = f - lf,
        d = Math.hypot(ex, s),
        gap = (BOATS[b.kind].wide + 0.3) * (1 - (lf / 3.4) ** 2) + 0.12;
      if (d < gap && who.y < level + 0.4) {
        const k = (gap - d) / (d || 1),
          px = (ex * sn + s * cs) * k,
          pz = (ex * cs - s * sn) * k;
        who.x += px;
        who.z += pz;
        b.vx -= px * 1.6;
        b.vz -= pz * 1.6;
        b.vr -= Math.sign(s) * 0.12 * Math.min(1, k + 0.2);
      }
    }
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.a += b.va * dt;
    // the hull pushes water aside when it bobs
    const change = mean - b.y - was;
    if (Math.abs(change) > 2e-4)
      for (const f of [-1.6, 0, 1.6])
        field.around(b.x + sn * f, b.z + cs * f, 1.5, (c, d2) => (field.h[c] -= change * 0.35 * Math.exp(-d2 * 4)));
  }
  for (const d of ducks) {
    d.t += dt;
    const far = scare ? Math.hypot(d.x - scare.x, d.z - scare.z) : 99;
    let goal = 0.14 + 0.2 * Math.max(0, Math.sin(d.t * 0.31 + d.w));
    if (far < 3.5) {
      goal = 1.5;
      const away = Math.atan2(d.x - scare.x, d.z - scare.z) + Math.PI;
      d.a += Math.atan2(Math.sin(away - d.a), Math.cos(away - d.a)) * dt * 4;
    } else d.a += Math.sin(d.t * 0.4 + d.w * 3) * dt * 0.5;
    d.v += (goal - d.v) * dt * 1.5;
    const x = d.x - Math.sin(d.a) * d.v * dt,
      z = d.z - Math.cos(d.a) * d.v * dt,
      ahead = a => water(d.x - Math.sin(a) * 0.8, d.z - Math.cos(a) * 0.8);
    if (!ahead(d.a)) d.a += dt * (d.w > 0.5 ? 2.5 : -2.5);
    if (water(x, z)) {
      field.push(d.x, d.z, x, z, 0.16, 0.05);
      d.x = x;
      d.z = z;
    } else d.w = Math.random();
    d.vy += ((waterHeight(d.x, d.z) - d.y) * 90 - d.vy * 9) * dt;
    d.y += d.vy * dt;
  }
}
/** Pushes boats away from a splash. */
export function shove(x, z, k) {
  for (const b of boats) {
    const dx = b.x - x,
      dz = b.z - z,
      d = Math.hypot(dx, dz);
    if (d < 6) {
      b.vx += (dx / (d || 1)) * k * (1 - d / 6);
      b.vz += (dz / (d || 1)) * k * (1 - d / 6);
    }
  }
}
export function drawFloats() {
  for (const M of Object.values(meshes)) M.count = 0;
  for (const b of boats) {
    const M = meshes[b.kind],
      i = M.count++;
    o.position.set(b.x, b.y, b.z);
    o.rotation.set(b.p, b.a, -b.r, 'YXZ');
    o.scale.setScalar(1);
    o.updateMatrix();
    M.setMatrixAt(i, o.matrix);
    M.setColorAt(i, colour.setHex(b.tone));
  }
  for (const M of Object.values(meshes)) {
    M.visible = M.count > 0;
    M.instanceMatrix.needsUpdate = true;
    if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }
  ducks.forEach((d, i) => {
    o.position.set(d.x, d.y, d.z);
    o.rotation.set(d.vy * 0.3, d.a, 0, 'YXZ');
    o.scale.setScalar(1);
    o.updateMatrix();
    duckMesh.setMatrixAt(i, o.matrix);
  });
  duckMesh.count = ducks.length;
  duckMesh.instanceMatrix.needsUpdate = true;
}
