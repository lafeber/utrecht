import * as THREE from 'three';
import { $, touch } from '../dom.js';
export const renderer = new THREE.WebGLRenderer({
  canvas: $('c'),
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.3 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
export const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(68, 1, 0.15, 1500);
scene.add(camera);
scene.fog = new THREE.Fog(0xc9d6dd, 120, 520);
camera.rotation.order = 'YXZ';
export const sun = new THREE.DirectionalLight(0xffffff, 3),
  hemi = new THREE.HemisphereLight(0xffffff, 0x665544, 1);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.06;
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 420 });
scene.add(sun, sun.target, hemi);
export function size() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 80 : 66;
  camera.updateProjectionMatrix();
}
addEventListener('resize', size);
size();
