// Real windows and doors near the player. The walls leave a hole for them (see hole() in render/materials/facade.js);
// farther off the shader of the wall draws them, in the same places.
import * as THREE from 'three';
import { models, pick } from '../props/joinery.js';
import { scene } from '../render/engine.js';
import { joinery } from '../render/materials/window.js';
import { U } from '../render/uniforms.js';
import { front, KEYS, openings } from './layout.js';
import { moved, tiles } from './tiles.js';

/** How near they stand, in metres; the settings for quality change it. */
export const joiner = { reach: 45 };
const MAX = [900, 900, 500, 700, 500, 500, 500, 400, 400, 120, 120, 90, 90, 90];
let kinds;
function make() {
  kinds = models().map((g, i) => {
    const n = MAX[i],
      geo = new THREE.InstancedBufferGeometry();
    for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]);
    for (const k of ['aPa', 'aPb', 'aPc']) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(k, a);
    }
    const m = new THREE.InstancedMesh(geo, joinery, n);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    // the holes in the wall already give them their shade
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
  });
}
/** The fronts of a tile, worked out the first time somebody comes near. */
function frontsOf(t) {
  if (t.fronts && !t.opened) {
    t.opened = [];
    for (let k = 0; k < t.fronts.length / KEYS.length; k++) {
      const f = front(t.fronts, k);
      if (!f.real) continue;
      f.holes = openings(f, f.street, f.use);
      t.opened.push(f);
    }
  }
  return t.opened ?? [];
}
const last = new THREE.Vector3(1e9, 0, 0);
let seen = -1,
  reach = 0;
/** Call every frame with the place of the eye. */
export function glaze(eye) {
  if (seen == moved.n && reach == joiner.reach && last.distanceTo(eye) < 2.5) return;
  kinds ?? make();
  seen = moved.n;
  reach = joiner.reach;
  last.copy(eye);
  const r = joiner.reach,
    count = kinds.map(() => 0);
  let full = false;
  for (const t of tiles.values()) {
    if (!t.group || !t.fronts || !r) continue;
    const { x: gx, z: gz } = t.group.position;
    if (Math.abs(gx - eye.x) > r + 125 || Math.abs(gz - eye.z) > r + 125) continue;
    for (const f of frontsOf(t)) {
      // u runs along (nz, 0, -nx)
      const x0 = gx + f.x - eye.x,
        z0 = gz + f.z - eye.z,
        ux = f.nz,
        uz = -f.nx,
        away = -(x0 * f.nx + z0 * f.nz);
      // nobody sees a front from behind; the margin is for the steps until the next time
      if (away < -3) continue;
      const along = Math.max(0, Math.min(f.W, -(x0 * ux + z0 * uz)));
      if (Math.hypot(x0 + ux * along, z0 + uz * along) > r + 0.1) continue;
      for (const o of f.holes) {
        const x = x0 + ux * o.u,
          z = z0 + uz * o.u,
          y = f.base + o.y - eye.y;
        // a hair more than the shader, so that no hole stays empty
        if (x * x + y * y + z * z > (r + 0.05) ** 2) continue;
        const k = pick(o, f),
          m = kinds[k],
          i = count[k];
        if (i >= MAX[k]) {
          full = true;
          continue;
        }
        count[k]++;
        m.instanceMatrix.array.set(
          [ux, 0, uz, 0, 0, 1, 0, 0, f.nx, 0, f.nz, 0, x + eye.x, y + eye.y, z + eye.z, 1],
          i * 16,
        );
        m.instanceColor.array.set([f.r, f.g, f.b], i * 3);
        const a = m.geometry.attributes;
        a.aPa.array.set([o.hx, o.hy, o.cy, f.bw], i * 4);
        a.aPb.array.set([o.fh, o.i, o.f, f.st], i * 4);
        a.aPc.array.set([f.look + 1024 * ['window', 'shop', 'door'].indexOf(o.what), f.seed, o.u, o.y], i * 4);
      }
    }
  }
  kinds.forEach((m, k) => {
    m.count = count[k];
    m.visible = count[k] > 0;
    const a = m.geometry.attributes;
    for (const b of [m.instanceMatrix, m.instanceColor, a.aPa, a.aPb, a.aPc]) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, count[k] * b.itemSize);
      b.needsUpdate = true;
    }
  });
  // too many for the lists: holes only where all of them fit
  if (full && joiner.reach > 15) {
    joiner.reach *= 0.85;
    seen = -1;
  }
  U.near.value.set(eye.x, eye.y, eye.z, full ? 0 : r);
}
