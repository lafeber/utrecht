import * as THREE from 'three';
// Shared by the sky and all materials.
export const U = {
  time: { value: 0 },
  night: { value: 0 },
  top: { value: new THREE.Color() },
  hor: { value: new THREE.Color() },
  sunC: { value: new THREE.Color() },
  photo: { value: null }, // the sky photo, what its brightest value stands for, and how far it is turned
  photoK: { value: new THREE.Vector2(0, 0) },
  wind: { value: 0.6 }, // 0 still, 1 a storm
  rain: { value: 0 }, // falling now
  damp: { value: 0 }, // how wet the streets are
  mist: { value: 0 },
  snow: { value: 0 },
  ice: { value: 0 }, // 1: one can stand on the canals
  // the lamps nearest to the player: place and strength
  lamps: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e3, 0, 0)) },
  near: { value: new THREE.Vector4(0, -1e4, 0, 0) }, // real windows stand within w metres of this spot
  season: { value: 0 }, // 0 summer, 1 autumn, 2 winter, 3 spring
  sunD: { value: new THREE.Vector3(0, 1, 0) },
  // water: level near the player, its colour, whether the eye is below it, and how wet the lens is
  level: { value: -1e3 },
  murk: { value: new THREE.Color(0.05, 0.07, 0.04) },
  under: { value: 0 },
  wet: { value: 0 },
  waves: { value: null }, // height, foam, distance to the shore, whether there is water
  window: { value: new THREE.Vector4(0, 0, 1, 0) }, // corner and size of the square of waves; w: in use
  mirror: { value: null },
  mirrorM: { value: new THREE.Matrix4() },
  mirrorOn: { value: 0 },
};
