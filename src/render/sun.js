import { scene, sun } from './engine.js';
import { U } from './uniforms.js';

/** Points the sun at (x, z) and lets its shadows cover `reach` metres around it. */
export function aimSun(x, z, reach) {
  const cam = sun.shadow.camera;
  if (cam.right != reach) {
    Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach, far: 700 });
    cam.updateProjectionMatrix();
  }
  sun.target.position.set(x, 0, z);
  sun.position.copy(U.sunD.value).multiplyScalar(300).add(sun.target.position);
  scene.updateMatrixWorld();
}
