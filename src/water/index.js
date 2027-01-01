// The water around the player: where it is, how high it stands, and the square of live waves that follows along.
import * as THREE from 'three';
import { game } from '../state.js';
import { U } from '../render/uniforms.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { floor } from '../world/tiles.js';
import { DT, Field } from './field.js';

export const field = new Field();
const { n, cell } = field,
  BLOCK = 4, // cells of the square per cell of the map (0.5 m)
  m = n / BLOCK,
  data = new Float32Array(n * n * 4),
  texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType);
texture.needsUpdate = true;
U.waves.value = texture;

/** Water level near the player, or null where there is no water. */
export let level = null;

/** Ripples from the wind. The shader has the same sum: see AMBIENT in materials/water.js. */
export const ambient = (x, z, t) =>
  U.ice.value
    ? 0
    : 0.011 * Math.sin(1.7 * x + 0.9 * z + 1.9 * t) +
      0.008 * Math.sin(-1.1 * x + 2.3 * z + 2.4 * t + 1) +
      0.006 * Math.sin(3.1 * x - 1.9 * z + 3.1 * t + 2);
/** Height of the water at a point, at time t. Everything that floats asks this. */
export function waterHeight(x, z, t = U.time.value) {
  return (level ?? 0) + ambient(x, z, t) + field.at(x, z);
}
/** Level of the water at a spot, below any bridge; null on land. */
export function waterAt(x, z) {
  const { c, h } = floor(x, z, -1e3);
  return c == 1 ? h : null;
}

const patch = new THREE.Mesh(
  new THREE.PlaneGeometry(n * cell, n * cell, n - 1, n - 1).rotateX(-Math.PI / 2),
  mats.waterNear,
);
patch.frustumCulled = false;
patch.visible = false;
patch.receiveShadow = true;
scene.add(patch);

let key = '',
  rest = 0,
  tFind = 0;
/** Marks which cells hold water, and how far each is from the shore. */
function chart() {
  const wet = new Uint8Array(m * m),
    d = new Float32Array(m * m).fill(9);
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const h = waterAt(field.x + (i + 0.5) * cell * BLOCK, field.z + (j + 0.5) * cell * BLOCK);
      wet[j * m + i] = h != null && Math.abs(h - level) < 0.6 ? 1 : 0;
    }
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const o = j * m + i;
      if (!wet[o]) {
        d[o] = 0;
        for (let b = -4; b <= 4; b++)
          for (let a = -4; a <= 4; a++) {
            const x = i + a,
              y = j + b;
            if (x >= 0 && y >= 0 && x < m && y < m) d[y * m + x] = Math.min(d[y * m + x], Math.hypot(a, b) * 0.5);
          }
      }
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const o = j * n + i,
        q = ((j / BLOCK) | 0) * m + ((i / BLOCK) | 0);
      field.wet[o] = wet[q];
      if (!wet[q]) field.h[o] = field.v[o] = field.foam[o] = 0;
      // a little under the quay as well, so no gap shows along the edge
      let near = wet[q];
      for (const s of [-1, 1, -m, m, -m - 1, -m + 1, m - 1, m + 1]) near ||= wet[q + s];
      // between the cells of the map, so no steps show
      const u = Math.max(0, Math.min(m - 1.001, (i + 0.5) / BLOCK - 0.5)),
        w = Math.max(0, Math.min(m - 1.001, (j + 0.5) / BLOCK - 0.5)),
        r = (w | 0) * m + (u | 0),
        a = u % 1,
        b = w % 1;
      data[o * 4 + 2] = (d[r] * (1 - a) + d[r + 1] * a) * (1 - b) + (d[r + m] * (1 - a) + d[r + m + 1] * a) * b;
      data[o * 4 + 3] = near ? 1 : 0;
    }
}
function upload() {
  const { h, foam } = field;
  for (let o = 0; o < h.length; o++) {
    data[o * 4] = h[o];
    data[o * 4 + 1] = foam[o];
  }
  texture.needsUpdate = true;
}
/** Looks for the nearest water, up to 70 m away. */
function find(x, z) {
  for (let r = 0; r < 70; r += r < 20 ? 1.5 : 4)
    for (let i = 0, c = 1 + Math.ceil(r); i < c; i++) {
      const a = (i / c) * 6.2832,
        h = waterAt(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (h != null) return h;
    }
  return null;
}
/** Once per frame: follows (x, z), runs `each` and the waves in steps of 1/60 s. */
export function updateWater(dt, x, z, each) {
  if ((tFind -= dt) <= 0) {
    tFind = 0.3;
    const l = find(x, z);
    if (l != null) level = l;
    U.level.value = l == null ? -1e3 : l;
    patch.visible = l != null;
    key = ''; // tiles may have come in
  }
  if (level == null || !patch.visible) return;
  const size = n * cell,
    step = BLOCK * cell * 8,
    cx = Math.round((x - size / 2) / step) * step,
    cz = Math.round((z - size / 2) / step) * step,
    k = `${cx},${cz},${level}`;
  if (k != key) {
    if (cx != field.x || cz != field.z)
      field.shift(Math.round((cx - field.x) / cell), Math.round((cz - field.z) / cell));
    key = k;
    chart();
    upload();
    patch.position.set(cx + size / 2, level, cz + size / 2);
    U.window.value.set(cx, cz, size, 1);
  }
  rest = Math.min(rest + dt, game.mode == 'shot' ? 1e9 : 0.1);
  let ran = false;
  if (U.ice.value && !field.calm) {
    field.quiet();
    upload();
  }
  while (rest >= DT && !U.ice.value) {
    rest -= DT;
    each?.(DT);
    field.step();
    ran = true;
  }
  if (ran && !(field.calm && data.calm)) upload();
  data.calm = field.calm;
}
