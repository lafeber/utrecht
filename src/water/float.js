// Moored sloops and ducks. They ride the same waves the player makes, and make waves themselves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { origin } from '../state.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { box, cyl, tint, tube } from '../props/geometry.js';
import { field, level, waterAt, waterHeight } from './index.js';

const hash = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** An open sloop of 5.4 m: a hull through a few ribs, a deck above the waterline, benches and a helm. */
function sloop() {
  const ribs = [
      // along, half the width, height of the side, depth of the keel
      [-2.7, 0.66, 0.5, 0.12],
      [-2.2, 0.86, 0.5, 0.3],
      [-0.8, 1.02, 0.48, 0.36],
      [0.8, 0.98, 0.52, 0.36],
      [1.9, 0.68, 0.62, 0.3],
      [2.5, 0.3, 0.74, 0.12],
      [2.72, 0.03, 0.8, -0.1],
    ],
    across = [
      [0, -1],
      [0.55, -0.82],
      [0.92, -0.2],
      [1, 1],
    ],
    pos = [],
    at = ([z, w, h, d], [a, b]) => [a * w, b < 0 ? b * d : h * b, z];
  for (const side of [1, -1])
    for (let i = 0; i < ribs.length - 1; i++)
      for (let j = 0; j < across.length - 1; j++) {
        const q = [
            at(ribs[i], across[j]),
            at(ribs[i + 1], across[j]),
            at(ribs[i + 1], across[j + 1]),
            at(ribs[i], across[j + 1]),
          ],
          v = q.map(([x, y, z]) => [x * side, y, z]);
        for (const k of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...v[k]);
      }
  const [w0, h0, d0] = [ribs[0][1], ribs[0][2], ribs[0][3]];
  pos.push(-w0, h0, -2.7, w0, h0, -2.7, 0, -d0, -2.7);
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.computeVertexNormals();
  // the inside: the same shape, a little smaller and turned around
  const inner = hull.clone().scale(0.94, 1, 0.975),
    p = inner.attributes.position.array;
  for (let i = 0; i < p.length; i += 9)
    for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
  inner.computeVertexNormals();
  const parts = [tint(hull, 0xf2f0ea), tint(inner, 0xb9b2a2), box(1.76, 0.04, 4.3, 0x8a5a30, 0, 0.13, -0.35)];
  for (const s of [-1, 1])
    for (let i = 0; i < ribs.length - 1; i++) {
      const [z0, a, h] = ribs[i],
        [z1, b, k] = ribs[i + 1];
      parts.push(tube([s * a, h, z0], [s * b, k, z1], 0.035, 0x6b3f1d));
    }
  parts.push(
    box(1.5, 0.07, 0.42, 0x7d4d26, 0, 0.42, -2.25),
    box(1.7, 0.05, 0.3, 0x7d4d26, 0, 0.42, 0.6),
    box(0.42, 0.55, 0.4, 0xe8e4da, 0.3, 0.42, -0.9),
    tint(new THREE.TorusGeometry(0.17, 0.018, 6, 18).rotateX(-0.5).translate(0.3, 0.8, -1.12), 0x20242a),
    cyl(0.09, 0.09, 0.34, 0xd8d8d4, 1.06, 0.2, -1.2),
    cyl(0.09, 0.09, 0.34, 0xd8d8d4, -1.06, 0.2, 0.9),
  );
  return mergeGeometries(parts);
}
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
  boatMesh = make(sloop(), NB),
  duckMesh = make(duck, ND),
  o = new THREE.Object3D(),
  colour = new THREE.Color();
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
    return { x: X, z: Z, a: a + (hash(j, i) > 0.5 ? Math.PI : 0) };
  }
  return null;
}
const known = new Map();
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
  for (let i = boats.length - 1; i >= 0; i--) if (!want.some(w => w[1] == boats[i].key)) boats.splice(i, 1);
  for (const [, key, m] of want)
    if (!boats.some(b => b.key == key))
      boats.push({
        key,
        home: m,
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
export function stepFloats(dt, who) {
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
        lf = Math.max(-2.5, Math.min(2.5, f)),
        ex = f - lf,
        d = Math.hypot(ex, s),
        gap = 1.25 * (1 - (lf / 3.4) ** 2) + 0.12;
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
    const far = who ? Math.hypot(d.x - who.x, d.z - who.z) : 99;
    let goal = 0.14 + 0.2 * Math.max(0, Math.sin(d.t * 0.31 + d.w));
    if (far < 3.5) {
      goal = 1.5;
      const away = Math.atan2(d.x - who.x, d.z - who.z) + Math.PI;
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
  boats.forEach((b, i) => {
    o.position.set(b.x, b.y, b.z);
    o.rotation.set(b.p, b.a, -b.r, 'YXZ');
    o.scale.setScalar(1);
    o.updateMatrix();
    boatMesh.setMatrixAt(i, o.matrix);
    const k = Math.floor(hash(b.home.x, 3) * 5);
    boatMesh.setColorAt(i, colour.setHex([0xffffff, 0x9fb7c9, 0xd8c9a0, 0x8fae98, 0xc98f84][k]));
  });
  boatMesh.count = boats.length;
  boatMesh.instanceMatrix.needsUpdate = true;
  if (boatMesh.instanceColor) boatMesh.instanceColor.needsUpdate = true;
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
