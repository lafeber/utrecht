// What the water reflects: the scene once more, seen from as far below the water as the eye is above it.
import * as THREE from 'three';
import { camera, renderer, scene } from './engine.js';
import { mats } from './materials/index.js';
import { U } from './uniforms.js';

const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
  view = new THREE.PerspectiveCamera(),
  size = new THREE.Vector2(),
  turn = new THREE.Vector3(1, -1, 1),
  flip = new THREE.Matrix4(),
  plane = new THREE.Plane(),
  clip = new THREE.Vector4(),
  q = new THREE.Vector4(),
  frustum = new THREE.Frustum(),
  half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
U.mirror.value = target.texture;
/** Things that are too close to the eye to belong in a reflection. */
export const unseen = new Set();
/** Water meshes; while none is in view there is nothing to do. */
export const waters = new Set();

export function mirror(on) {
  const level = U.level.value,
    up = camera.position.y - level;
  U.mirrorOn.value = 0;
  if (!on || level < -500 || up < 0.02 || up > 60) return;
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(flip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let seen = false;
  for (const w of waters)
    if (w.parent?.parent && frustum.intersectsObject(w)) {
      seen = true;
      break;
    }
  if (!seen) return;

  // mirrored in the plane y = level; the image is turned upside down again, so faces keep their front
  flip.makeScale(1, -1, 1).setPosition(0, 2 * level, 0);
  view.matrixAutoUpdate = false;
  view.near = camera.near;
  view.far = camera.far;
  view.matrix.multiplyMatrices(flip, camera.matrixWorld).scale(turn);
  view.matrixWorld.copy(view.matrix);
  view.matrixWorldInverse.copy(view.matrixWorld).invert();
  view.projectionMatrix.copy(camera.projectionMatrix);
  U.mirrorM.value.copy(half).multiply(view.projectionMatrix).multiply(view.matrixWorldInverse);
  // cut off what lies below the water: the near plane is laid along it (Lengyel's oblique frustum)
  plane.setComponents(0, 1, 0, -level + 0.02).applyMatrix4(view.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = view.projectionMatrix.elements;
  q.x = (Math.sign(clip.x) + e[8]) / e[0];
  q.y = (Math.sign(clip.y) + e[9]) / e[5];
  q.z = -1;
  q.w = (1 + e[10]) / e[14];
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1;
  e[14] = clip.w;
  view.projectionMatrixInverse.copy(view.projectionMatrix).invert();

  renderer.getDrawingBufferSize(size).multiplyScalar(0.5).ceil();
  if (target.width != size.x || target.height != size.y) target.setSize(size.x, size.y);
  const hidden = [mats.water, mats.waterNear, mats.mud].filter(m => m.visible),
    away = [...unseen].filter(o => o.visible);
  for (const o of [...hidden, ...away]) o.visible = false;
  renderer.setRenderTarget(target);
  renderer.render(scene, view);
  for (const o of [...hidden, ...away]) o.visible = true;
  renderer.shadowMap.autoUpdate = false; // this pass made the shadows; the next one can use them
  U.mirrorOn.value = 1;
}
/** After the main picture: shadows are to be drawn anew. */
export const mirrored = () => (renderer.shadowMap.autoUpdate = true);
