import * as THREE from 'three';
import { DEPTH, RES, T, WATER_Y } from '../config.js';
import { $, touch } from '../dom.js';
import { focus, origin, toRD } from '../state.js';
import { scene } from '../render/engine.js';
import { mats } from '../render/materials/index.js';
import { waters } from '../render/mirror.js';
import { G } from '../props/models.js';
import { miniTile } from '../ui/map.js';
import { toast } from '../ui/toast.js';
export const tiles = new Map();
const bases = ['https://api.3dbag.nl', ...(location.protocol.startsWith('http') ? [location.origin + '/3dbag'] : [])];
export const city = new URL(`${import.meta.env.BASE_URL}city/`, location.href).href;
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
/** Things on points; the array holds x, z, a number of its own and the height, four by four. */
function inst(g, m, arr, fn, shadow = true) {
  const n = arr.length / 4;
  if (!n) return null;
  const I = new THREE.InstancedMesh(g, m, n),
    o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    o.position.set(arr[i * 4], arr[i * 4 + 3], arr[i * 4 + 1]);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1);
    fn?.(o, arr[i * 4 + 2], i, I);
    o.updateMatrix();
    I.setMatrixAt(i, o.matrix);
  }
  I.castShadow = shadow;
  I.receiveShadow = shadow;
  I.computeBoundingSphere();
  return I;
}
const NAMES = { p: 'position', n: 'normal', k: 'kind', c: 'color', u: 'aU', a: 'aP', t: 'uv' };
function surface(d, material, sizes, cast, { up = false } = {}) {
  if (!d.p.length) return null;
  const g = new THREE.BufferGeometry();
  for (const k in sizes)
    g.setAttribute(NAMES[k], new THREE.BufferAttribute(d[k], sizes[k], !(d[k] instanceof Float32Array)));
  if (up) {
    const n = new Int8Array(d.p.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 127;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
  }
  if (d.i) g.setIndex(new THREE.BufferAttribute(d.i, 1));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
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
  add(surface(d.ground, mats.ground, { p: 3, n: 3, k: 1 }, false));
  const water = surface(d.water, mats.water, { p: 3 }, false, { up: true });
  if (water) {
    add(water);
    waters.add(water);
    const bed = new THREE.Mesh(water.geometry, mats.mud);
    bed.position.y = -DEPTH;
    add(bed);
  }
  add(surface(d.walls, mats.wall, { p: 3, n: 3, u: 2, a: 3 }, true));
  add(surface(d.build, mats.build, { p: 3, n: 3, c: 3, u: 2, a: 4 }, true));
  if (d.trim) add(surface(d.trim, mats.trim, { p: 3, n: 3, c: 3 }, true));
  if (d.signs) add(surface(d.signs, mats.sign, { p: 3, n: 3, t: 2 }, false));
  const col = new THREE.Color();
  add(
    inst(G.tree, mats.leaf, d.trees, (o, s, i, I) => {
      // s is the height of the tree in metres
      const v = Math.abs(Math.sin(i * 12.9 + s * 7.1)),
        k = Math.max(0.42, Math.min(1.9, s / 9));
      o.rotation.y = v * 40;
      o.scale.set(k * (0.85 + v * 0.3), k, k * (0.85 + v * 0.3));
      I.setColorAt(i, col.setHSL(0.24 + v * 0.05, 0.1, 0.62 + ((v * 7) % 1) * 0.3));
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
  if (d.terrace) {
    const hue = (o, r, i, I) => {
      o.rotation.y = r;
      I.setColorAt(
        i,
        col.setHex(
          [0xd8cfb8, 0xa8322a, 0x2f5a46, 0xe0dccf, 0x24405e][Math.floor(Math.abs(d.terrace[i * 4] * 3.7)) % 5],
        ),
      );
    };
    add(inst(G.table, mats.prop, d.terrace, (o, r) => (o.rotation.y = r)));
    add(inst(G.parasol, mats.prop, d.terrace, hue));
  }
  if (t.group) dispose(t.group); // a second try
  const tries = (t.tries ?? 0) + 1;
  Object.assign(t, {
    state: 'ok',
    // some layers did not arrive: show what there is and ask again later, a few times
    missing: d.missing,
    tries,
    retry: d.missing && tries < 4 ? performance.now() + 10000 * tries : Infinity,
    group: g,
    low: d.low,
    lowH: d.lowH,
    up: d.up,
    upH: d.upH,
    ladders: d.ladders,
    map: miniTile(d.low, d.up),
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
    waters.delete(o);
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
      w.postMessage({ tx: n.tx, ty: n.ty, bases, city });
    }
  const ok = [...tiles.values()].filter(t => t.state == 'ok'),
    first = want.slice(0, 9).filter(v => tiles.get(key(v[1], v[2]))?.state == 'ok').length;
  $('load').textContent =
    first < 9
      ? `Loading the city: ${first} of 9 blocks.`
      : `${ok.reduce((s, t) => s + t.n, 0).toLocaleString('en')} buildings around you.`;
}
function at(x, z) {
  const [X, Y] = toRD(x, z),
    tx = Math.floor(X / T),
    ty = Math.floor(Y / T),
    t = tiles.get(key(tx, ty));
  if (!t?.low) return null;
  return [t, Math.min(RES - 1, Math.floor((Y - ty * T) * 2)) * RES + Math.min(RES - 1, Math.floor((X - tx * T) * 2))];
}
/** What is there, seen from above; -1 where nothing has loaded. See surfaces.js for the codes. */
export function cls(x, z) {
  const a = at(x, z);
  return a ? a[0].up?.[a[1]] || a[0].low[a[1]] : -1;
}
/** The floor someone at height y stands on: code and height. On a bridge, or below it. */
export function floor(x, z, y = 1e3) {
  const a = at(x, z);
  if (!a) return { c: -1, h: 0 };
  const [t, i] = a;
  if (t.up?.[i] && t.upH[i] / 100 < y + STEP) return { c: t.up[i], h: t.upH[i] / 100 };
  return { c: t.low[i], h: t.lowH ? t.lowH[i] / 100 : t.low[i] == 1 ? WATER_Y : 0 };
}
/** The highest step someone can take. */
const STEP = 0.8;
const blocked = (x, z, y, wet, over) => {
  const { c, h } = floor(x, z, y);
  if (c == 1 && wet) return false;
  // whoever jumps gets over a railing, but only where there is water behind it
  if (c == 12 && over) return h > y + 0.3 || !over(x, z);
  return c == 1 || c == 9 || c == 12 || c == -1 || h > y + STEP;
};
export function free(x, z, ok = c => c == 4 || c == 5 || c == 10 || c == 6) {
  for (let r = 0; r < 90; r += 1)
    for (let i = 0; i < 6 + r * 2; i++) {
      const a = (i / (6 + r * 2)) * 6.283,
        X = x + Math.cos(a) * r,
        Z = z + Math.sin(a) * r;
      // not on top of a tower
      if (ok(cls(X, Z)) && floor(X, Z).h - floor(X, Z, -1e3).h < 20 && !hit(X, Z, floor(X, Z).h, 0.9)) return [X, Z];
    }
  return null;
}
/** Whether someone at (x, z) and height y touches something. wet: may go into the water; over: may get over a railing here. */
export function hit(x, z, y, r = 0.35, wet = false, over = null) {
  for (let i = 0; i < 8; i++)
    if (blocked(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r, y, wet, over)) return true;
  return false;
}
/** Which way out of what someone at (x, z) is stuck in, as a direction. */
export function out(x, z, y, r = 0.35) {
  let a = 0,
    b = 0;
  for (let i = 0; i < 8; i++) {
    const c = Math.cos(i * 0.785),
      s = Math.sin(i * 0.785);
    if (blocked(x + c * r, z + s * r, y, true)) ((a -= c), (b -= s));
  }
  const l = Math.hypot(a, b) || 1;
  return [a / l, b / l];
}
/** Ladders near a spot: [x, z] in the world. Undefined where the tile knows of none, because it was built live. */
export function ladders(x, z) {
  const a = at(x, z);
  if (!a?.[0].ladders) return undefined;
  const out = [];
  for (const t of tiles.values())
    if (t.ladders && t.group)
      for (let i = 0; i < t.ladders.length; i += 4)
        out.push([t.ladders[i] + t.group.position.x, t.ladders[i + 1] + t.group.position.z]);
  return out;
}

/** How many tiles to load in each direction around the focus. */
export function setRadius(r) {
  radius = r;
}
