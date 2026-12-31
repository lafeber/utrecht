import * as THREE from 'three';
import { RES, T } from '../config.js';
import { $, touch } from '../dom.js';
import { focus, origin, toRD } from '../state.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { G } from '../props/models.js';
import { miniTile } from '../ui/map.js';
import { toast } from '../ui/toast.js';
export const tiles = new Map();
const bases = ['https://api.3dbag.nl', ...(location.protocol.startsWith('http') ? [location.origin + '/3dbag'] : [])];
const workers = Array.from({ length: touch ? 4 : 6 }, () => {
  const w = new Worker(new URL('./worker/index.js', import.meta.url), { type: 'module' });
  w.busy = null;
  w.onmessage = e => got(w, e.data);
  w.onerror = e => {
    console.error(e.message);
    fail('The map worker could not start.');
  };
  return w;
});
export let radius = touch ? 1 : 2,
  okCount = 0,
  warned = 0;
const key = (a, b) => a + ',' + b;
function fail(t) {
  $('err').textContent = t;
  $('err').hidden = false;
}
function inst(g, m, arr, fn, shadow = true) {
  const n = arr.length / 3;
  if (!n) return null;
  const I = new THREE.InstancedMesh(g, m, n),
    o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set(arr[i * 3], 0, arr[i * 3 + 1]);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1);
    fn?.(o, arr[i * 3 + 2], i, I);
    o.updateMatrix();
    I.setMatrixAt(i, o.matrix);
  }
  I.castShadow = shadow;
  I.receiveShadow = shadow;
  I.computeBoundingSphere();
  return I;
}
function geo(o) {
  const g = new THREE.BufferGeometry();
  for (const k in o) g.setAttribute(k, new THREE.BufferAttribute(o[k][0], o[k][1]));
  g.computeBoundingSphere();
  return g;
}
const up = n => {
  const a = new Float32Array(n);
  for (let i = 1; i < n; i += 3) a[i] = 1;
  return a;
};
function got(w, d) {
  w.busy = null;
  const k = key(d.tx, d.ty),
    t = tiles.get(k);
  if (!t) return;
  if (d.error) {
    t.state = 'error';
    t.retry = performance.now() + 15000;
    if (!okCount)
      fail(
        `The map data could not be loaded (${d.error}). The game needs internet access to api.pdok.nl and api.3dbag.nl; it cannot run inside a preview.`,
      );
    return;
  }
  $('err').hidden = true;
  okCount++;
  if (d.estimated && !warned++)
    toast(
      'Building heights are estimated',
      '3DBAG did not answer from this address, so footprints are real but heights are guessed. The included server or a Netlify deploy fixes that.',
      9000,
    );
  const g = new THREE.Group(),
    add = (m, cast, recv) => {
      if (!m) return;
      if (cast != null) {
        m.castShadow = cast;
        m.receiveShadow = recv;
      }
      g.add(m);
    };
  if (d.gp.length)
    add(
      new THREE.Mesh(geo({ position: [d.gp, 3], normal: [up(d.gp.length), 3], kind: [d.gk, 1] }), mats.ground),
      false,
      true,
    );
  if (d.wp.length)
    add(new THREE.Mesh(geo({ position: [d.wp, 3], normal: [up(d.wp.length), 3] }), mats.water), false, true);
  if (d.qp.length) add(new THREE.Mesh(geo({ position: [d.qp, 3], normal: [d.qn, 3] }), mats.quay), false, true);
  if (d.bp.length)
    add(
      new THREE.Mesh(
        geo({ position: [d.bp, 3], normal: [d.bn, 3], color: [d.bc, 3], aU: [d.bu, 2], aP: [d.ba, 4] }),
        mats.build,
      ),
      true,
      true,
    );
  const col = new THREE.Color();
  add(
    inst(G.tree, mats.leaf, d.trees, (o, s, i, I) => {
      o.rotation.y = s * 40;
      const k = 0.75 + s * 0.75;
      o.scale.set(k, k * (0.9 + s * 0.3), k);
      I.setColorAt(i, col.setHSL(0.24 + s * 0.05, 0.1, 0.62 + ((s * 7) % 1) * 0.3));
    }),
  );
  add(
    inst(G.shrub, mats.leaf, d.shrubs, (o, s) => {
      o.scale.setScalar(s);
      o.rotation.y = s * 30;
    }),
  );
  add(inst(G.lamp, mats.prop, d.lamps));
  add(inst(G.head, mats.lampHead, d.lamps), false, false);
  add(inst(G.pool, mats.pool, d.lamps, null, false), false, false);
  add(inst(G.post, mats.prop, d.posts));
  add(
    inst(G.bike, mats.prop, d.bikes, (o, r, i, I) => {
      o.rotation.y = r;
      o.rotation.z = 0.12;
      I.setColorAt(i, col.setHSL((r * 3) % 1, 0.3, 0.75));
    }),
  );
  if (t.group) dispose(t.group); // a second try
  const tries = (t.tries ?? 0) + 1;
  Object.assign(t, {
    state: 'ok',
    // some layers did not arrive: show what there is and ask again later, a few times
    missing: d.missing,
    tries,
    retry: d.missing && tries < 4 ? performance.now() + 10000 * tries : Infinity,
    group: g,
    ras: d.ras,
    map: miniTile(d.ras),
    n: d.count,
  });
  place(t);
  scene.add(g);
}
export function place(t) {
  t.group?.position.set((t.tx + 0.5) * T - origin.x, 0, origin.y - (t.ty + 0.5) * T);
}
function dispose(group) {
  scene.remove(group);
  group.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    else if (o.isMesh) o.geometry.dispose();
  });
}
function drop(t) {
  if (t.group) dispose(t.group);
  tiles.delete(key(t.tx, t.ty));
}
export function stream() {
  const [x, y] = toRD(focus.x, focus.z),
    cx = Math.floor(x / T),
    cy = Math.floor(y / T),
    want = [];
  for (let i = -radius; i <= radius; i++)
    for (let j = -radius; j <= radius; j++) {
      const a = cx + i,
        b = cy + j,
        d = Math.hypot((a + 0.5) * T - x, (b + 0.5) * T - y);
      if (d < (radius + 0.75) * T) want.push([d, a, b]);
    }
  want.sort((a, b) => a[0] - b[0]);
  for (const [, a, b] of want) if (!tiles.has(key(a, b))) tiles.set(key(a, b), { tx: a, ty: b, state: 'queue' });
  for (const t of [...tiles.values()]) {
    if (Math.max(Math.abs(t.tx - cx), Math.abs(t.ty - cy)) > radius + 1) drop(t);
    else if (/ok|error/.test(t.state) && performance.now() > t.retry) t.state = 'queue';
  }
  for (const w of workers)
    if (!w.busy) {
      const n = want.map(v => tiles.get(key(v[1], v[2]))).find(t => t.state == 'queue');
      if (!n) break;
      n.state = 'busy';
      w.busy = n;
      w.postMessage({ tx: n.tx, ty: n.ty, bases });
    }
  const ok = [...tiles.values()].filter(t => t.state == 'ok'),
    first = want.slice(0, 9).filter(v => tiles.get(key(v[1], v[2]))?.state == 'ok').length;
  $('load').textContent =
    first < 9
      ? `Loading the city: ${first} of 9 blocks.`
      : `${ok.reduce((s, t) => s + t.n, 0).toLocaleString('en')} buildings around you.`;
}
export function cls(x, z) {
  const [X, Y] = toRD(x, z),
    tx = Math.floor(X / T),
    ty = Math.floor(Y / T),
    t = tiles.get(key(tx, ty));
  if (!t?.ras) return -1;
  return t.ras[Math.min(RES - 1, Math.floor((Y - ty * T) * 2)) * RES + Math.min(RES - 1, Math.floor((X - tx * T) * 2))];
}
const blocked = (x, z) => {
  const c = cls(x, z);
  return c == 1 || c == 9 || c == -1;
};
export function free(x, z, ok = c => c == 4 || c == 5 || c == 10 || c == 6) {
  for (let r = 0; r < 90; r += 1)
    for (let i = 0; i < 6 + r * 2; i++) {
      const a = (i / (6 + r * 2)) * 6.283,
        X = x + Math.cos(a) * r,
        Z = z + Math.sin(a) * r;
      if (ok(cls(X, Z)) && !hit(X, Z, 0.9)) return [X, Z];
    }
  return null;
}
export function hit(x, z, r = 0.4) {
  for (let i = 0; i < 8; i++) if (blocked(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r)) return true;
  return false;
}

/** How many tiles to load in each direction around the focus. */
export function setRadius(r) {
  radius = r;
}
