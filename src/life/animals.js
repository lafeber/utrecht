// Pigeons, a heron, and dogs on a lead.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint, tube } from '../props/geometry.js';
import { PAINT, parts } from './moving.js';
const M = mergeGeometries,
  egg = (x, y, z, a, b, c, hex, tilt = 0) =>
    tint(new THREE.SphereGeometry(1, 10, 7).scale(a, b, c).rotateX(tilt).translate(x, y, z), hex);
/** A wing of a few feathers; s: side. */
const wing = (s, l, w, y, z, hex, tip) =>
  M([
    tint(new THREE.SphereGeometry(1, 8, 5).scale(l * 0.55, 0.008, w).translate(s * l * 0.5, y, z), hex),
    tint(
      new THREE.ConeGeometry(w * 0.8, l * 0.62, 5)
        .scale(1, 1, 0.1)
        .rotateX(Math.PI / 2)
        .rotateY(s * -1.25)
        .translate(s * l * 0.95, y, z + w * 0.35),
      tip,
    ),
  ]);
export const pigeon = () =>
  M([
    parts(
      M([
        egg(0, 0.115, 0, 0.052, 0.05, 0.105, PAINT, 0.35),
        egg(0, 0.17, -0.085, 0.03, 0.05, 0.034, 0x3f5a50, -0.3),
        egg(0, 0.215, -0.105, 0.024, 0.025, 0.029, 0x565f6b),
        tint(new THREE.ConeGeometry(0.007, 0.028, 5).rotateX(-Math.PI / 2).translate(0, 0.21, -0.145), 0x3a3a3a),
        tint(new THREE.BoxGeometry(0.055, 0.008, 0.1).rotateX(0.18).translate(0, 0.085, 0.14), 0x3c424c),
      ]),
    ),
    parts(
      M([
        tube([0.018, 0.075, 0], [0.018, 0, -0.01], 0.0045, 0xb0523f),
        tube([-0.018, 0.075, 0], [-0.018, 0, -0.01], 0.0045, 0xb0523f),
      ]),
    ),
    parts(
      M([wing(1, 0.21, 0.06, 0.135, 0, 0x8d96a3, 0x3a4049), wing(-1, 0.21, 0.06, 0.135, 0, 0x8d96a3, 0x3a4049)]),
      3,
      0.135,
      0,
      1,
    ),
  ]);
export const heron = () =>
  M([
    parts(
      M([
        egg(0, 0.58, 0.02, 0.085, 0.09, 0.2, 0x8c97a3, 0.35),
        tube([0, 0.64, -0.14], [0, 0.8, -0.2], 0.03, 0xd8dbdc),
        tube([0, 0.8, -0.2], [0, 0.92, -0.13], 0.024, 0xd8dbdc),
        egg(0, 0.95, -0.17, 0.03, 0.03, 0.06, 0xe4e6e6),
        egg(0, 0.965, -0.13, 0.025, 0.014, 0.06, 0x1c2024, 0.3),
        tint(new THREE.ConeGeometry(0.014, 0.15, 6).rotateX(-Math.PI / 2).translate(0, 0.945, -0.29), 0xc99a3a),
        tube([0.03, 0.5, 0.02], [0.03, 0, 0], 0.008, 0x8a7a55),
        tube([-0.03, 0.5, 0.02], [-0.03, 0, 0], 0.008, 0x8a7a55),
      ]),
    ),
    parts(
      M([wing(1, 0.72, 0.17, 0.62, 0.03, 0x8c97a3, 0x2c3138), wing(-1, 0.72, 0.17, 0.62, 0.03, 0x8c97a3, 0x2c3138)]),
      3,
      0.62,
      0,
      1,
    ),
  ]);
const leg = (x, z, phase) =>
  parts(
    M([
      tube([x, 0.27, z], [x * 0.95, 0.13, z + 0.01], 0.022, PAINT),
      tube([x * 0.95, 0.13, z + 0.01], [x * 0.95, 0.012, z - 0.01], 0.015, PAINT),
      egg(x * 0.95, 0.014, z - 0.02, 0.018, 0.014, 0.028, PAINT),
    ]),
    2,
    0.27,
    z,
    phase,
  );
export const dog = () =>
  M([
    parts(
      M([
        egg(0, 0.32, 0.02, 0.075, 0.085, 0.2, PAINT),
        egg(0, 0.335, -0.11, 0.08, 0.095, 0.1, PAINT),
        egg(0, 0.43, -0.2, 0.045, 0.085, 0.05, PAINT, 0.7),
        egg(0, 0.5, -0.27, 0.05, 0.05, 0.062, PAINT),
        egg(0, 0.48, -0.345, 0.025, 0.025, 0.055, PAINT),
        egg(0, 0.488, -0.395, 0.011, 0.01, 0.01, 0x0a0a0a),
        egg(0.046, 0.5, -0.25, 0.012, 0.045, 0.028, 0x2a1d14, 0.2),
        egg(-0.046, 0.5, -0.25, 0.012, 0.045, 0.028, 0x2a1d14, 0.2),
        egg(0.024, 0.515, -0.318, 0.006, 0.006, 0.005, 0x050505),
        egg(-0.024, 0.515, -0.318, 0.006, 0.006, 0.005, 0x050505),
        tint(new THREE.TorusGeometry(0.052, 0.008, 5, 12).rotateX(1).translate(0, 0.43, -0.2), 0xa02020),
      ]),
    ),
    parts(tube([0, 0.38, 0.2], [0, 0.52, 0.34], 0.013, PAINT), 2, 0.38, 0.2, 1),
    leg(0.05, -0.13, 0),
    leg(-0.05, -0.13, Math.PI),
    leg(0.05, 0.15, Math.PI),
    leg(-0.05, 0.15, 0),
  ]);
