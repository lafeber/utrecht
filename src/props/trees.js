// Trees: eight kinds, each grown from a few rules, with photographed twigs at the ends of the branches.
import * as THREE from 'three';
import { touch } from '../dom.js';
import { camera, scene } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import { patch, std } from '../render/materials/patch.js';
import { scanUrl } from '../render/scans.js';
import { mats } from '../render/materials/index.js';
import { tint } from './geometry.js';

/**
 * In the order of the sheet of twigs. bole: part of the height without branches; wide: width of the crown against its
 * height; form: where the crown is widest (0 low, 1 high); twig: size of a twig in metres for a tree of 12 m; bark: scan.
 */
export const KINDS = [
  { name: 'lime', bole: 0.24, wide: 0.62, form: 0.38, twig: 1.5, bark: 16, hue: 0x9fb26a },
  { name: 'plane', bole: 0.28, wide: 0.86, form: 0.52, twig: 1.9, bark: 17, hue: 0x9dae62 },
  { name: 'elm', bole: 0.26, wide: 0.66, form: 0.62, twig: 1.4, bark: 16, hue: 0x86a050 },
  { name: 'oak', bole: 0.22, wide: 0.9, form: 0.48, twig: 1.5, bark: 16, hue: 0x8f9f4e },
  { name: 'chestnut', bole: 0.2, wide: 0.82, form: 0.42, twig: 1.9, bark: 16, hue: 0x8ea65a },
  { name: 'willow', bole: 0.2, wide: 1, form: 0.6, twig: 2, bark: 16, hue: 0xa9b765, weep: 1 },
  { name: 'ash', bole: 0.3, wide: 0.66, form: 0.55, twig: 1.6, bark: 16, hue: 0x94a85c },
  { name: 'cherry', bole: 0.26, wide: 0.72, form: 0.5, twig: 1.25, bark: 16, hue: 0x98aa5e },
];
const random = seed => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** Grows one tree of 1 m high. Returns its wood and its leaves as geometries; `part` keeps fewer but larger twigs. */
function grow(k, variant, part) {
  const K = KINDS[k],
    r = random(k * 97 + variant * 31 + 5),
    wood = { p: [], n: [], u: [], i: [] },
    leaf = { p: [], n: [], t: [], a: [] },
    V = (...a) => new THREE.Vector3(...a),
    mid = K.bole + (1 - K.bole) * (0.35 + 0.3 * K.form),
    half = (1 - K.bole) * K.wide * 0.5;
  /** Radius of the crown at height y. */
  const crown = y => {
    const t = (y - K.bole) / (1 - K.bole),
      c = 0.3 + 0.35 * K.form,
      q = t < c ? (c - t) / c : (t - c) / (1 - c);
    return half * Math.sqrt(Math.max(0, 1 - q * q * (t < c ? 0.75 : 1)));
  };
  /** A bending tube through points, with a radius at each. */
  const tube = (pts, rad, sides) => {
    const start = wood.p.length / 3;
    let along = 0;
    pts.forEach((p, i) => {
      const d = (pts[i + 1] ?? p)
          .clone()
          .sub(pts[i - 1] ?? p)
          .normalize(),
        a = V(d.y > 0.95 ? 1 : 0, d.y > 0.95 ? 0 : 1, 0)
          .cross(d)
          .normalize(),
        b = d.clone().cross(a);
      if (i) along += p.distanceTo(pts[i - 1]);
      for (let s = 0; s <= sides; s++) {
        const q = (s / sides) * 6.2832,
          n = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)),
          w = rad[i] * (1 + (i == 0 && rad[0] > 0.012 ? 0.12 * Math.cos(q * 3 + variant) : 0));
        wood.p.push(p.x + n.x * w, p.y + n.y * w, p.z + n.z * w);
        wood.n.push(n.x, n.y, n.z);
        wood.u.push((s / sides) * 6.2832 * rad[0], along);
        if (i && s) {
          const o = start + i * (sides + 1) + s,
            m = o - sides - 1;
          wood.i.push(m - 1, m, o - 1, o - 1, m, o);
        }
      }
    });
  };
  const size = (K.twig / 12) * (part ? 1.75 : 1),
    centre = V(0, mid, 0);
  /** Two crossed cards with a twig, that grow from `at` in direction `d`. */
  const twig = (at, d, s) => {
    const side = V(r() - 0.5, r() * 0.5, r() - 0.5)
      .cross(d)
      .normalize();
    for (let c = 0; c < (part ? 1 : 2); c++) {
      const w = c ? side.clone().cross(d).normalize() : side,
        ps = [
          [-0.5, 0],
          [0.5, 0],
          [0.5, 1],
          [-0.5, 1],
        ].map(([x, y]) =>
          at
            .clone()
            .addScaledVector(w, x * s)
            .addScaledVector(d, (y - 0.08) * s)
            .add(V(0, -0.1 * s * y * y, 0)),
        );
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const p = ps[i],
          // light falls on a crown as on one soft body, not on thousands of loose cards
          n = p.clone().sub(centre);
        n.y = n.y * 0.9 + 0.12;
        n.normalize();
        leaf.p.push(p.x, p.y, p.z);
        leaf.n.push(n.x, n.y, n.z);
        leaf.t.push([0, 1, 1, 0][i], [0, 0, 1, 1][i]);
        // how deep in the crown, a number of its own, and how much it moves
        const deep = Math.min(1, Math.hypot(p.x, p.z) / (crown(Math.max(K.bole + 0.02, Math.min(0.99, p.y))) + 0.02));
        leaf.a.push(
          0.35 + 0.65 * deep * (0.72 + 0.28 * Math.min(1, (p.y - K.bole) / 0.5)),
          at.x * 37.7 + at.z * 21.3,
          [0.15, 0.15, 1, 1][i],
        );
      }
    }
  };
  const thick = 0.021 + 0.004 * K.wide,
    lean = (r() - 0.5) * 0.05,
    top = V(lean, K.bole + (1 - K.bole) * 0.8, (r() - 0.5) * 0.05),
    trunk = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    trunk.push(
      V(
        top.x * t * t + Math.sin(t * 5 + variant) * 0.008,
        top.y * t,
        top.z * t * t + Math.cos(t * 4 + variant) * 0.008,
      ),
    );
  }
  tube(
    trunk,
    trunk.map((_, i) => thick * (i ? 1 - 0.8 * (i / 7) ** 1.1 : 1.45)),
    part ? 5 : 9,
  );
  const limbs = part ? 7 : 15;
  for (let i = 0; i < limbs; i++) {
    const t = (i + 0.3 + r() * 0.4) / limbs,
      y = K.bole * 0.92 + (top.y - K.bole) * t * 0.95,
      a = i * 2.39996 + r() * 0.5,
      base = V(top.x * (y / top.y) ** 2, y, top.z * (y / top.y) ** 2),
      end = Math.min(0.985, y + (1 - K.bole) * (0.12 + 0.16 * r()) * (1 - t * 0.3) * (K.weep ? 1.1 : 1)),
      reach = crown(end) * (0.72 + 0.16 * r()),
      tip = V(Math.cos(a) * reach, end, Math.sin(a) * reach),
      bend = base
        .clone()
        .lerp(tip, 0.5)
        .add(V(0, 0.03 + 0.02 * r(), 0)),
      curve = new THREE.QuadraticBezierCurve3(base, bend, tip),
      pts = curve.getPoints(part ? 2 : 4),
      w = thick * (0.52 - 0.3 * t);
    tube(
      pts,
      pts.map((_, j) => w * (1 - 0.78 * (j / (pts.length - 1)))),
      part ? 3 : 5,
    );
    const shoots = part ? 4 : 6;
    for (let j = 0; j < shoots; j++) {
      const q = 0.35 + (0.65 * (j + 1)) / shoots,
        at = curve.getPoint(q),
        out = V(at.x, (at.y - mid) * 0.7, at.z).normalize(),
        d = out.add(V(r() - 0.5, r() * 0.7 - 0.15, r() - 0.5).multiplyScalar(1.5)).normalize(),
        l = (0.05 + 0.06 * r()) * (1 - K.bole) * 1.2,
        e = at.clone().addScaledVector(d, l);
      // keep the outline of the crown
      const c = crown(Math.min(0.99, Math.max(K.bole + 0.01, e.y))),
        h = Math.hypot(e.x, e.z);
      if (h > c) ((e.x *= c / h), (e.z *= c / h));
      if (!part) tube([at, e], [w * 0.28, w * 0.08], 3);
      const m = part ? 2 : 3;
      for (let b = 0; b < m; b++) {
        const g = V(r() - 0.5, r() - 0.35, r() - 0.5)
          .normalize()
          .add(d)
          .normalize();
        if (K.weep && y > K.bole) {
          // a weeping willow: curtains that hang down from the ends
          for (let s = 0; s < (part ? 2 : 3); s++)
            twig(
              e.clone().add(V(0, -s * size * 0.72, 0)),
              V((r() - 0.5) * 0.3, -1, (r() - 0.5) * 0.3).normalize(),
              size * 0.95,
            );
          if (b) break;
        } else twig(e, g, size * (0.75 + 0.45 * r()));
      }
    }
  }
  const W = new THREE.BufferGeometry(),
    L = new THREE.BufferGeometry(),
    F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
  W.setAttribute('position', F(wood.p, 3));
  W.setAttribute('normal', F(wood.n, 3));
  W.setAttribute('aU', F(wood.u, 2));
  W.setIndex(wood.i);
  L.setAttribute('position', F(leaf.p, 3));
  L.setAttribute('normal', F(leaf.n, 3));
  L.setAttribute(
    'uv',
    F(
      leaf.t.map((v, i) => (i % 2 ? 0.5 - 0.5 * ((k / 4) | 0) + v * 0.5 : ((k % 4) + v) / 4)),
      2,
    ),
  );
  L.setAttribute('aP', F(leaf.a, 3));
  return [W, L];
}

const sheet = new THREE.TextureLoader().load(scanUrl('twigs.webp'));
sheet.colorSpace = THREE.SRGBColorSpace;
sheet.anisotropy = 4;
/** Moves what is high up and at the ends, in gusts that run over the city. */
const WIND = `{vec3 w0=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;float hh=length(instanceMatrix[1].xyz);float gu=.35+.65*sin(uTime*.37+w0.x*.021+w0.z*.033)*sin(uTime*.23+w0.z*.017);
  float sw=uWind*(.4+gu)*position.y*position.y*.035;transformed.x+=sw*sin(uTime*1.1+w0.x);transformed.z+=sw*.7*cos(uTime*.9+w0.z);}`;
const wood = patch(
    std({ roughness: 1 }),
    [['vec2', 'aU']],
    `vec2 q=v_aU*vScale;vec3 s=scan(16,q,1.);C=vec3(.145,.12,.095)*mix(vec3(dot(s,vec3(.333))),s,.6);gBump=1.5;`,
    {
      scans: true,
      head: 'uniform float uWind;varying float vScale;',
      vertex: `vScale=length(instanceMatrix[1].xyz);${WIND}`,
    },
  ),
  // planes have a bark of their own
  planeWood = patch(
    std({ roughness: 1 }),
    [['vec2', 'aU']],
    `vec2 q=v_aU*vScale;vec3 s=scan(17,q,1.);C=vec3(.34,.33,.27)*mix(vec3(dot(s,vec3(.333))),s,.6);gBump=1.1;`,
    {
      scans: true,
      head: 'uniform float uWind;varying float vScale;',
      vertex: `vScale=length(instanceMatrix[1].xyz);${WIND}`,
    },
  ),
  leaves = patch(
    std({ map: sheet, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75 }),
    [['vec3', 'aP']],
    `if(dot(vViewPosition,vViewPosition)<1.1)discard; // no leaf against your nose
    float id=fract(v_aP.y+vSeed);
    // the year: 0 summer, 1 autumn, 2 winter, 3 spring
    float autumn=clamp(1.-abs(uSeason-1.),0.,1.),winter=clamp(1.-abs(uSeason-2.),0.,1.),spring=clamp(1.-abs(uSeason-3.),0.,1.);
    if(id<winter*1.01+autumn*.3+spring*.25)discard;
    float l=dot(C,vec3(.3,.6,.1));C=mix(vec3(l),C,.9)*(.75+.5*fract(id*7.3));
    vec3 gold=mix(vec3(.62,.36,.05),vec3(.5,.13,.03),step(.6,fract(vSeed*3.7+id*.3)));C=mix(C,gold*(.45+l*2.2),autumn*smoothstep(.05,.5,fract(id*3.1+vSeed)));
    C=mix(C,C*vec3(1.25,1.3,.8),spring);C*=1.3*mix(v_aP.x,1.,.3);gR=.72;
    // light that shines through a leaf from behind
    vec3 tv=normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz);gE=C*uSunC*vec3(1.1,1.25,.5)*pow(max(dot(tv,uSunD),0.),3.)*(1.-uNight)*.85*v_aP.x;`,
    {
      head: 'uniform float uWind,uSeason;varying float vSeed;',
      vertex: `vSeed=fract(dot((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz,vec2(.137,.091)));${WIND}
        transformed+=aP.z*uWind*.0065*vec3(sin(uTime*2.3+aP.y*9.),sin(uTime*1.9+aP.y*7.)*.6,cos(uTime*2.1+aP.y*8.));
        // room to walk under a tree: what hangs lower folds up, except for a weeping willow
        #ifdef USE_INSTANCING
        {float sy=length(instanceMatrix[1].xyz),lo=(uv.x>.25&&uv.x<.5&&uv.y<.5?1.1:min(2.5,sy*.3)),y=transformed.y*sy;if(sy>3.&&y<lo)transformed.y=(lo+(y-lo)*.15)/sy;}
        #endif`,
    },
  );
for (const m of [wood, planeWood, leaves]) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    base(s);
    s.uniforms.uWind = U.wind;
    s.uniforms.uSeason = U.season;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;');
  };
}
// --- every tree near the player, in three steps of detail; further off the light version of the city has its own
const VARIANTS = 3,
  sets = new Map();
function set(k, v, part) {
  const key = `${k},${v},${part}`;
  if (!sets.has(key)) {
    const [w, l] = grow(k, v, part),
      n = part ? 600 : 90,
      make = (g, m, shadow) => {
        const I = new THREE.InstancedMesh(g, m, n);
        I.castShadow = shadow;
        I.receiveShadow = true;
        I.frustumCulled = false;
        I.count = 0;
        scene.add(I);
        return I;
      };
    sets.set(key, {
      wood: make(w, k == 1 ? planeWood : wood, part < 2),
      leaf: make(l, leaves, part < 2),
      n: 0,
      max: n,
    });
  }
  return sets.get(key);
}
const groups = new Map(); // tile -> its trees, in world coordinates
export const near = { trees: 55 }; // metres; the settings for quality change it
let stale = true;
const at = new THREE.Vector3(1e9, 0, 0),
  o = new THREE.Object3D(),
  col = new THREE.Color();
/** Hands over the trees of a tile: x, z, height of the tree and of the ground, four by four, and a kind for each. */
export function plant(tile, list, kinds) {
  const out = [];
  for (let i = 0; i < list.length / 4; i++) {
    const [x, z, h, y] = list.subarray(i * 4, i * 4 + 4),
      v = Math.abs(Math.sin(i * 12.9 + h * 7.1)),
      k = kinds?.[i] ?? 255;
    out.push({ x, z, y, h, v, k: k < 8 ? k : Math.floor(v * 97) % 7, ax: 0, az: 0 });
  }
  groups.set(tile, out);
  stale = true;
}
export function fell(tile) {
  groups.delete(tile);
  stale = true;
}
/** The trees within r metres, in world coordinates. */
export function treesNear(x, z, r) {
  const out = [];
  for (const [t, list] of groups) {
    if (!t.group) continue;
    const gx = t.group.position.x,
      gz = t.group.position.z;
    if (Math.abs(gx - x) > r + 101 || Math.abs(gz - z) > r + 101) continue;
    for (const q of list)
      if (Math.hypot(gx + q.x - x, gz + q.z - z) < r)
        out.push({ x: gx + q.x, z: gz + q.z, y: q.y, h: q.h, v: q.v, k: q.k });
  }
  return out;
}
export const restale = () => (stale = true);
/** Sorts the trees by distance, now and then. */
export function updateTrees(force = false) {
  if (!force && !stale && at.distanceTo(camera.position) < 6) return;
  at.copy(camera.position);
  stale = false;
  for (const s of sets.values()) s.n = 0;
  for (const [t, list] of groups) {
    if (!t.group) continue;
    const gx = t.group.position.x,
      gz = t.group.position.z;
    for (const q of list) {
      const x = gx + q.x,
        z = gz + q.z,
        d = Math.hypot(x - at.x, z - at.z, (q.y - at.y) * 0.7),
        s = set(q.k, Math.floor(q.v * 53) % VARIANTS, d < near.trees ? 0 : d < near.trees * 2.3 ? 1 : 2);
      if (s.n >= s.max) continue;
      o.position.set(x, q.y - 0.05, z);
      o.rotation.set(0, q.v * 40, 0);
      const w = q.h * (0.88 + q.v * 0.26) * (q.h > 15 ? 0.9 : 1);
      o.scale.set(w, q.h, w);
      o.updateMatrix();
      s.wood.setMatrixAt(s.n, o.matrix);
      s.leaf.setMatrixAt(s.n, o.matrix);
      s.leaf.setColorAt(s.n, col.setHex(KINDS[q.k].hue).multiplyScalar(0.85 + 0.35 * ((q.v * 7) % 1)));
      s.n++;
    }
  }
  for (const s of sets.values())
    for (const m of [s.wood, s.leaf]) {
      m.count = s.n;
      m.visible = s.n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
}
if (touch) near.trees = 22;

// --- hedges and shrubs: the same twigs, set close together. Parts for scatter.js.
function bush(k, place, count) {
  const r = random(k * 13 + count),
    p = [],
    n = [],
    t = [],
    a = [];
  for (let i = 0; i < count; i++) {
    const { at: c, s, out } = place(r, i),
      d = new THREE.Vector3(r() - 0.5, r() * 0.9 + 0.1, r() - 0.5).addScaledVector(out, 0.8).normalize(),
      w = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).cross(d).normalize();
    for (const q of [0, 1, 2, 0, 2, 3]) {
      const [x, y] = [
          [-0.5, 0],
          [0.5, 0],
          [0.5, 1],
          [-0.5, 1],
        ][q],
        v = c
          .clone()
          .addScaledVector(w, x * s)
          .addScaledVector(d, (y - 0.35) * s);
      p.push(v.x, Math.max(0, v.y), v.z);
      const m = out
        .clone()
        .add(new THREE.Vector3(0, 0.5, 0))
        .normalize();
      n.push(m.x, m.y, m.z);
      t.push(((k % 4) + x + 0.5) / 4, 0.5 - 0.5 * ((k / 4) | 0) + y * 0.5);
      a.push(0.5 + 0.5 * Math.min(1, v.y), i * 3.7, y * 0.4);
    }
  }
  const g = new THREE.BufferGeometry(),
    F = (v, m) => new THREE.BufferAttribute(new Float32Array(v), m);
  g.setAttribute('position', F(p, 3));
  g.setAttribute('normal', F(n, 3));
  g.setAttribute('uv', F(t, 2));
  g.setAttribute('aP', F(a, 3));
  return g;
}
const ball = (r, R, H) => {
    const a = r() * 6.283,
      u = r(),
      out = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - u * u), u, Math.sin(a) * Math.sqrt(1 - u * u));
    return { out, at: new THREE.Vector3(out.x * R, out.y * H, out.z * R) };
  },
  inside = tint(new THREE.BoxGeometry(1, 0.94, 0.3).translate(0, 0.47, 0), 0x1f2d10);
export const shrub = [[bush(2, r => ({ ...ball(r, 0.42, 0.62), s: 0.5 + r() * 0.3 }), 26), leaves]];
export const hedge = [
  [
    bush(
      7,
      r => {
        const side = r() < 0.4 ? 0 : r() < 0.5 ? 1 : -1;
        return side
          ? { at: new THREE.Vector3(r() - 0.5, r() * 1.05, side * 0.2), out: new THREE.Vector3(0, 0, side), s: 0.24 }
          : { at: new THREE.Vector3(r() - 0.5, 1.05, (r() - 0.5) * 0.4), out: new THREE.Vector3(0, 1, 0), s: 0.24 };
      },
      190,
    ),
    leaves,
  ],
  [inside, mats.prop],
];
