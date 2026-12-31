import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blob, box, cyl, tint, tube, wheel } from './geometry.js';
export const bikeGeo = mergeGeometries([
  wheel(-0.52),
  wheel(0.52),
  tube([0, 0.36, -0.52], [0, 0.95, -0.36], 0.017, 0x111111),
  tube([0, 0.5, 0.1], [0, 0.62, -0.42], 0.02, 0x111111),
  tube([0, 0.3, 0.08], [0, 0.92, 0.22], 0.018, 0x111111),
  tube([0, 0.3, 0.08], [0, 0.36, 0.52], 0.014, 0x111111),
  tube([0, 0.72, 0.17], [0, 0.36, 0.52], 0.012, 0x111111),
  tube([0, 0.3, 0.08], [0, 0.5, -0.4], 0.02, 0x111111),
  box(0.17, 0.07, 0.26, 0x3a2416, 0, 0.97, 0.24),
  tube([-0.27, 1.06, -0.2], [0.27, 1.06, -0.2], 0.014, 0xaaaaaa),
  tube([0, 0.92, -0.36], [0, 1.06, -0.28], 0.014, 0xaaaaaa),
  box(0.16, 0.02, 0.38, 0x222222, 0, 0.75, 0.56),
  box(0.34, 0.24, 0.26, 0x4d3520, 0, 0.9, -0.62),
]);
export const G = {
  tree: mergeGeometries([
    cyl(0.13, 0.22, 4.4, 0x4a3b2e, 0, 2.2),
    tube([0, 3.4, 0], [1.1, 5.4, 0.3], 0.07, 0x4a3b2e),
    tube([0, 3.6, 0], [-0.9, 5.6, -0.5], 0.07, 0x4a3b2e),
    blob(2.1, 0, 7.1, 0, 0x55742c),
    blob(1.6, 1.35, 5.9, 0.5, 0x4a6827),
    blob(1.55, -1.2, 6, -0.6, 0x5d7d30),
    blob(1.35, 0.1, 5.8, 1.35, 0x4a6827, 1),
    blob(1.3, 0.2, 6.1, -1.4, 0x55742c, 1),
  ]),
  shrub: blob(0.75, 0, 0.42, 0, 0x3f5f24, 1),
  lamp: mergeGeometries([
    cyl(0.045, 0.075, 4.1, 0x1d2b24, 0, 2.05),
    cyl(0.12, 0.14, 0.5, 0x1d2b24, 0, 0.25),
    cyl(0.03, 0.24, 0.2, 0x1d2b24, 0, 4.72),
    cyl(0.1, 0.06, 0.08, 0x1d2b24, 0, 4.14),
  ]),
  head: new THREE.CylinderGeometry(0.19, 0.11, 0.44, 6).translate(0, 4.4, 0),
  post: mergeGeometries([cyl(0.07, 0.08, 0.85, 0x7a1717, 0, 0.42), cyl(0.082, 0.082, 0.1, 0xeeeeee, 0, 0.7)]),
  bike: bikeGeo,
  table: mergeGeometries([
    cyl(0.36, 0.36, 0.03, 0x6b4a2c, 0, 0.74, 0, 14),
    cyl(0.025, 0.03, 0.72, 0x1c1c1c, 0, 0.37),
    cyl(0.2, 0.22, 0.02, 0x1c1c1c, 0, 0.02, 0, 10),
    ...[-1, 1].flatMap(s => [
      box(0.42, 0.03, 0.42, 0x7a5a38, s * 0.68, 0.46, 0),
      box(0.03, 0.42, 0.4, 0x7a5a38, s * 0.9, 0.7, 0),
      ...[-0.18, 0.18].flatMap(z => [0.5, 0.86].map(x => tube([s * x, 0, z], [s * x, 0.46, z], 0.014, 0x1c1c1c))),
    ]),
  ]),
  parasol: mergeGeometries([
    tube([0, 0.7, 0], [0, 2.5, 0], 0.022, 0xb0a48c),
    tint(new THREE.ConeGeometry(1.25, 0.42, 8, 1, true).translate(0, 2.42, 0), 0xffffff),
    tint(new THREE.ConeGeometry(1.24, 0.41, 8, 1, true).scale(-1, 1, 1).translate(0, 2.41, 0), 0x9a9a9a),
  ]),
  pool: new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2).translate(0, 0.05, 0),
};
