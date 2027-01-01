// Street furniture, as plain as it is in Utrecht: dark green iron, hardwood, concrete. No brands.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mats } from '../render/materials/index.js';
import { box, cyl, tint, tube } from './geometry.js';
import { G } from './models.js';
import { parked } from './bicycle.js';
import { car, van } from './vehicles.js';
import { hedge, shrub } from './trees.js';
import { kind } from './scatter.js';

const IRON = 0x1d2b24,
  WOOD = 0x7a5636,
  STEEL = 0x8b9093,
  M = mergeGeometries,
  disc = (r, hex, y) => tint(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2).translate(0, y, 0), hex);
const cover = (r, hex) =>
  M([
    disc(r, hex, 0.016),
    tint(new THREE.RingGeometry(r * 0.78, r * 0.86, 20).rotateX(-Math.PI / 2).translate(0, 0.019, 0), 0x15130f),
    ...[0, 1, 2, 3].map(i => box(r * 1.1, 0.004, 0.025, 0x15130f, 0, 0.018, (i - 1.5) * r * 0.32)),
  ]);
/** The order is that of KIND in scripts/city/street.mjs. */
export const THINGS = [
  // bench
  M([
    ...[0, 1, 2, 3].map(i => box(1.8, 0.035, 0.09, WOOD, 0, 0.45, -0.16 + i * 0.11)),
    ...[0, 1, 2].map(i => box(1.8, 0.09, 0.03, WOOD, 0, 0.6 + i * 0.12, 0.24 + i * 0.035)),
    ...[-0.75, 0.75].flatMap(x => [
      tube([x, 0, -0.16], [x, 0.44, -0.18], 0.022, IRON),
      tube([x, 0, 0.3], [x, 0.9, 0.33], 0.022, IRON),
      tube([x, 0.43, -0.2], [x, 0.43, 0.27], 0.02, IRON),
      tube([x, 0.64, -0.2], [x, 0.66, 0.28], 0.018, IRON),
    ]),
  ]),
  // bin
  M([
    cyl(0.21, 0.2, 0.72, 0x23402f, 0, 0.5, 0, 14),
    cyl(0.235, 0.235, 0.05, IRON, 0, 0.88, 0, 14),
    cyl(0.15, 0.2, 0.1, IRON, 0, 0.95, 0, 14),
    box(0.24, 0.1, 0.03, 0x0c0c0c, 0, 0.76, -0.2),
    cyl(0.05, 0.05, 0.16, IRON, 0, 0.08),
  ]),
  // pillar for posters
  M([
    cyl(0.62, 0.62, 2.7, 0x8a8c84, 0, 1.55, 0, 22),
    cyl(0.7, 0.7, 0.2, IRON, 0, 0.1, 0, 22),
    cyl(0.74, 0.7, 0.16, IRON, 0, 2.95, 0, 22),
    cyl(0.08, 0.62, 0.36, IRON, 0, 3.2, 0, 22),
    ...Array.from({ length: 9 }, (_, i) => {
      const a = i * 0.7 + 0.2,
        hue = [0xc2402c, 0xe0b23c, 0x2f6d8a, 0xe6e0d0, 0x3d7a4a, 0x8a3f6b, 0xd9772e, 0x25324a, 0xbfc9c2][i];
      return tint(
        new THREE.CylinderGeometry(0.632, 0.632, 0.84, 5, 1, true, a, 0.58).translate(0, 1.05 + (i % 3) * 0.86, 0),
        hue,
      );
    }),
  ]),
  // shelter at a stop
  M([
    box(3.8, 0.07, 1.5, 0x33393b, 0, 2.45, 0),
    ...[-1.8, 1.8].flatMap(x => [
      tube([x, 0, 0.62], [x, 2.42, 0.62], 0.035, STEEL),
      tube([x, 0, -0.5], [x, 2.42, -0.5], 0.035, STEEL),
    ]),
    box(3.6, 0.05, 0.05, STEEL, 0, 0.4, 0.62),
    box(3.6, 0.05, 0.05, STEEL, 0, 2.2, 0.62),
    ...[-0.9, 0, 0.9].map(x => box(0.03, 1.8, 0.03, STEEL, x, 1.3, 0.62)),
    box(2.2, 0.05, 0.34, WOOD, -0.3, 0.5, 0.36),
    box(0.08, 1.5, 1, 0x2a5f86, 1.84, 1.3, 0.05),
    box(0.1, 1.3, 0.85, 0xd8dcd6, 1.84, 1.3, 0.05),
  ]),
  // cabinet
  M([
    box(1.1, 1.15, 0.42, 0x5f6a5e, 0, 0.6, 0),
    box(1.16, 0.06, 0.48, 0x515b50, 0, 1.2, 0),
    box(0.02, 0.95, 0.01, 0x2f352e, 0, 0.6, -0.215),
    box(0.05, 0.14, 0.03, 0x1a1a1a, 0.08, 0.65, -0.22),
  ]),
  // gully
  M([
    box(0.42, 0.01, 0.42, 0x2a2927, 0, 0.012, 0),
    ...[0, 1, 2, 3, 4].map(i => box(0.3, 0.004, 0.032, 0x060606, 0, 0.019, (i - 2) * 0.072)),
  ]),
  cover(0.34, 0x35332f),
  // hydrant cover, with a blue rim
  M([disc(0.17, 0x2c4f7d, 0.015), disc(0.13, 0x35332f, 0.018)]),
  // mooring post in the water
  M([cyl(0.13, 0.14, 3.4, 0x3b2c1e, 0, 0.1, 0, 9), cyl(0.145, 0.145, 0.08, 0x8f8f88, 0, 1.78, 0, 9)]),
  // rack
  M(
    [0, 1, 2, 3].flatMap(i => [
      tube([0.75 * (i - 1.5), 0, -0.4], [0.75 * (i - 1.5), 0.78, -0.4], 0.025, STEEL),
      tube([0.75 * (i - 1.5), 0.78, -0.4], [0.75 * (i - 1.5), 0.78, 0.4], 0.025, STEEL),
      tube([0.75 * (i - 1.5), 0.78, 0.4], [0.75 * (i - 1.5), 0, 0.4], 0.025, STEEL),
    ]),
  ),
  // planter
  M([
    box(0.95, 0.5, 0.42, 0x3a3f3c, 0, 0.25, 0),
    box(0.87, 0.02, 0.34, 0x1d150e, 0, 0.5, 0),
    ...Array.from({ length: 16 }, (_, i) => {
      const x = ((i % 8) - 3.5) * 0.11,
        z = (i > 7 ? 1 : -1) * 0.08,
        h = 0.18 + ((i * 37) % 11) * 0.016;
      return tint(
        new THREE.IcosahedronGeometry(0.1, 1).scale(1, 1.2, 1).translate(x, 0.5 + h * 0.5, z),
        i % 3 ? 0x3f6425 : [0xc23b4a, 0xe8c23a, 0xd98bb0, 0xf0ece0][i % 4],
      );
    }),
  ]),
  // sign post
  M([
    tube([0, 0, 0], [0, 2.5, 0], 0.03, STEEL),
    tint(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 24).rotateX(Math.PI / 2).translate(0, 2.25, -0.04), 0x1c4f9c),
    tint(new THREE.CylinderGeometry(0.26, 0.26, 0.022, 24).rotateX(Math.PI / 2).translate(0, 2.25, -0.041), 0x2458ad),
    box(0.05, 0.3, 0.01, 0xf0f0f0, 0, 2.25, -0.055),
  ]),
  // a statue, of nobody in particular
  M([
    box(0.8, 1.1, 0.8, 0x8d8a80, 0, 0.55, 0),
    box(0.95, 0.14, 0.95, 0x7d7a71, 0, 0.07, 0),
    box(0.88, 0.08, 0.88, 0x7d7a71, 0, 1.12, 0),
    cyl(0.2, 0.3, 0.9, 0x3f5147, 0, 1.6, 0, 10),
    cyl(0.24, 0.2, 0.5, 0x3f5147, 0, 2.25, 0, 10),
    tint(new THREE.SphereGeometry(0.15, 12, 9).translate(0, 2.7, 0), 0x3f5147),
    tube([0.22, 2.4, 0], [0.42, 1.9, -0.18], 0.07, 0x3f5147),
    tube([-0.22, 2.4, 0], [-0.34, 1.95, 0.05], 0.07, 0x3f5147),
  ]),
  // picnic table
  M([
    ...[-0.3, -0.1, 0.1, 0.3].map(z => box(1.8, 0.04, 0.18, WOOD, 0, 0.74, z)),
    ...[-0.72, 0.72].map(z => box(1.8, 0.04, 0.26, WOOD, 0, 0.45, z)),
    ...[-0.65, 0.65].flatMap(x => [
      tube([x, 0, -0.65], [x, 0.74, -0.2], 0.04, WOOD),
      tube([x, 0, 0.65], [x, 0.74, 0.2], 0.04, WOOD),
      tube([x, 0.43, -0.8], [x, 0.43, 0.8], 0.035, WOOD),
    ]),
  ]),
  // fountain
  M([
    cyl(1.5, 1.55, 0.45, 0x8d8a80, 0, 0.22, 0, 24),
    cyl(1.3, 1.3, 0.02, 0x2b3b36, 0, 0.44, 0, 24),
    cyl(0.18, 0.26, 1.2, 0x8d8a80, 0, 0.9, 0, 12),
    cyl(0.62, 0.2, 0.2, 0x8d8a80, 0, 1.5, 0, 20),
  ]),
];
const col = new THREE.Color(),
  paint = (I, n, hex) => I.setColorAt(n, col.setHex(hex));
THINGS.forEach((g, i) =>
  kind(`thing${i}`, [[g, mats.prop, i < 5 || i > 7]], {
    far: [110, 90, 160, 170, 100, 38, 38, 32, 130, 90, 90, 110, 170, 110, 170][i],
    max: i > 4 && i < 8 ? 500 : 120,
  }),
);

kind('bike', [[parked(), mats.prop]], {
  far: 75,
  max: 420,
  place(o, r, [I], n, s) {
    o.rotation.z = 0.12;
    o.scale.setScalar(0.95 + s * 0.08);
    paint(I, n, s < 0.55 ? 0xffffff : [0xbfd0e6, 0xe6bfbf, 0xc6e0cc, 0xf0e0b8][Math.floor(s * 97) % 4]);
  },
});
kind('hedge', hedge, { far: 90, max: 700, place: (o, r, _, n, s) => o.scale.set(1, 0.9 + s * 0.15, 1) });
kind('shrub', shrub, {
  far: 60,
  max: 1500,
  place(o, r, _, n, s) {
    o.scale.setScalar(r * 1.15);
    o.rotation.y = s * 40;
  },
});
kind('post', [[G.post, mats.prop]], { far: 80, max: 400 });
kind('table', [[G.table, mats.prop]], { far: 75, max: 160 });
kind('parasol', [[G.parasol, mats.prop]], {
  far: 130,
  max: 160,
  place: (o, r, [I], n, s) => paint(I, n, [0xd8cfb8, 0xa8322a, 0x2f5a46, 0xe0dccf, 0x24405e][Math.floor(s * 5)]),
});
kind('bulb', [[new THREE.SphereGeometry(0.035, 7, 5), mats.bulb, false]], { far: 70, max: 600, shadow: false });
kind('car', [[car, mats.car]], {
  far: 190,
  max: 220,
  place(o, r, [I], n, s) {
    o.scale.set(0.97 + s * 0.06, 0.96 + ((s * 13) % 1) * 0.1, 0.94 + ((s * 7) % 1) * 0.12);
    paint(
      I,
      n,
      [0xe8e8e6, 0x9a9da0, 0x1c1e22, 0x3d4650, 0x20365c, 0x6e1a1c, 0xb9b4a6, 0x2b2b2d, 0x587a8c][Math.floor(s * 9)],
    );
  },
});
kind('van', [[van, mats.car]], {
  far: 190,
  max: 60,
  place: (o, r, [I], n, s) => paint(I, n, [0xeceae4, 0xeceae4, 0x2b4a78, 0xd0a02c, 0x4a4d50][Math.floor(s * 5)]),
});
kind(
  'lamp',
  [
    [G.lamp, mats.prop],
    [G.head, mats.lampHead, false],
    [G.pool, mats.pool, false],
  ],
  { far: 300, max: 700 },
);
