import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cyl, tint, tube } from './geometry.js';
export const G = {
  lamp: mergeGeometries([
    cyl(0.045, 0.075, 4.1, 0x1d2b24, 0, 2.05),
    cyl(0.12, 0.14, 0.5, 0x1d2b24, 0, 0.25),
    cyl(0.03, 0.24, 0.2, 0x1d2b24, 0, 4.72),
    cyl(0.1, 0.06, 0.08, 0x1d2b24, 0, 4.14),
  ]),
  head: new THREE.CylinderGeometry(0.19, 0.11, 0.44, 6).translate(0, 4.4, 0),
  post: mergeGeometries([cyl(0.07, 0.08, 0.85, 0x7a1717, 0, 0.42), cyl(0.082, 0.082, 0.1, 0xeeeeee, 0, 0.7)]),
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
