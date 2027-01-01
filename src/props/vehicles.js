// Cars and vans without brands; buses, trams and trains are in transit.js. All look towards -z; wheels stand on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, tint } from './geometry.js';
const M = mergeGeometries,
  GLASS = 0x0d1216,
  TYRE = 0x0c0c0c,
  WHITE = 0xffffff;
/** A side view, pushed out to a width, with rounded edges. Points run [along, up]; along 0 is the nose. */
function body(points, width, hex, round = 0.07) {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))),
    g = new THREE.ExtrudeGeometry(s, {
      depth: width - round * 2,
      bevelEnabled: true,
      bevelSize: round * 0.6,
      bevelThickness: round,
      bevelSegments: 2,
      curveSegments: 4,
    });
  g.translate(0, 0, -(width - round * 2) / 2).rotateY(-Math.PI / 2);
  return tint(g, hex);
}
const wheel = (x, z, r, w = 0.2) =>
  M([
    tint(new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).translate(x, r, z), TYRE),
    tint(
      new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.01, 14).rotateZ(Math.PI / 2).translate(x, r, z),
      0x8d9093,
    ),
  ]);
const four = (w, z0, z1, r) => [-1, 1].flatMap(s => [z0, z1].map(z => wheel(s * w, z, r)));

export const car = M([
  body(
    [
      [-2.05, 0.3],
      [-2.1, 0.55],
      [-2.02, 0.74],
      [-1.15, 0.9],
      [-1, 0.94],
      [1.5, 0.96],
      [2.0, 0.9],
      [2.08, 0.6],
      [2.02, 0.3],
    ],
    1.74,
    WHITE,
  ),
  body(
    [
      [-1.2, 0.9],
      [-0.42, 1.4],
      [1.1, 1.44],
      [1.85, 0.95],
    ],
    1.5,
    GLASS,
    0.1,
  ),
  body(
    [
      [-0.5, 1.38],
      [-0.3, 1.46],
      [1.05, 1.49],
      [1.25, 1.38],
    ],
    1.34,
    WHITE,
    0.06,
  ),
  ...[-1, 1].flatMap(s => [
    box(0.05, 0.5, 0.07, WHITE, s * 0.74, 1.16, 0.32),
    box(0.16, 0.1, 0.09, WHITE, s * 0.95, 0.98, -0.75),
    box(0.32, 0.11, 0.05, 0xe9ecee, s * 0.6, 0.68, -2.1),
    box(0.26, 0.13, 0.05, 0x7a0f0f, s * 0.66, 0.78, 2.07),
  ]),
  box(0.9, 0.16, 0.03, 0x15181a, 0, 0.5, -2.13),
  box(0.5, 0.11, 0.02, 0xe8b81e, 0, 0.52, 2.13),
  ...four(0.78, -1.28, 1.3, 0.31),
]);
export const van = M([
  body(
    [
      [-2.5, 0.35],
      [-2.55, 0.8],
      [-2.4, 1.1],
      [-1.75, 1.25],
      [-1.05, 2.2],
      [-0.85, 2.3],
      [2.6, 2.34],
      [2.68, 2.2],
      [2.66, 0.35],
    ],
    1.95,
    WHITE,
  ),
  body(
    [
      [-1.76, 1.3],
      [-1.12, 2.12],
      [-0.35, 2.12],
      [-0.35, 1.3],
    ],
    1.99,
    GLASS,
    0.03,
  ),
  ...[-1, 1].flatMap(s => [
    box(0.12, 0.26, 0.1, 0x15181a, s * 1.1, 1.4, -1.45),
    box(0.3, 0.16, 0.05, 0xe9ecee, s * 0.72, 0.92, -2.52),
    box(0.1, 0.4, 0.05, 0x7a0f0f, s * 0.9, 1.1, 2.68),
  ]),
  box(0.5, 0.11, 0.02, 0xe8b81e, 0, 0.6, 2.7),
  ...four(0.88, -1.65, 1.7, 0.35),
]);
