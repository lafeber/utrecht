// An omafiets: step-through frame, chain case, skirt guards, a back-pedal brake, and a crate for who wants one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAMP, PAINT, parts } from '../life/moving.js';
import { CRANK } from '../life/pose.js';
import { box, cyl, tint, tube } from './geometry.js';

const M = mergeGeometries,
  CHROME = 0xa9adb0,
  RUBBER = 0x111111,
  BROWN = 0x4a2a15,
  R = 0.345,
  REAR = 0.52,
  FRONT = -0.58,
  ring = (r, t, hex, z, arc = Math.PI * 2, from = 0, s = 30, k = 6) =>
    tint(
      new THREE.TorusGeometry(r, t, k, s, arc)
        .rotateZ(from)
        .rotateY(Math.PI / 2)
        .translate(0, R, z),
      hex,
    ),
  /** A bent tube through points. */
  pipe = (pts, r, hex, n = 14, k = 7) =>
    tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, k), hex);
const wheel = (z, fine) =>
  M([
    ring(R - 0.02, 0.021, RUBBER, z, undefined, 0, fine ? 36 : 18, fine ? 8 : 5),
    ring(R - 0.045, 0.012, CHROME, z, undefined, 0, fine ? 36 : 14, 4),
    tint(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8).rotateZ(Math.PI / 2).translate(0, R, z), CHROME),
    ...Array.from({ length: fine ? 22 : 9 }, (_, i) => {
      const a = (i / (fine ? 22 : 9)) * Math.PI * 2,
        s = i % 2 ? 0.03 : -0.03,
        b = a + (i % 4 < 2 ? 0.35 : -0.35);
      return tint(
        new THREE.CylinderGeometry(0.0016, 0.0016, R - 0.05, 3)
          .translate(0, (R - 0.05) / 2, 0)
          .rotateZ(s * -0.3)
          .rotateX(a + (b - a) * 0.12)
          .translate(s * 0.5, R, z),
        0xc4c8ca,
      );
    }),
  ]);
/** Fork, handlebar, lamp, bell, front mudguard: all that turns with the hands. */
const front = fine =>
  M([
    ...[-1, 1].map(s =>
      pipe(
        [
          [s * 0.05, R, FRONT],
          [s * 0.05, 0.55, -0.545],
          [s * 0.035, 0.76, -0.45],
          [0, 0.8, -0.44],
        ],
        0.011,
        PAINT,
        fine ? 8 : 3,
        5,
      ),
    ),
    tube([0, 0.78, -0.445], [0, 1.06, -0.36], 0.014, CHROME),
    pipe(
      [
        [-0.26, 1.08, -0.1],
        [-0.27, 1.095, -0.2],
        [-0.2, 1.1, -0.32],
        [-0.06, 1.07, -0.365],
        [0.06, 1.07, -0.365],
        [0.2, 1.1, -0.32],
        [0.27, 1.095, -0.2],
        [0.26, 1.08, -0.1],
      ],
      0.0115,
      CHROME,
      fine ? 30 : 9,
      fine ? 8 : 4,
    ),
    ...[-1, 1].map(s => tube([s * 0.262, 1.083, -0.15], [s * 0.258, 1.076, -0.03], 0.0175, BROWN)),
    ring(R + 0.022, 0.018, PAINT, FRONT, 2.5, 0.35, fine ? 18 : 7, 5),
    tint(new THREE.SphereGeometry(0.043, 10, 7).scale(1, 1, 1.1).translate(0, 0.86, -0.49), 0x15171a),
    tint(new THREE.CircleGeometry(0.034, 12).rotateY(Math.PI).translate(0, 0.86, -0.539), LAMP),
    ...(fine
      ? [
          tint(new THREE.SphereGeometry(0.029, 12, 6, 0, 6.3, 0, 1.6).translate(-0.15, 1.105, -0.33), 0xd8dadc),
          cyl(0.018, 0.018, 0.02, 0x333333, -0.15, 1.095, -0.33),
          pipe(
            [
              [0.03, 1.07, -0.37],
              [0.06, 1.0, -0.46],
              [0.02, 0.86, -0.46],
            ],
            0.0035,
            0x0a0a0a,
            8,
            4,
          ),
        ]
      : []),
  ]);
const frame = fine =>
  M([
    // head tube, down tube and the low swan's-neck tube of a step-through
    tube([0, 0.62, -0.485], [0, 0.86, -0.425], 0.021, PAINT),
    pipe(
      [
        [0, 0.66, -0.47],
        [0, 0.45, -0.3],
        [0, 0.33, -0.1],
        [0, 0.3, CRANK.z],
      ],
      0.0165,
      PAINT,
      fine ? 12 : 4,
      6,
    ),
    pipe(
      [
        [0, 0.8, -0.44],
        [0, 0.6, -0.3],
        [0, 0.47, -0.1],
        [0, 0.48, 0.115],
      ],
      0.0145,
      PAINT,
      fine ? 12 : 4,
      6,
    ),
    tube([0, 0.3, CRANK.z], [0, 0.82, 0.185], 0.0165, PAINT),
    tube([0, 0.82, 0.185], [0, 0.97, 0.22], 0.012, CHROME),
    ...[-1, 1].flatMap(s => [
      tube([s * 0.045, 0.3, CRANK.z + 0.03], [s * 0.05, R, REAR], 0.0105, PAINT),
      tube([s * 0.02, 0.76, 0.18], [s * 0.05, R, REAR], 0.009, PAINT),
    ]),
    // mudguard, skirt guard, rack with its stays
    ring(R + 0.024, 0.021, PAINT, REAR, 2.9, 0.1, fine ? 20 : 8, 5),
    ...[-1, 1].map(s =>
      tint(
        new THREE.RingGeometry(0.13, R - 0.015, 18, 1, -0.1, 2.1).rotateY(-Math.PI / 2).translate(s * 0.047, R, REAR),
        0x0c0c0c,
      ),
    ),
    ...[-1, 1].map(s =>
      tint(
        new THREE.RingGeometry(0.13, R - 0.015, 18, 1, Math.PI - 2, 2.1)
          .rotateY(Math.PI / 2)
          .translate(s * 0.047, R, REAR),
        0x0c0c0c,
      ),
    ),
    ...[-0.065, 0, 0.065].map(x => tube([x, 0.77, 0.32], [x, 0.77, 0.78], 0.0065, 0x1a1a1a)),
    ...[-1, 1].map(s => tube([s * 0.065, 0.77, 0.66], [s * 0.05, R, REAR], 0.005, 0x1a1a1a)),
    box(0.15, 0.012, 0.02, 0x1a1a1a, 0, 0.77, 0.33),
    box(0.15, 0.012, 0.02, 0x1a1a1a, 0, 0.77, 0.77),
    // chain case
    tint(
      new THREE.CapsuleGeometry(0.062, 0.4, 3, 8)
        .scale(1, 1, 0.34)
        .rotateY(Math.PI / 2)
        .rotateX(Math.PI / 2 - 0.07)
        .translate(0.062, 0.322, 0.27),
      PAINT,
    ),
    // saddle: wide at the back, on two springs
    tint(new THREE.SphereGeometry(1, 14, 9).scale(0.1, 0.035, 0.13).translate(0, 1.0, 0.27), BROWN),
    tint(new THREE.SphereGeometry(1, 10, 7).scale(0.035, 0.028, 0.13).translate(0, 1.0, 0.15), BROWN),
    ...[-1, 1].map(s => cyl(0.016, 0.016, 0.06, CHROME, s * 0.05, 0.965, 0.31)),
    box(0.05, 0.05, 0.03, 0xb01515, 0, 0.6, 0.83),
    // ring lock, and the stand
    ring(R - 0.06, 0.016, 0x2b2b2b, REAR, 1, 2.4, 8, 5),
    tube([-0.06, 0.28, 0.42], [-0.2, 0.02, 0.5], 0.009, CHROME),
  ]);
const crank = () =>
  M([
    tube([0.085, CRANK.y, CRANK.z], [0.085, CRANK.y - CRANK.r, CRANK.z], 0.0095, CHROME),
    tube([-0.085, CRANK.y, CRANK.z], [-0.085, CRANK.y + CRANK.r, CRANK.z], 0.0095, CHROME),
    tube([-0.085, CRANK.y, CRANK.z], [0.085, CRANK.y, CRANK.z], 0.012, CHROME),
    box(0.085, 0.024, 0.07, 0x191919, 0.135, CRANK.y - CRANK.r, CRANK.z),
    box(0.085, 0.024, 0.07, 0x191919, -0.135, CRANK.y + CRANK.r, CRANK.z),
  ]);
const crate = () =>
  M([
    box(0.4, 0.02, 0.3, 0x2c55a0, 0, 0.9, -0.66),
    ...[0, 1, 2].flatMap(i =>
      [-1, 1].flatMap(s => [
        box(0.4, 0.05, 0.012, 0x2c55a0, 0, 0.945 + i * 0.075, -0.66 + s * 0.15),
        box(0.012, 0.05, 0.3, 0x2c55a0, s * 0.2, 0.945 + i * 0.075, -0.66),
      ]),
    ),
    ...[-1, 1].flatMap(s => [-1, 1].map(q => box(0.02, 0.23, 0.02, 0x234888, s * 0.194, 1.01, -0.66 + q * 0.144))),
    tube([-0.1, 0.9, -0.62], [-0.05, 0.4, -0.58], 0.006, 0x1a1a1a),
    tube([0.1, 0.9, -0.62], [0.05, 0.4, -0.58], 0.006, 0x1a1a1a),
  ]);
/** One bicycle whose wheels, pedals and handlebar move (see moving.js). Kind + 10: only with `extra`. */
export const bicycle = fine =>
  M([
    parts(frame(fine)),
    parts(wheel(REAR, fine), 1, R, REAR, 1),
    parts(wheel(FRONT, fine), 5, R, FRONT, 1),
    parts(front(fine), 4),
    parts(crank(), 1, CRANK.y, CRANK.z, 0.45),
    parts(crate(), 14),
  ]);
/** A bicycle that stands still, in one colour. */
export function parked() {
  const g = M([frame(false), wheel(REAR, false), wheel(FRONT, false), front(false), crank()]),
    c = g.attributes.color;
  for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.9 && c.getY(i) < 0.1) c.setXYZ(i, 0.028, 0.03, 0.032);
  return g;
}
/** A cargo bike: a long wheelbase with a wooden box up front. Two children fit. */
export const cargoBike = () => {
  const small = g =>
    g
      .translate(0, -R, -FRONT)
      .scale(1, 0.72, 0.72)
      .translate(0, R * 0.72, -1.72);
  return M([
    parts(frame(false)),
    parts(wheel(REAR, false), 1, R, REAR, 1),
    parts(small(wheel(FRONT, false)), 1, R * 0.72, -1.72, 1.4),
    parts(
      M([
        pipe(
          [
            [-0.26, 1.08, -0.1],
            [-0.25, 1.1, -0.24],
            [0, 1.08, -0.34],
            [0.25, 1.1, -0.24],
            [0.26, 1.08, -0.1],
          ],
          0.012,
          CHROME,
          12,
          5,
        ),
        tube([0, 0.7, -0.46], [0, 1.08, -0.34], 0.015, CHROME),
      ]),
    ),
    parts(crank(), 1, CRANK.y, CRANK.z, 0.45),
    parts(
      M([
        box(0.6, 0.03, 0.85, 0x9a6b3a, 0, 0.3, -0.98),
        ...[-1, 1].map(s =>
          tint(new THREE.BoxGeometry(0.025, 0.42, 0.9).rotateZ(s * -0.12).translate(s * 0.33, 0.5, -0.98), 0xa97840),
        ),
        tint(new THREE.BoxGeometry(0.66, 0.46, 0.025).rotateX(0.16).translate(0, 0.52, -1.45), 0xa97840),
        tint(new THREE.BoxGeometry(0.66, 0.5, 0.025).rotateX(-0.08).translate(0, 0.54, -0.54), 0xa97840),
        box(0.56, 0.03, 0.22, 0x80552b, 0, 0.52, -0.7),
        tube([0, 0.3, -0.5], [0, 0.3, -1.45], 0.02, PAINT),
        ...[-1, 1].map(s => tube([s * 0.05, 0.3, -1.4], [s * 0.05, R * 0.72, -1.72], 0.014, PAINT)),
      ]),
    ),
  ]);
};
