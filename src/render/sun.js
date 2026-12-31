import { CSM } from 'three/addons/csm/CSM.js';
import { touch } from '../dom.js';
import { camera, scene } from './engine.js';
import { U } from './uniforms.js';

// Sunlight with shadows in steps: fine near the camera, coarser towards the distance.
export const sun = new CSM({
  camera,
  parent: scene,
  cascades: touch ? 2 : 3,
  maxFar: 300,
  shadowMapSize: touch ? 1024 : 2048,
  shadowBias: -0.0002,
  lightMargin: 160,
  lightFar: 900,
});
sun.lights.forEach((l, i) => (l.shadow.normalBias = [0.03, 0.08, 0.2][i]));
sun.fade = true;
sun.updateFrustums();
addEventListener('sized', () => sun.updateFrustums());

export function setSun(colour, intensity) {
  for (const l of sun.lights) {
    l.color.set(colour);
    l.intensity = intensity;
  }
  sun.lightDirection.copy(U.sunD.value).negate();
}

/** Lets shadows reach `far` metres and follows the camera. Call once per frame, after moving it. */
export function aimSun(far) {
  if (sun.maxFar != far) {
    sun.maxFar = far;
    sun.updateFrustums();
  }
  camera.updateMatrixWorld();
  sun.update();
}
