import * as THREE from 'three';
// Shared by the sky and all materials.
export const U = {
  time: { value: 0 },
  night: { value: 0 },
  top: { value: new THREE.Color() },
  hor: { value: new THREE.Color() },
  sunC: { value: new THREE.Color() },
  sunD: { value: new THREE.Vector3(0, 1, 0) },
};
