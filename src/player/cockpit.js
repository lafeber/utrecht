import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, tube } from '../props/geometry.js';
import { mats } from '../render/materials/index.js';
import { scene } from '../render/engine.js';
export const cockpit = new THREE.Group();
{
  // omafiets handlebar
  const m = mats.prop,
    S = 0x9a9a9a;
  const g = mergeGeometries([
    tube([-0.12, 0, 0], [0.12, 0, 0], 0.012, S),
    tube([-0.12, 0, 0], [-0.27, 0.035, 0.05], 0.012, S),
    tube([0.12, 0, 0], [0.27, 0.035, 0.05], 0.012, S),
    tube([-0.27, 0.035, 0.05], [-0.31, 0.02, 0.22], 0.012, S),
    tube([0.27, 0.035, 0.05], [0.31, 0.02, 0.22], 0.012, S),
    tube([-0.305, 0.024, 0.14], [-0.315, 0.018, 0.27], 0.019, 0x2b1a10),
    tube([0.305, 0.024, 0.14], [0.315, 0.018, 0.27], 0.019, 0x2b1a10),
    tube([0, 0, 0], [0, -0.4, 0.08], 0.015, 0x111111),
    tint(new THREE.SphereGeometry(0.034, 12, 7, 0, 6.3, 0, 1.6).translate(-0.17, 0.025, 0.02), 0xdddddd),
    tint(new THREE.SphereGeometry(0.05, 12, 8).scale(1, 1, 0.7).translate(0, -0.05, -0.09), 0x222222),
    tint(new THREE.TorusGeometry(0.34, 0.02, 6, 28).rotateY(Math.PI / 2).translate(0, -0.72, -0.32), 0x111111),
    tube([-0.02, -0.1, -0.03], [-0.045, -0.72, -0.32], 0.012, 0x111111),
    tube([0.02, -0.1, -0.03], [0.045, -0.72, -0.32], 0.012, 0x111111),
  ]);
  cockpit.add(new THREE.Mesh(g, m));
  cockpit.visible = false;
  scene.add(cockpit);
}
