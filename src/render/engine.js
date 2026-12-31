import * as THREE from 'three';
import { $, touch } from '../dom.js';
export const renderer = new THREE.WebGLRenderer({
  canvas: $('c'),
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.3 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
export const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(68, 1, 0.15, 5000);
scene.add(camera);
scene.fog = new THREE.Fog(0xc9d6dd, 120, 520);
camera.rotation.order = 'YXZ';
export const hemi = new THREE.HemisphereLight(0xffffff, 0x665544, 1);
scene.add(hemi);
export function size() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < innerHeight ? 80 : 66;
  camera.updateProjectionMatrix();
  dispatchEvent(new Event('sized'));
}
addEventListener('resize', size);
size();
