import * as THREE from 'three';
import { DEPTH, RES, T, WATER_Y } from '../config.js';
import { $, touch } from '../dom.js';
import { tr } from '../ui/lang.js';
import { focus, game, origin, toRD } from '../state.js';
import { scene } from '../render/engine.js';
import { sun } from '../render/sun.js';
import { buildingDepth } from '../render/materials/building.js';
import { mats, signBoards } from '../render/materials/index.js';
import { waters } from '../render/mirror.js';
import { reap, rescatter, sow } from '../props/scatter.js';
import { THINGS } from '../props/street.js';
import { fell, plant, restale } from '../props/trees.js';
import { miniTile } from '../ui/map.js';
import { toast } from '../ui/toast.js';
export const tiles = new Map();
/** Counts how often tiles came, went or shifted. */
export const moved = { n: 0 };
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
const NAMES = { p: 'position', n: 'normal', k: 'kind', c: 'color', u: 'aU', a: 'aP', q: 'aPq', r: 'aPr', t: 'uv' };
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
  add(surface(d.build, mats.build, { p: 3, n: 3, c: 3, u: 2, a: 4, q: 4, r: 4 }, true));
  const walls = g.children.at(-1);
  if (walls?.material == mats.build) walls.customDepthMaterial = buildingDepth;
  const solid = [...g.children].filter(m => m.castShadow),
    trim = d.trim && surface(d.trim, mats.trim, { p: 3, n: 3, c: 3 }, true),
    signs = d.names?.length && d.signs && surface(d.signs, mats.trim, { p: 3, n: 3, t: 2 }, false);
  add(trim);
  if (signs) {
    signs.visible = false;
    signs.userData.names = d.names;
    add(signs);
  }
  t.parts = { solid, trim, signs };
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
    fronts: d.fronts,
    opened: null,
    map: miniTile(d.low, d.up),
    n: d.count,
  });
  place(t);
  scene.add(g);
  plant(t, d.trees, d.treeKinds);
  for (const [name, list] of [
    ['shrub', d.shrubs],
    ['post', d.posts],
    ['bike', d.bikes],
    ['table', d.terrace],
    ['parasol', d.terrace],
    ['hedge', d.hedges],
    ['car', some(d.cars, i => i % 6 != 3)],
    ['van', some(d.cars, i => i % 6 == 3)],
    ['bulb', d.bulbs],
    ['light', d.lamps],
    ['lamp', d.lamps],
  ])
    sow(t, name, list);
  for (let k = 0; k < THINGS.length; k++) {
    const list = [];
    for (let i = 0; i < (d.thingKinds?.length ?? 0); i++)
      if (d.thingKinds[i] == k) list.push(...d.things.subarray(i * 4, i * 4 + 4));
    sow(t, `thing${k}`, list);
  }
}
/** How far small parts of buildings are drawn; the settings for quality change it. */
export const fine = { far: 140, shadow: 18 };
/** Gutters, gables and signs only near by, and shadows only from what is close enough to throw one here. */
export function lodTiles(x, z) {
  for (const t of tiles.values()) {
    if (!t.group || !t.parts) continue;
    const d = Math.hypot(
        Math.max(0, Math.abs(t.group.position.x - x) - T / 2),
        Math.max(0, Math.abs(t.group.position.z - z) - T / 2),
      ),
      { solid, trim, signs } = t.parts;
    for (const m of solid) m.castShadow = d < 230;
    if (trim) {
      trim.visible = d < fine.far;
      trim.castShadow = d < fine.shadow;
    }
    if (signs) {
      signs.visible = d < 130;
      // the sheet with names is painted the first time somebody is near enough to read them
      if (signs.visible && !signs.userData.sheet)
        signs.material = signs.userData.sheet = signBoards(signs.userData.names);
    }
  }
}
/** Those of a list of things, four numbers each, for which keep(index) is true. */
function some(list, keep) {
  const out = [];
  for (let i = 0; i < (list?.length ?? 0) / 4; i++) if (keep(i)) out.push(...list.subarray(i * 4, i * 4 + 4));
  return out;
}
export function place(t) {
  t.group?.position.set((t.tx + 0.5) * T - origin.x, 0, origin.y - (t.ty + 0.5) * T);
  restale();
  rescatter();
  moved.n++;
}
function dispose(group) {
  scene.remove(group);
  group.traverse(o => {
    waters.delete(o);
    if (o.isInstancedMesh) o.dispose();
    else if (o.isMesh) o.geometry.dispose();
    const { sheet } = o.userData;
    if (!sheet) return;
    sun.shaders.delete(sheet);
    sheet.map.dispose();
    sheet.dispose();
  });
}
function drop(t) {
  if (t.group) dispose(t.group);
  fell(t);
  reap(t);
  moved.n++;
  tiles.delete(key(t.tx, t.ty));
}
/** Whether everything that should be there now is there. */
export let settled = false;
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
  settled = want.every(v => /ok|error/.test(tiles.get(key(v[1], v[2])).state));
  const first = want.slice(0, 9).filter(v => tiles.get(key(v[1], v[2]))?.state == 'ok').length;
  if (game.mode == 'title') $('load').textContent = first < 9 ? `${tr('Loading the city…')} ${first}/9` : '';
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
