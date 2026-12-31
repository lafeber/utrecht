// Drops, bubbles and specks: small bright things that fly up, rise or hang in the water.
import * as THREE from 'three';
import { touch } from '../dom.js';
import { scene } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import { patch, std } from '../render/materials/patch.js';
import { unseen } from '../render/mirror.js';
import { field, level, waterHeight } from './index.js';

const N = touch ? 220 : 700,
  drops = Array.from({ length: N }, () => ({ life: 0 })),
  mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    patch(std({ color: 0xbfd0cc, roughness: 0.15, transparent: true, opacity: 0.6 }), [], 'gE+=vec3(.02);'),
    N,
  ),
  o = new THREE.Object3D();
mesh.frustumCulled = false;
mesh.count = 0;
scene.add(mesh);
unseen.add(mesh);
let next = 0;
function put(p) {
  Object.assign(drops[next], p);
  next = (next + 1) % N;
}
/** Something hits the water at `speed` m/s; `size` is how wide it is, in metres. */
export function splash(x, z, speed, size = 0.45) {
  const s = Math.min(1.6, (speed / 7) * (size / 0.45)),
    y = level ?? 0;
  field.drop(x, z, size * (0.8 + s * 0.6), Math.min(0.75, 0.62 * s));
  for (let i = 0, n = Math.round(150 * s * (touch ? 0.4 : 1)); i < n; i++) {
    const a = Math.random() * 6.283,
      r = size * (0.5 + Math.random() * 0.7),
      crown = i % 3; // most in a crown, the rest straight up
    put({
      x: x + Math.cos(a) * r,
      z: z + Math.sin(a) * r,
      y: y + 0.03,
      vx: Math.cos(a) * (crown ? 1.7 : 0.4) * s * (0.5 + Math.random()),
      vz: Math.sin(a) * (crown ? 1.7 : 0.4) * s * (0.5 + Math.random()),
      vy: (crown ? 2.9 : 4.2) * Math.sqrt(s) * (0.35 + Math.random() * 0.75),
      r: 0.008 + Math.random() ** 3 * 0.03,
      life: 3,
      bubble: false,
    });
  }
}
/** Bubbles around a point below the surface. */
export function bubbles(x, y, z, n, spread = 0.4) {
  for (let i = 0; i < n; i++)
    put({
      x: x + (Math.random() - 0.5) * spread,
      y: y + (Math.random() - 0.5) * spread,
      z: z + (Math.random() - 0.5) * spread,
      vx: 0,
      vz: 0,
      vy: 0,
      r: 0.002 + Math.random() ** 3 * 0.008,
      life: 5,
      bubble: true,
    });
}
export function updateSplash(dt) {
  let n = 0;
  for (const d of drops) {
    if (d.life <= 0) continue;
    d.life -= dt;
    const h = waterHeight(d.x, d.z);
    if (d.bubble) {
      d.vy += (0.55 + d.r * 25 - d.vy) * Math.min(1, dt * 5);
      d.x += Math.sin(d.life * 11 + d.r * 900) * 0.12 * dt;
      if (d.y > h) d.life = 0;
    } else {
      d.vy -= 9.8 * dt;
      if (d.y < h && d.vy < 0) {
        if (d.r > 0.016) field.drop(d.x, d.z, 0.1, d.r * 1.2);
        d.life = 0;
      }
    }
    if (d.life <= 0) continue;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    o.position.set(d.x, d.y, d.z);
    o.scale.set(d.r, d.r * (d.bubble ? 0.8 : 1 + Math.min(1.5, Math.abs(d.vy) * 0.25)), d.r);
    o.updateMatrix();
    mesh.setMatrixAt(n++, o.matrix);
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = true;
}

// Fine dirt in the water, only to be seen from within: a box of specks that repeats around the eye.
const M = touch ? 120 : 320,
  BOX = 5,
  specks = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(1),
    patch(std({ color: 0x9a9a70 }), [], 'gE+=uMurk*1.2;'),
    M,
  ),
  seeds = Array.from({ length: M }, () => [
    Math.random() * BOX,
    Math.random() * BOX,
    Math.random() * BOX,
    Math.random(),
  ]);
specks.frustumCulled = false;
specks.visible = false;
scene.add(specks);
unseen.add(specks);
export function updateSpecks(eye) {
  specks.visible = U.under.value > 0.5;
  if (!specks.visible) return;
  const t = U.time.value,
    wrap = (v, c) => c - BOX / 2 + ((((v - c + BOX / 2) % BOX) + BOX) % BOX);
  seeds.forEach(([a, b, c, s], i) => {
    const y = wrap(b - t * 0.02, eye.y),
      r = y < eye.y - 2 || y > (level ?? 0) - 0.03 ? 0 : 0.0015 + s * 0.004;
    o.position.set(
      wrap(a + Math.sin(t * 0.3 + s * 40) * 0.2, eye.x),
      y,
      wrap(c + Math.cos(t * 0.23 + s * 70) * 0.2, eye.z),
    );
    o.scale.setScalar(r);
    o.updateMatrix();
    specks.setMatrixAt(i, o.matrix);
  });
  specks.instanceMatrix.needsUpdate = true;
}
