// Cars, vans, buses, trams and trains without brands. All look towards -z; wheels stand on y = 0.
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
/** A box on wheels for passengers: bus, tram part or carriage. `stripe` gets the colour of the line. */
function coach({
  long,
  wide = 2.5,
  high = 3,
  floor = 0.35,
  nose = 0.25,
  doors = [],
  wheels = [],
  r = 0.45,
  base = WHITE,
  low = 0x2a2d30,
  windows = [1.15, 2.45],
}) {
  const h = long / 2,
    P = [
      body(
        [
          [-h + nose * 0.2, floor],
          [-h, floor + 0.5],
          [-h + nose, high - 0.25],
          [-h + nose + 0.25, high],
          [h - 0.2, high],
          [h, high - 0.2],
          [h, floor],
        ],
        wide,
        base,
        0.1,
      ),
      box(wide + 0.03, 0.28, long - 0.5, low, 0, floor + 0.12, 0),
      box(wide - 0.5, 0.18, long * 0.6, 0xb9bcbc, 0, high + 0.09, 0.4),
    ],
    [y0, y1] = windows;
  for (const s of [-1, 1]) {
    P.push(box(0.03, y1 - y0, long - 1.1, GLASS, s * (wide / 2 + 0.005), (y0 + y1) / 2, 0.15));
    for (let z = -h + 1.6; z < h - 0.8; z += 1.5)
      P.push(box(0.035, y1 - y0, 0.07, 0x1d2124, s * (wide / 2 + 0.01), (y0 + y1) / 2, z));
    for (const z of doors)
      P.push(
        box(0.045, y1 - floor - 0.05, 1.25, 0x23292d, s * (wide / 2 + 0.012), (y1 + floor) / 2, z),
        box(0.05, y1 - floor - 0.2, 0.04, 0xb8bcbc, s * (wide / 2 + 0.014), (y1 + floor) / 2, z),
      );
    P.push(
      box(0.34, 0.16, 0.06, 0xf2f2ea, s * (wide / 2 - 0.35), floor + 0.45, -h - 0.03),
      box(0.16, 0.34, 0.06, 0x8a1010, s * (wide / 2 - 0.2), floor + 0.6, h + 0.08),
    );
  }
  P.push(
    box(wide - 0.3, 1.35, 0.05, GLASS, 0, high - 1.15, -h + nose * 0.55),
    box(wide - 0.9, 0.24, 0.05, 0x1a1206, 0, high - 0.28, -h + nose - 0.02),
  );
  for (const z of wheels) for (const s of [-1, 1]) P.push(wheel(s * (wide / 2 - 0.16), z, r, 0.28));
  return M(P);
}
export const bus = coach({ long: 12, doors: [-4.9, 0.2, 3.9], wheels: [-3.2, 2.7] });
export const tram = coach({
  long: 10.4,
  wide: 2.6,
  high: 3.3,
  floor: 0.3,
  nose: 0.05,
  doors: [-2.6, 2.6],
  windows: [1.1, 2.6],
  low: 0x3a3d40,
});
export const tramHead = coach({
  long: 7.6,
  wide: 2.6,
  high: 3.3,
  floor: 0.3,
  nose: 1.1,
  doors: [1.2],
  windows: [1.1, 2.6],
  low: 0x3a3d40,
});
export const carriage = coach({
  long: 25,
  wide: 2.85,
  high: 4,
  floor: 0.9,
  nose: 0.1,
  doors: [-8.5, 8.5],
  windows: [1.9, 3],
  low: 0x2b3038,
});
/** What a tram or train shows where its parts meet. */
export const bellows = M([box(2.3, 2.5, 0.9, 0x1a1a1a, 0, 1.75, 0)]);
