// The shapes of what one can sail in: a canoe, a pedal boat, a sloop and a tour boat. The bow points along +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cyl, tint, tube } from '../props/geometry.js';

/** A hull over ribs: [along, half the width, height of the side, depth of the keel]. */
function shell(ribs, out, inn, rail, across = null, close = true) {
  across ??= [
    [0, -1],
    [0.55, -0.82],
    [0.92, -0.2],
    [1, 1],
  ];
  const pos = [],
    at = ([z, w, h, d], [a, b]) => [a * w, b < 0 ? b * d : h * b, z];
  for (const side of [1, -1])
    for (let i = 0; i < ribs.length - 1; i++)
      for (let j = 0; j < across.length - 1; j++) {
        const v = [
          at(ribs[i], across[j]),
          at(ribs[i + 1], across[j]),
          at(ribs[i + 1], across[j + 1]),
          at(ribs[i], across[j + 1]),
        ].map(([x, y, z]) => [x * side, y, z]);
        for (const k of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...v[k]);
      }
  if (close) {
    const [z, w, h, d] = ribs[0];
    pos.push(-w, h, z, w, h, z, 0, -d, z);
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.computeVertexNormals();
  // the inside: the same shape, a little smaller and turned around
  const inner = hull.clone().scale(0.94, 1, 0.975),
    p = inner.attributes.position.array;
  for (let i = 0; i < p.length; i += 9)
    for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
  inner.computeVertexNormals();
  const parts = [tint(hull, out), tint(inner, inn)];
  for (const s of [-1, 1])
    for (let i = 0; i < ribs.length - 1; i++) {
      const [z0, a, h] = ribs[i],
        [z1, b, k] = ribs[i + 1];
      parts.push(tube([s * a, h, z0], [s * b, k, z1], rail[1], rail[0]));
    }
  return parts;
}
/** An open sloop of 5.4 m, with benches and a helm. */
export const sloop = () =>
  mergeGeometries([
    ...shell(
      [
        [-2.7, 0.66, 0.5, 0.12],
        [-2.2, 0.86, 0.5, 0.3],
        [-0.8, 1.02, 0.48, 0.36],
        [0.8, 0.98, 0.52, 0.36],
        [1.9, 0.68, 0.62, 0.3],
        [2.5, 0.3, 0.74, 0.12],
        [2.72, 0.03, 0.8, -0.1],
      ],
      0xf2f0ea,
      0xb9b2a2,
      [0x6b3f1d, 0.035],
    ),
    box(1.76, 0.04, 4.3, 0x8a5a30, 0, 0.13, -0.35),
    box(1.5, 0.07, 0.42, 0x7d4d26, 0, 0.42, -2.25),
    box(1.7, 0.05, 0.3, 0x7d4d26, 0, 0.42, 0.6),
    box(0.42, 0.55, 0.4, 0xe8e4da, 0.3, 0.42, -0.9),
    tint(new THREE.TorusGeometry(0.17, 0.018, 6, 18).rotateX(-0.5).translate(0.3, 0.8, -1.12), 0x20242a),
    cyl(0.09, 0.09, 0.34, 0xd8d8d4, 1.06, 0.2, -1.2),
    cyl(0.09, 0.09, 0.34, 0xd8d8d4, -1.06, 0.2, 0.9),
  ]);
const canoeRibs = [
  [-2.38, 0.02, 0.42, -0.1],
  [-2.2, 0.12, 0.34, 0.06],
  [-1.5, 0.3, 0.27, 0.12],
  [0, 0.41, 0.24, 0.13],
  [1.5, 0.3, 0.27, 0.12],
  [2.2, 0.12, 0.34, 0.06],
  [2.38, 0.02, 0.42, -0.1],
];
export const canoe = () =>
  mergeGeometries([
    ...shell(canoeRibs, 0xffffff, 0xc9a878, [0x6b4322, 0.016], null, false),
    box(0.62, 0.03, 0.2, 0x9a6b3a, 0, 0.16, -0.5),
    box(0.5, 0.03, 0.18, 0x9a6b3a, 0, 0.18, 1.0),
    ...[-1.2, -0.3, 0.4, 1.3].map(z => box(0.5 - Math.abs(z) * 0.12, 0.015, 0.05, 0xa87a48, 0, -0.07, z)),
  ]);
/** Two floats with seats, pedals and a paddle wheel. */
export const pedalo = () =>
  mergeGeometries([
    ...[-1, 1].flatMap(s =>
      shell(
        [
          [-1.4, 0.16, 0.22, 0.1],
          [-1.1, 0.24, 0.24, 0.2],
          [0.6, 0.24, 0.24, 0.2],
          [1.2, 0.16, 0.28, 0.12],
          [1.45, 0.03, 0.32, -0.1],
        ],
        0xffffff,
        0xffffff,
        [0xe8e4da, 0.02],
      ).map(g => g.translate(s * 0.55, 0, 0)),
    ),
    box(1.5, 0.05, 1.9, 0xe9e6dc, 0, 0.25, -0.1),
    ...[-0.36, 0.36].flatMap(x => [
      box(0.5, 0.06, 0.45, 0x2f6d8a, x, 0.47, -0.25),
      box(0.5, 0.5, 0.05, 0x2f6d8a, x, 0.72, -0.5),
      box(0.46, 0.2, 0.4, 0xe9e6dc, x, 0.35, -0.27),
    ]),
    tube([-0.62, 0.42, 0.52], [0.62, 0.42, 0.52], 0.014, 0x9a9da0),
    ...[-0.46, -0.26, 0.26, 0.46].map((x, i) => box(0.1, 0.03, 0.1, 0x1a1a1a, x, 0.42 + (i % 2 ? 0.1 : -0.1), 0.52)),
    tube([0, 0.27, 0.1], [0, 0.62, 0.02], 0.014, 0x9a9da0),
    cyl(0.03, 0.03, 0.05, 0x1a1a1a, 0, 0.64, 0.01),
    ...Array.from({ length: 6 }, (_, i) =>
      tint(
        new THREE.BoxGeometry(0.5, 0.03, 0.26)
          .translate(0, 0, 0.16)
          .rotateX((i * Math.PI) / 3)
          .translate(0, 0.08, -1.05),
        0x9a9da0,
      ),
    ),
    box(0.6, 0.3, 0.7, 0xffffff, 0, 0.42, -1.05),
  ]);
/** A low boat with a glass roof, as they go round the canals. */
export const tour = () =>
  mergeGeometries([
    ...shell(
      [
        [-5.6, 0.95, 0.5, 0.2],
        [-5, 1.2, 0.5, 0.4],
        [-1, 1.3, 0.5, 0.45],
        [3, 1.3, 0.52, 0.45],
        [4.6, 0.95, 0.6, 0.35],
        [5.5, 0.4, 0.7, 0.1],
        [5.75, 0.05, 0.75, -0.1],
      ],
      0x1f3a2c,
      0xcfc8b4,
      [0xc9a23c, 0.045],
    ),
    box(2.35, 0.04, 9.6, 0x6b4a2c, 0, 0.1, -0.4),
    // hoops with glass between them
    ...Array.from({ length: 8 }, (_, i) => i * 1.05 - 3.6).flatMap(z => [
      tube([-1.18, 0.5, z], [-0.95, 1.12, z], 0.025, 0xe9e6dc),
      tube([1.18, 0.5, z], [0.95, 1.12, z], 0.025, 0xe9e6dc),
      tube([-0.95, 1.12, z], [0.95, 1.12, z], 0.025, 0xe9e6dc),
    ]),
    box(0.05, 0.05, 7.4, 0xe9e6dc, -0.95, 1.12, 0.07),
    box(0.05, 0.05, 7.4, 0xe9e6dc, 0.95, 1.12, 0.07),
    box(1.3, 0.03, 7.3, 0x31434a, 0, 1.15, 0.07),
    ...[-0.72, 0.72].flatMap(x =>
      Array.from({ length: 6 }, (_, i) => box(0.8, 0.07, 0.36, 0x7a2a22, x, 0.46, i * 1.15 - 3.1)),
    ),
    box(0.9, 0.5, 0.3, 0xe9e6dc, 0, 0.5, -4.3),
    tint(new THREE.TorusGeometry(0.2, 0.02, 6, 18).rotateX(-0.5).translate(0, 0.88, -4.5), 0x20242a),
    box(1.6, 0.07, 0.4, 0x7d4d26, 0, 0.45, -5.1),
  ]);
/** A paddle with one blade, held at the top; it hangs down along -y. */
export const paddle = () =>
  mergeGeometries([
    tube([0, 0.05, 0], [0, -0.95, 0], 0.014, 0x9a6b3a),
    box(0.13, 0.03, 0.03, 0x8a5a2e, 0, 0.06, 0),
    tint(new THREE.SphereGeometry(1, 10, 8).scale(0.085, 0.25, 0.012).translate(0, -1.13, 0), 0xb98a4e),
  ]);
