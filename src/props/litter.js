// What covers the ground near the player: blades of grass all year, and leaves in autumn.
import * as THREE from 'three';
import { camera, scene } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import { patch, std } from '../render/materials/patch.js';
import { unseen } from '../render/mirror.js';
import { cls, floor } from '../world/tiles.js';
import { treesNear } from './trees.js';

const o = new THREE.Object3D(),
  hash = (a, b) => Math.abs(Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1;
function blades() {
  const p = [],
    n = [],
    t = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      r = 0.05 + 0.17 * hash(i, 1),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      h = 0.045 + 0.07 * hash(i, 2),
      w = 0.005,
      c = Math.cos(a * 3),
      s = Math.sin(a * 3),
      lean = 0.05 * hash(i, 3);
    p.push(x - c * w, -0.01, z - s * w, x + c * w, -0.01, z + s * w, x - s * lean, h, z + c * lean);
    n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    t.push(0, 0, 1);
  }
  const g = new THREE.BufferGeometry(),
    F = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
  g.setAttribute('position', F(p, 3));
  g.setAttribute('normal', F(n, 3));
  g.setAttribute('aT', F(t, 1));
  return g;
}
const swayed = (m, extra) => {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = s => {
    base(s);
    Object.assign(s.uniforms, { uWind: U.wind, uSeason: U.season, ...extra });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;');
  };
  return m;
};
const grassMat = swayed(
    patch(
      std({ side: THREE.DoubleSide, roughness: 0.9 }),
      [['float', 'aT']],
      `float w=1.-clamp(abs(uSeason-2.),0.,1.);C=mix(vec3(.13,.19,.045),vec3(.25,.33,.1),v_aT);C=mix(C,C*vec3(1.1,.95,.8),w);`,
      {
        snow: false,
        head: 'uniform float uWind,uSeason;',
        vertex: `{vec2 w0=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz;transformed.xz+=aT*uWind*.03*vec2(sin(uTime*2.+w0.x*1.3+w0.y),cos(uTime*1.7+w0.y*1.1));}`,
      },
    ),
  ),
  leafMat = swayed(
    patch(
      std({ side: THREE.DoubleSide, roughness: 0.8 }),
      [['float', 'aT']],
      `C=mix(mix(vec3(.42,.2,.03),vec3(.3,.07,.02),step(.6,vSeed)),vec3(.5,.33,.05),step(.8,fract(vSeed*7.)));`,
      {
        head: 'uniform float uWind,uSeason;varying float vSeed;',
        vertex: 'vSeed=fract(instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7);',
      },
    ),
  ),
  /** Leaves on their way down: each starts again in its own column of air around the camera. */
  fallMat = swayed(
    patch(
      std({ side: THREE.DoubleSide, roughness: 0.8 }),
      [['float', 'aT']],
      `C=mix(mix(vec3(.42,.2,.03),vec3(.3,.07,.02),step(.6,vSeed)),vec3(.5,.33,.05),step(.8,fract(vSeed*7.)));`,
      {
        head: 'uniform float uWind,uSeason;varying float vSeed;',
        vertex: `vSeed=fract(float(gl_InstanceID)*.618);{float t=uTime*(.55+.4*vSeed)+vSeed*40.,a=t*2.+vSeed*9.;
          transformed.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*transformed.yz;transformed.xy=mat2(cos(a*.7),sin(a*.7),-sin(a*.7),cos(a*.7))*transformed.xy;
          transformed+=vec3(sin(t*1.7)*.5,7.-mod(t,7.),cos(t*1.3)*.5);}`,
      },
    ),
  );
const leafShape = new THREE.BufferGeometry();
{
  const q = [
      [0, -0.5],
      [0.32, -0.15],
      [0.3, 0.2],
      [0, 0.55],
      [-0.3, 0.2],
      [-0.32, -0.15],
    ],
    p = [],
    n = [];
  for (let i = 1; i < 5; i++)
    for (const [x, z] of [q[0], q[i + 1], q[i]]) {
      p.push(x * 0.11, Math.abs(x) * 0.03, z * 0.11);
      n.push(0, 1, 0);
    }
  leafShape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  leafShape.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
  leafShape.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(p.length / 3), 1));
}
const make = (g, m, n) => {
  const I = new THREE.InstancedMesh(g, m, n);
  I.frustumCulled = false;
  I.receiveShadow = true;
  I.count = 0;
  scene.add(I);
  return I;
};
const grass = make(blades(), grassMat, 5200),
  fallen = make(leafShape, leafMat, 6000),
  falling = make(leafShape, fallMat, 260),
  at = new THREE.Vector3(1e9, 0, 0);
export const lawn = { reach: 17 }; // metres; the settings for quality change it
for (const m of [grass, fallen, falling]) unseen.add(m);
let season = -1;
export function updateLitter(force = false) {
  if (!force && season == U.season.value && at.distanceTo(camera.position) < 2.5) return;
  at.copy(camera.position);
  season = U.season.value;
  const ground = floor(at.x, at.z, at.y).h,
    low = at.y - ground < 14,
    autumn = Math.max(0, 1 - Math.abs(season - 1)),
    put = (I, n, x, h, z, turn, size) => {
      o.position.set(x, h, z);
      o.rotation.set(0, turn, 0);
      o.scale.setScalar(size);
      o.updateMatrix();
      I.setMatrixAt(n, o.matrix);
    };
  let n = 0;
  const S = 0.42,
    R = low ? lawn.reach : 0,
    cx = Math.round(at.x / S),
    cz = Math.round(at.z / S),
    K = Math.ceil(R / S);
  for (let i = -K; i <= K; i++)
    for (let j = -K; j <= K && n < grass.instanceMatrix.count; j++) {
      const a = cx + i,
        b = cz + j,
        u = hash(a, b),
        v = hash(b, a + 7),
        x = (a + u - 0.5) * S,
        z = (b + v - 0.5) * S,
        d = Math.hypot(x - at.x, z - at.z);
      if (d > R * (0.6 + 0.4 * u)) continue;
      if (cls(x, z) != 2) continue;
      put(grass, n++, x, floor(x, z, at.y).h, z, u * 6.28, (0.7 + 0.7 * v) * Math.min(1, (R - d) / 4 + 0.35));
    }
  grass.count = n;
  grass.instanceMatrix.needsUpdate = true;
  let m = 0,
    f = 0;
  if (autumn > 0 && low)
    for (const t of treesNear(at.x, at.z, 32)) {
      const r = t.h * 0.42;
      for (let i = 0; i < 420 * autumn && m < fallen.instanceMatrix.count; i++) {
        const q = hash(i, t.v * 91),
          a = hash(i + 3, t.v * 57) * 6.283,
          x = t.x + Math.cos(a) * r * Math.sqrt(q) * 1.25,
          z = t.z + Math.sin(a) * r * Math.sqrt(q) * 1.25,
          g = floor(x, z, t.y + 2);
        if (g.c == 1 || g.c == 9 || g.c == -1) continue;
        put(fallen, m++, x, g.h + 0.012, z, a * 5, 0.7 + 0.8 * hash(i, 5));
      }
      for (let i = 0; i < 9 * autumn && f < falling.instanceMatrix.count; i++) {
        const a = hash(i, t.v * 31) * 6.283,
          q = Math.sqrt(hash(i, t.v * 13)) * r;
        put(falling, f++, t.x + Math.cos(a) * q, t.y, t.z + Math.sin(a) * q, 0, 1);
      }
    }
  fallen.count = m;
  falling.count = f;
  fallen.instanceMatrix.needsUpdate = falling.instanceMatrix.needsUpdate = true;
}
