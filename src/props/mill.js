// The windmill Rijn en Zon: a brick tower on eight sides with a gallery, a thatched cap and sails that follow the wind.
// Proportions after its kind, the Dutch gallery mill of around 1913; not measured.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { origin } from '../state.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { U } from '../render/uniforms.js';
import { MILL } from '../world/landmarks.js';
import { floor } from '../world/tiles.js';
import { box, tint, tube } from './geometry.js';

const BRICK = 0x6e3a28,
  DARK = 0x4f2a1e,
  GREEN = 0x1f4030,
  WHITE = 0xe8e4da,
  THATCH = 0x6a5a40,
  GALLERY = 13,
  TOP = 24.5,
  SAIL = 13.2,
  ring = (r0, r1, h, hex, y, s = 8) =>
    tint(new THREE.CylinderGeometry(r0, r1, h, s).rotateY(Math.PI / 8).translate(0, y + h / 2, 0), hex),
  around = (n, fn) => Array.from({ length: n }, (_, i) => fn((i / n) * Math.PI * 2)),
  P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
const body = mergeGeometries([
  ring(5.6, 6.6, GALLERY, BRICK, 0),
  ring(5.75, 5.75, 0.35, WHITE, GALLERY - 0.6),
  ring(3.5, 5.3, TOP - GALLERY, DARK, GALLERY),
  ring(3.75, 3.65, 0.5, WHITE, TOP - 0.35),
  // doors and windows
  ...around(4, a => box(1.8, 2.8, 0.25, GREEN, 0, 1.4, 6.05).rotateY(a + Math.PI / 4)),
  ...[4.6, 8].flatMap(y => around(8, a => box(0.9, 1.4, 0.2, WHITE, 0, y, 6.2 - y * 0.075).rotateY(a))),
  ...[4.6, 8].flatMap(y => around(8, a => box(0.72, 1.2, 0.24, 0x12181c, 0, y, 6.2 - y * 0.075).rotateY(a))),
  ...around(4, a => box(0.8, 1.2, 0.24, 0x12181c, 0, 17.5, 4.35).rotateY(a)),
  // the gallery with its railing and struts
  tint(new THREE.CylinderGeometry(8.1, 8.1, 0.16, 16).translate(0, GALLERY, 0), 0x7a6a54),
  ...around(16, a => tube(P(a, 8, GALLERY), P(a, 8, GALLERY + 1.1), 0.05, WHITE)),
  ...around(16, a => tube(P(a, 8, GALLERY + 1.1), P(a + Math.PI / 8, 8, GALLERY + 1.1), 0.05, WHITE)),
  ...around(16, a => tube(P(a, 8, GALLERY + 0.55), P(a + Math.PI / 8, 8, GALLERY + 0.55), 0.035, WHITE)),
  ...around(16, a => tube(P(a, 7.8, GALLERY - 0.1), P(a, 5.85, GALLERY - 3), 0.1, GREEN)),
]);
const cap = mergeGeometries([
  tint(new THREE.SphereGeometry(1, 16, 9, 0, 6.3, 0, 1.6).scale(3.7, 3.4, 4.5).translate(0, TOP, 0), THATCH),
  box(5.6, 0.35, 0.4, WHITE, 0, TOP + 0.1, -3.9),
  box(2.4, 2.6, 0.3, GREEN, 0, TOP + 1.3, -3.9),
  tube([0, TOP + 1.7, -3], [0, TOP + 1.95, -6.1], 0.34, 0x2a2622),
  // the tail, by which the miller turns the cap
  ...[-1, 1].flatMap(s => [
    tube([s * 3, TOP + 0.4, 3], [s * 0.3, GALLERY + 1, 10.4], 0.13, WHITE),
    tube([s * 2.8, TOP + 0.3, -2], [s * 0.3, GALLERY + 1.6, 9.8], 0.11, WHITE),
  ]),
  tube([0, TOP + 1.5, 4], [0, GALLERY + 0.7, 10.6], 0.17, GREEN),
]);
const sails = mergeGeometries(
  [0, 1, 2, 3].flatMap(i => {
    const parts = [tube([0, 0, 0], [0, SAIL, 0], 0.16, 0x7a1f1c)];
    for (let y = 2; y < SAIL; y += 0.62) parts.push(box(2.05, 0.05, 0.05, WHITE, 0.78, y, -0.02));
    for (const x of [-0.22, 0.6, 1.2, 1.78]) parts.push(box(0.05, SAIL - 2, 0.05, WHITE, x, SAIL / 2 + 1, -0.03));
    // cloth on two of the four, half furled
    if (i % 2 == 0) parts.push(box(1.55, SAIL - 5.5, 0.03, 0x8a4a34, 1, SAIL / 2 + 0.2, -0.07));
    return parts.map(g => g.rotateZ((i * Math.PI) / 2));
  }),
);
const group = new THREE.Group(),
  turning = new THREE.Group(),
  mesh = g => {
    const m = new THREE.Mesh(g, mats.prop);
    m.castShadow = m.receiveShadow = true;
    return m;
  },
  wheel = mesh(sails);
wheel.position.set(0, TOP + 1.95, -5.9);
turning.add(mesh(cap), wheel);
group.add(mesh(body), turning);
group.scale.setScalar(1.1);
// out of the wind, which comes from the south-west here
turning.rotation.y = 3.7;
scene.add(group);
let speed = 0;
export function updateMill(dt) {
  group.position.x = MILL.x - origin.x;
  group.position.z = origin.y - MILL.y;
  const g = floor(group.position.x + 9, group.position.z);
  group.position.y = g.c == -1 ? -3 : g.h;
  speed += (Math.min(1.5, Math.max(0, U.wind.value - 0.15) * 1.5) - speed) * Math.min(1, dt * 0.3);
  wheel.rotation.z -= speed * dt;
}
