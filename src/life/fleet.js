// Draws buses, trams and trains: the parts of src/props/transit.js, many at once, with their doors, glass and signs.
import * as THREE from 'three';
import { scene } from '../render/engine.js';
import { lampSigns, mats } from '../render/materials/index.js';
import { bellows, FLEET, model } from '../props/transit.js';

const MAX = 20,
  sets = {},
  o = new THREE.Object3D(),
  M = new THREE.Matrix4(),
  A = new THREE.Vector3(),
  B = new THREE.Vector3();
function instanced(g, m, n, shadow) {
  const I = new THREE.InstancedMesh(g, m, n);
  I.castShadow = shadow;
  I.receiveShadow = true;
  I.frustumCulled = false;
  I.count = 0;
  scene.add(I);
  return I;
}
/** The meshes of a part; made when the first one comes along. */
function set(name) {
  if (sets[name]) return sets[name];
  const { body, glass } = model(name),
    open = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  for (const g of [body, glass]) g.setAttribute('aOpen', open);
  const I = instanced(body, mats.coach, MAX, true),
    G = instanced(glass, mats.pane, MAX, false);
  G.renderOrder = 2;
  return (sets[name] = { I, G, open });
}
const folds = {};
/** The bellows between two parts of a kind of vehicle. */
function fold(kind) {
  const m = model(FLEET[kind].parts[1][0]);
  return (folds[kind] ??= instanced(
    bellows(m.wide, Math.min(m.high, kind == 'double' ? 4.5 : 9), m.floor, kind == 'double' ? 2 : 0.5),
    mats.prop,
    MAX,
    false,
  ));
}

// --- signs: every line has a cell with its number and where it goes
let signs = null,
  rows = 1;
export function paintSigns(lines) {
  const W = 256,
    H = 36,
    c = document.createElement('canvas');
  rows = Math.ceil(lines.length / 4);
  c.width = W * 4;
  c.height = H * rows;
  const g = c.getContext('2d');
  g.fillStyle = '#060504';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffb02e';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const x = (i % 4) * W,
      y = Math.floor(i / 4) * H + H / 2 + 1;
    g.font = '800 27px Overpass, sans-serif';
    g.textAlign = 'left';
    g.fillText(l.name, x + 7, y);
    const w = g.measureText(l.name).width + 18;
    g.font = '600 23px Overpass, sans-serif';
    g.fillText(l.to, x + w, y, W - w - 6);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const q = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI); // looks towards -z, as the vehicles do
  q.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(90), 1).setUsage(THREE.DynamicDrawUsage));
  signs = instanced(q, lampSigns(t, rows), 90, false);
}
export function clearFleet() {
  for (const s of Object.values(sets)) s.I.count = s.G.count = 0;
  for (const f of Object.values(folds)) f.count = 0;
  if (signs) signs.count = 0;
}
/**
 * Draws one part. at: its matrix; right, left: how far the doors are open; end: 1 the front of the vehicle, -1 the back;
 * cell: the number of its line.
 */
export function drawPart(name, at, right, left, end, cell) {
  const s = set(name),
    i = s.I.count;
  if (i >= MAX) return;
  s.I.count = s.G.count = i + 1;
  s.I.setMatrixAt(i, at);
  s.G.setMatrixAt(i, at);
  s.open.setXYZW(i, right, left, end, 1);
  for (const [, x, y, z, turn, w, h, tilt = 0] of model(name).signs) {
    if (signs.count >= 90) return;
    o.position.set(x, y, z);
    o.rotation.set(tilt, turn, 0, 'YXZ');
    o.scale.set(w, h, 1);
    o.updateMatrix();
    signs.geometry.attributes.aCell.setX(signs.count, cell);
    signs.setMatrixAt(signs.count++, M.multiplyMatrices(at, o.matrix));
  }
}
/** Bellows from the back of one part to the front of the next; both as matrix and half length with a sign. */
export function drawFold(kind, a, za, b, zb) {
  const I = fold(kind);
  if (I.count >= MAX) return;
  A.set(0, 0, za).applyMatrix4(a);
  B.set(0, 0, zb).applyMatrix4(b);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.scale.set(1, 1, A.distanceTo(B) + 0.12);
  o.rotation.set(0, Math.atan2(B.x - A.x, B.z - A.z), 0);
  o.updateMatrix();
  I.setMatrixAt(I.count++, o.matrix);
}
export function finishFleet() {
  const all = [...Object.values(folds), signs];
  for (const s of Object.values(sets)) {
    all.push(s.I, s.G);
    s.open.needsUpdate = true;
  }
  for (const I of all) {
    if (!I) continue;
    I.visible = I.count > 0;
    I.instanceMatrix.needsUpdate = true;
  }
  if (signs) signs.geometry.attributes.aCell.needsUpdate = true;
}
