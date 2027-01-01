// The whole city in a light version: blocks, tree tops and a small map per tile. Shown where no detailed tile is loaded.
import * as THREE from 'three';
import { T } from '../config.js';
import { origin } from '../state.js';
import { scene } from '../render/engine.js';
import { patch, std } from '../render/materials/patch.js';
import { fetchPacked, unpack } from './format.js';
import { city, tiles } from './tiles.js';

// Tiles are joined in blocks of four by four, so the whole city takes some forty draw calls. A small picture tells the
// graphics card which tiles are there in detail; what belongs to those shrinks to nothing.
const B = 4,
  N = 64,
  flags = new Uint8Array(N * N),
  loaded = new THREE.DataTexture(flags, N, N, THREE.RedFormat),
  HIDE = 'if(texelFetch(uLoaded,ivec2(aT),0).r>.5)transformed=vec3(0.);',
  hiding = m => {
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      base(s, r);
      s.uniforms.uLoaded = { value: loaded };
      s.vertexShader = s.vertexShader.replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uLoaded;attribute vec2 aT;',
      );
    };
    return m;
  },
  group = new THREE.Group(),
  blocks = hiding(
    patch(std({ vertexColors: true, flatShading: true }), [], 'C*=.86+.28*vn(vL.xz*.012);', { vertex: HIDE }),
  ),
  leaves = hiding(
    patch(std({ color: 0x4a6628, flatShading: true }), [], 'C*=.7+.5*vn(vL.xy*.9+vL.z);', { vertex: HIDE }),
  ),
  crown = new THREE.OctahedronGeometry(1, 0).rotateY(0.6).scale(0.44, 0.44, 0.44).translate(0, 0.62, 0);
// colours of the raster codes, linear, as the street-level materials average out
const GROUND = [
  [70, 62, 56],
  [14, 22, 17],
  [46, 70, 24],
  [30, 46, 16],
  [104, 100, 95],
  [82, 62, 54],
  [100, 38, 28],
  [80, 76, 64],
  [68, 62, 58],
  [70, 62, 56],
  [96, 88, 82],
  [70, 62, 56],
  [96, 88, 82],
];
/** Whether the far city is there; the haze can then lie further away. */
export const far = { ready: false };

export async function loadFar() {
  let data;
  try {
    data = unpack(await fetchPacked(`${city}far.bin`));
  } catch {
    return; // no finished city: the haze stays close
  }
  const names = Object.keys(data.heights).map(n => n.split('_').map(Number));
  x0 = Math.min(...names.map(n => n[0]));
  y0 = Math.min(...names.map(n => n[1]));
  const parts = new Map();
  for (const [tx, ty] of names) {
    const k = `${Math.floor((tx - x0) / B)},${Math.floor((ty - y0) / B)}`;
    if (!parts.has(k)) parts.set(k, []);
    parts.get(k).push([tx, ty]);
  }
  for (const [k, list] of parts) chunk(data, k.split(',').map(Number), list);
  scene.add(group);
  far.ready = true;
  updateFar();
}
let x0 = 0,
  y0 = 0;
const chunks = [];
function chunk(data, [bx, by], list) {
  const g = new THREE.Group(),
    cx = (x0 + bx * B + B / 2) * T, // the middle of the block, in metres RD
    cy = (y0 + by * B + B / 2) * T,
    o = new THREE.Object3D(),
    p = [],
    c = [],
    ix = [],
    w = [],
    fp = [],
    fu = [],
    fw = [],
    trees = [],
    S = 100 * B,
    px = new Uint8Array(S * S * 4);
  let n = 0;
  for (const [tx, ty] of list) {
    const a = k => data.arrays[`${tx}_${ty}:${k}`],
      X = (tx + 0.5) * T - cx,
      Z = cy - (ty + 0.5) * T,
      q = a('p'),
      at = [tx - x0, ty - y0],
      y = data.heights[`${tx}_${ty}`] - 0.6;
    for (let i = 0; i < q.length; i += 3) {
      p.push(q[i] * 0.1 + X, q[i + 1] * 0.1, q[i + 2] * 0.1 + Z);
      w.push(...at);
    }
    for (const v of a('c')) c.push(v);
    for (const v of a('i')) ix.push(v + n);
    n += q.length / 3;
    const t = a('t');
    for (let i = 0; i < t.length; i += 4)
      trees.push([t[i] / 10 + X, t[i + 3] / 10, t[i + 1] / 10 + Z, t[i + 2] / 10, ...at]);
    // the ground: a small map of each tile in one picture for the block
    const u0 = (tx - x0 - bx * B) * 100,
      v0 = (ty - y0 - by * B) * 100;
    a('m').forEach((v, i) =>
      px.set([...(GROUND[v] ?? GROUND[0]), 255], ((v0 + Math.floor(i / 100)) * S + u0 + (i % 100)) * 4),
    );
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      fp.push(X + (u - 0.5) * T, y, Z - (v - 0.5) * T);
      fu.push((u0 + u * 100) / S, (v0 + v * 100) / S);
      fw.push(...at);
    }
  }
  const geo = (pos, tile) => {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    q.setAttribute('aT', new THREE.BufferAttribute(new Uint8Array(tile), 2));
    return q;
  };
  if (n) {
    const q = geo(p, w);
    q.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(c), 3, true));
    q.setIndex(ix);
    q.computeVertexNormals();
    g.add(new THREE.Mesh(q, blocks));
  }
  if (trees.length) {
    const q = crown.clone(),
      I = new THREE.InstancedMesh(q, leaves, trees.length);
    q.setAttribute('aT', new THREE.InstancedBufferAttribute(new Uint8Array(trees.flatMap(t => t.slice(4))), 2));
    trees.forEach(([x, y, z, h], i) => {
      o.position.set(x, y, z);
      o.scale.setScalar(h);
      o.updateMatrix();
      I.setMatrixAt(i, o.matrix);
    });
    I.computeBoundingSphere();
    g.add(I);
  }
  const tex = new THREE.DataTexture(px, S, S),
    q = geo(fp, fw);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(fu), 2));
  q.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(fp.map((_, i) => (i % 3 == 1 ? 1 : 0))), 3));
  const floor = new THREE.Mesh(q, hiding(patch(std({ map: tex }), [], '', { vertex: HIDE })));
  floor.receiveShadow = true;
  g.add(floor);
  group.add(g);
  chunks.push({ g, cx, cy });
}

/** Shows the light version of every tile that is not there in detail. */
export function updateFar() {
  for (const { g, cx, cy } of chunks) g.position.set(cx - origin.x, 0, origin.y - cy);
  let change = false;
  const now = new Uint8Array(flags.length);
  for (const t of tiles.values()) {
    const x = t.tx - x0,
      y = t.ty - y0;
    if (t.group && x >= 0 && y >= 0 && x < N && y < N) now[y * N + x] = 255;
  }
  for (let i = 0; i < now.length; i++) if (now[i] != flags[i]) ((flags[i] = now[i]), (change = true));
  if (change || !loaded.version) loaded.needsUpdate = true;
}
