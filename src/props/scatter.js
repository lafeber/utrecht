// Many small things, drawn near the player only: tiles hand over where they stand, and one instanced mesh per kind shows
// those that are close enough. That keeps the number of draw calls the same, however many tiles are loaded.
import * as THREE from 'three';
import { scene, camera } from '../render/engine.js';

const kinds = new Map(),
  o = new THREE.Object3D();
/** How far things are shown, as a factor; the settings for quality change it. */
export const reach = { k: 1 };
/**
 * Makes a kind known. far: metres; max: most at a time; place(o, turn, i, mesh, slot, seed): sets rotation, scale and colour.
 */
export function kind(name, parts, { far = 70, max = 400, place = null, shadow = true } = {}) {
  const meshes = parts.map(([g, m, cast = shadow]) => {
    const I = new THREE.InstancedMesh(g, m, max);
    I.castShadow = cast;
    I.receiveShadow = true;
    I.frustumCulled = false;
    I.count = 0;
    scene.add(I);
    return I;
  });
  kinds.set(name, { meshes, far, max, place, from: new Map() });
}
let stale = true;
/** Gives the things of one tile, four numbers each: x, z, turn, height. */
export function sow(tile, name, list) {
  const k = kinds.get(name);
  if (!k) return;
  if (list?.length) k.from.set(tile, list);
  else k.from.delete(tile);
  stale = true;
}
export function reap(tile) {
  for (const k of kinds.values()) k.from.delete(tile);
  stale = true;
}
/** Things of one kind within r metres: position, height and turn. */
export function thingsNear(name, x, z, r) {
  const out = [];
  for (const [t, list] of kinds.get(name).from) {
    if (!t.group) continue;
    const gx = t.group.position.x,
      gz = t.group.position.z;
    if (Math.abs(gx - x) > r + 101 || Math.abs(gz - z) > r + 101) continue;
    for (let i = 0; i < list.length; i += 4)
      if (Math.hypot(gx + list[i] - x, gz + list[i + 1] - z) < r)
        out.push({ x: gx + list[i], z: gz + list[i + 1], r: list[i + 2], y: list[i + 3] });
  }
  return out;
}
export const rescatter = () => (stale = true);
const at = new THREE.Vector3(1e9, 0, 0);
export function updateScatter(force = false) {
  if (!force && !stale && at.distanceTo(camera.position) < 5) return;
  at.copy(camera.position);
  stale = false;
  for (const k of kinds.values()) {
    const far = k.far * reach.k;
    let n = 0;
    for (const [t, list] of k.from) {
      if (!t.group) continue;
      const gx = t.group.position.x,
        gz = t.group.position.z;
      // a whole tile that is too far off
      if (Math.abs(gx - at.x) > far + 101 || Math.abs(gz - at.z) > far + 101) continue;
      for (let i = 0; i < list.length && n < k.max; i += 4) {
        const x = gx + list[i],
          z = gz + list[i + 1];
        if ((x - at.x) ** 2 + (z - at.z) ** 2 > far * far) continue;
        o.position.set(x, list[i + 3], z);
        o.rotation.set(0, list[i + 2], 0);
        o.scale.setScalar(1);
        const s = Math.abs(Math.sin(list[i] * 12.9898 + list[i + 1] * 78.233) * 43758.5453) % 1;
        k.place?.(o, list[i + 2], k.meshes, n, s);
        o.updateMatrix();
        for (const m of k.meshes) m.setMatrixAt(n, o.matrix);
        n++;
      }
    }
    for (const m of k.meshes) {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
