// The whole city in a light version: blocks, tree tops and a small map per tile. Shown where no detailed tile is loaded.
import * as THREE from 'three';
import { T } from '../config.js';
import { origin } from '../state.js';
import { scene } from '../render/engine.js';
import { patch, std } from '../render/materials/patch.js';
import { fetchPacked, unpack } from './format.js';
import { city, tiles } from './tiles.js';

const group = new THREE.Group(),
  blocks = patch(std({ vertexColors: true, flatShading: true }), [], 'C*=.86+.28*vn(vL.xz*.012);'),
  leaves = patch(std({ color: 0x3c5422, flatShading: true }), [], 'C*=.7+.5*vn(vL.xy*.9+vL.z);'),
  crown = new THREE.IcosahedronGeometry(1, 0).scale(0.36, 0.42, 0.36).translate(0, 0.62, 0),
  quad = new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2);
// colours of the raster codes, linear, as the street-level materials average out
const GROUND = [
  [70, 62, 56],
  [14, 22, 17],
  [46, 70, 24],
  [30, 46, 16],
  [104, 100, 95],
  [82, 62, 54],
  [100, 38, 28],
  [80, 76, 64],
  [68, 62, 58],
  [70, 62, 56],
  [96, 88, 82],
  [70, 62, 56],
  [96, 88, 82],
];
const list = [];
/** Whether the far city is there; the haze can then lie further away. */
export const far = { ready: false };

export async function loadFar() {
  let data;
  try {
    data = unpack(await fetchPacked(`${city}far.bin`));
  } catch {
    return; // no finished city: the haze stays close
  }
  const o = new THREE.Object3D();
  for (const [name, y] of Object.entries(data.heights)) {
    const a = k => data.arrays[`${name}:${k}`],
      [tx, ty] = name.split('_').map(Number),
      g = new THREE.Group();
    if (a('p').length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(a('p'), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(a('c'), 3, true));
      geo.setIndex(new THREE.BufferAttribute(a('i'), 1));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, blocks);
      m.scale.setScalar(0.1);
      g.add(m);
    }
    const t = a('t'),
      n = t.length / 4;
    if (n) {
      const I = new THREE.InstancedMesh(crown, leaves, n);
      for (let i = 0; i < n; i++) {
        o.position.set(t[i * 4] / 10, t[i * 4 + 3] / 10, t[i * 4 + 1] / 10);
        o.scale.setScalar(t[i * 4 + 2] / 10);
        o.updateMatrix();
        I.setMatrixAt(i, o.matrix);
      }
      I.computeBoundingSphere();
      g.add(I);
    }
    const px = new Uint8Array(100 * 100 * 4),
      map = a('m');
    map.forEach((c, i) => px.set([...(GROUND[c] ?? GROUND[0]), 255], i * 4));
    const tex = new THREE.DataTexture(px, 100, 100);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    const floor = new THREE.Mesh(quad, patch(std({ map: tex }), [], ''));
    floor.position.y = y - 0.6;
    floor.receiveShadow = true;
    g.add(floor);
    group.add(g);
    list.push({ tx, ty, g, key: `${tx},${ty}` });
  }
  scene.add(group);
  far.ready = true;
  updateFar();
}

/** Shows the light version of every tile that is not there in detail. */
export function updateFar() {
  for (const { tx, ty, g, key } of list) {
    g.position.set((tx + 0.5) * T - origin.x, 0, origin.y - (ty + 0.5) * T);
    g.visible = !tiles.get(key)?.group;
  }
}
