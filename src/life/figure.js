// One body for everyone: a soft skin over a few joints, bent by the graphics card. Hair, coats, bags and glasses are all
// there; each person shows some of them, so nobody has a twin and everybody together is one draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene } from '../render/engine.js';
import { patch, std } from '../render/materials/patch.js';
import { unseen } from '../render/mirror.js';
import { HIP } from './pose.js';

const TORSO = 0,
  HEAD = 1,
  ARM_L = 2,
  ARM_R = 3,
  LEG_L = 4,
  LEG_R = 5,
  SKIN = 0,
  HAIR = 1,
  COAT = 2,
  LEGS = 3,
  SHOE = 4,
  WHITE = 5,
  DARK = 6,
  LIPS = 7,
  EXTRA = 8;
/** What someone can have on; numbers of bits. */
export const HAS = {
  short: 1,
  long: 2,
  bun: 3,
  cap: 4,
  beard: 5,
  glasses: 6,
  scarf: 7,
  backpack: 8,
  coat: 9,
  skirt: 10,
  bag: 11,
  hat: 12,
};

/** Marks all points of a shape: which limb, which colour, which option. */
function mark(g, limb, slot, option = 0, upper = 1, lower = 0) {
  const n = g.attributes.position.count,
    b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) b.set([limb, upper, lower, slot + option * 16], i * 4);
  g.setAttribute('aB', new THREE.BufferAttribute(b, 4));
  g.deleteAttribute('uv');
  if (!g.index) g.setIndex([...Array(n).keys()]);
  return g;
}
/** A skin over rings: [x, y, z, half width, half depth, upper, lower]. */
function loft(rings, sides, limb, slot, option = 0, closed = true) {
  const p = [],
    b = [],
    ix = [];
  rings.forEach(([x, y, z, w, d, u = 1, l = 0], i) => {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      p.push(x + Math.sin(a) * w, y, z - Math.cos(a) * d);
      b.push(limb, u, l, slot + option * 16);
      if (i && s) {
        const o = i * (sides + 1) + s,
          m = o - sides - 1;
        ix.push(m - 1, o - 1, m, m, o - 1, o);
      }
    }
  });
  if (closed)
    for (const [i, flip] of [
      [0, true],
      [rings.length - 1, false],
    ]) {
      const [x, y, z, , , u = 1, l = 0] = rings[i],
        c = p.length / 3,
        o = i * (sides + 1);
      p.push(x, y, z);
      b.push(limb, u, l, slot + option * 16);
      for (let s = 0; s < sides; s++) ix.push(c, ...(flip ? [o + s, o + s + 1] : [o + s + 1, o + s]));
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('aB', new THREE.BufferAttribute(new Float32Array(b), 4));
  // rings may run up or down; the skin should face outward either way
  if (rings[0][1] > rings.at(-1)[1])
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  g.setIndex(ix);
  g.computeVertexNormals();
  // no seam where the last point meets the first
  const n = g.attributes.normal;
  for (let i = 0; i < rings.length; i++) {
    const a = i * (sides + 1),
      e = a + sides,
      v = new THREE.Vector3(n.getX(a) + n.getX(e), n.getY(a) + n.getY(e), n.getZ(a) + n.getZ(e)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(e, v.x, v.y, v.z);
  }
  return g;
}
const ball = (r, x, y, z, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b).translate(x, y, z);
/** Part of a shell around the skull: keep(direction) says where there is hair. */
function shell(grow, keep, fine) {
  const g = new THREE.SphereGeometry(1, fine ? 22 : rough ? 6 : 10, fine ? 16 : rough ? 5 : 8),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i),
      k = keep(v),
      q = skull(v);
    p.setXYZ(i, ...q.multiplyScalar(k ? 1 + grow * (0.8 + 0.35 * Math.sin(v.x * 9 + v.y * 5)) : 0.93).toArray());
  }
  g.translate(0, 1.625, 0);
  g.computeVertexNormals();
  return g;
}
/** The shape of a head, from a direction. */
function skull(v) {
  const t = Math.max(0, -v.y),
    x = v.x * 0.083 * (1 - 0.34 * t * t),
    y = v.y * 0.122,
    z = v.z * (v.z > 0 ? 0.104 : 0.096) * (1 - 0.1 * t) - 0.012 * t * (v.z < 0.2 ? 1 : 0);
  return new THREE.Vector3(x, y, z);
}
let rough = false;
/** fine: for near by; plain: for across the street; neither: a hint of somebody far off. */
function build(fine, plain = true) {
  rough = !fine && !plain;
  const S = fine ? 16 : rough ? 5 : 7,
    L = fine ? 11 : rough ? 3 : 5,
    out = [];
  // --- torso
  const torso = [
    [0, 0.835, 0, 0.13, 0.095],
    [0, 0.83, 0, 0.178, 0.13],
    [0, 0.9, 0, 0.182, 0.134],
    [0, 1.03, 0, 0.163, 0.118],
    [0, 1.12, -0.002, 0.15, 0.106],
    [0, 1.22, -0.008, 0.166, 0.118],
    [0, 1.31, -0.008, 0.182, 0.123],
    [0, 1.39, 0, 0.184, 0.112],
    [0, 1.44, 0.006, 0.152, 0.092],
    [0, 1.475, 0.01, 0.09, 0.072],
    [0, 1.5, 0.01, 0.064, 0.064],
    [0, 1.525, 0.008, 0.066, 0.066],
  ];
  out.push(loft(fine ? torso : torso.filter((_, i) => i % 2 || i == 10), S, TORSO, COAT));
  out.push(
    loft(
      [
        [0, 1.47, 0.008, 0.052, 0.055],
        [0, 1.56, 0, 0.049, 0.054],
      ],
      L,
      TORSO,
      SKIN,
    ),
  );
  // --- head
  const head = new THREE.SphereGeometry(1, fine ? 24 : rough ? 6 : 9, fine ? 18 : rough ? 5 : 7),
    p = head.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i),
      q = skull(v),
      eye = Math.exp(-(((Math.abs(v.x) - 0.4) / 0.2) ** 2 + ((v.y - 0.12) / 0.14) ** 2)) * (v.z < 0 ? 1 : 0);
    q.z += eye * 0.009;
    p.setXYZ(i, q.x, q.y, q.z);
  }
  head.translate(0, 1.625, 0);
  head.computeVertexNormals();
  out.push(mark(head, HEAD, SKIN));
  if (fine) {
    const nose = new THREE.SphereGeometry(1, 9, 8).scale(0.0115, 0.024, 0.016).rotateX(-0.35).translate(0, 1.612, -0.1);
    out.push(mark(nose, HEAD, SKIN), mark(ball(0.0105, 0, 1.598, -0.109, 8, 6).scale(1.15, 1, 1), HEAD, SKIN));
    out.push(
      mark(new THREE.SphereGeometry(1, 9, 5).scale(0.024, 0.0045, 0.008).translate(0, 1.5695, -0.0975), HEAD, LIPS),
      mark(new THREE.SphereGeometry(1, 9, 5).scale(0.021, 0.0055, 0.009).translate(0, 1.5625, -0.097), HEAD, LIPS),
    );
    for (const s of [-1, 1])
      out.push(
        mark(
          new THREE.SphereGeometry(1, 7, 7).scale(0.009, 0.027, 0.016).translate(s * 0.084, 1.618, 0.008),
          HEAD,
          SKIN,
        ),
        mark(ball(0.0125, s * 0.0325, 1.641, -0.0785), HEAD, WHITE),
        mark(ball(0.0068, s * 0.032, 1.641, -0.0862, 8, 6), HEAD, DARK),
        // lids and brows
        mark(
          new THREE.SphereGeometry(0.0138, 9, 5, 0, 6.3, 0, 1.25).rotateX(-0.25).translate(s * 0.0325, 1.6415, -0.0785),
          HEAD,
          SKIN,
        ),
        mark(
          new THREE.SphereGeometry(1, 8, 5)
            .scale(0.02, 0.0036, 0.006)
            .rotateZ(s * -0.1)
            .translate(s * 0.034, 1.664, -0.0935),
          HEAD,
          HAIR,
        ),
      );
  }
  // --- arms and hands; the joints blend over a few centimetres, so a sleeve folds instead of breaking
  for (const s of [-1, 1]) {
    const limb = s < 0 ? ARM_L : ARM_R,
      x = s * 0.195,
      sleeve = [
        [s * 0.145, 1.468, 0.004, 0.01, 0.02, 0.2],
        [s * 0.158, 1.456, 0.004, 0.036, 0.046, 0.35],
        [s * 0.176, 1.425, 0.003, 0.053, 0.06, 0.75],
        [x, 1.37, 0, 0.054, 0.06, 1],
        [x, 1.28, 0, 0.049, 0.052, 1],
        [x, 1.19, 0, 0.046, 0.049, 1, 0.1],
        [x, 1.14, 0, 0.046, 0.049, 1, 0.5],
        [x, 1.09, 0, 0.045, 0.048, 1, 0.9],
        [x, 1.0, 0, 0.04, 0.043, 1, 1],
        [x, 0.905, 0, 0.037, 0.04, 1, 1],
        [x, 0.9, 0, 0.028, 0.03, 1, 1],
      ];
    out.push(loft(fine ? sleeve : sleeve.filter((_, i) => i != 1 && i != 5 && i != 7 && i != 10), L, limb, COAT));
    out.push(
      loft(
        [
          [x, 0.92, 0, 0.023, 0.028, 1, 1],
          [x, 0.885, 0, 0.021, 0.029, 1, 1],
          [x, 0.85, -0.004, 0.018, 0.042, 1, 1],
          [x, 0.815, -0.006, 0.0165, 0.041, 1, 1],
          ...(fine ? [] : [[x, 0.75, -0.004, 0.012, 0.03, 1, 1]]),
        ],
        fine ? 9 : 5,
        limb,
        SKIN,
      ),
    );
    if (fine) {
      for (let f = 0; f < 4; f++) {
        const z = -0.036 + f * 0.021,
          l = [0.062, 0.072, 0.068, 0.052][f];
        out.push(
          loft(
            [
              [x, 0.825, z, 0.0095, 0.0098, 1, 1],
              [x - s * 0.004, 0.82 - l * 0.5, z, 0.0088, 0.009, 1, 1],
              [x - s * 0.014, 0.82 - l, z + 0.002, 0.0072, 0.0075, 1, 1],
            ],
            6,
            limb,
            SKIN,
          ),
        );
      }
      out.push(
        loft(
          [
            [x - s * 0.006, 0.872, -0.03, 0.011, 0.012, 1, 1],
            [x - s * 0.018, 0.835, -0.05, 0.0098, 0.0105, 1, 1],
            [x - s * 0.024, 0.805, -0.056, 0.0078, 0.008, 1, 1],
          ],
          6,
          limb,
          SKIN,
        ),
      );
    }
  }
  // --- legs and shoes
  for (const s of [-1, 1]) {
    const limb = s < 0 ? LEG_L : LEG_R,
      x = s * 0.088,
      leg = [
        [s * 0.07, 0.99, 0, 0.055, 0.08, 0],
        [s * 0.078, 0.92, 0.002, 0.078, 0.098, 0.35],
        [x, 0.84, 0.002, 0.082, 0.098, 0.85],
        [x, 0.72, 0, 0.075, 0.084, 1],
        [x, 0.58, 0, 0.064, 0.07, 1],
        [x, 0.52, 0, 0.06, 0.066, 1, 0.15],
        [x, 0.48, 0, 0.059, 0.065, 1, 0.5],
        [x, 0.44, 0, 0.058, 0.064, 1, 0.85],
        [x, 0.34, 0.004, 0.056, 0.064, 1, 1],
        [x, 0.2, 0.002, 0.049, 0.055, 1, 1],
        [x, 0.085, 0, 0.05, 0.056, 1, 1],
        [x, 0.08, 0, 0.036, 0.042, 1, 1],
      ];
    out.push(
      loft(fine ? leg : leg.filter((_, i) => i != 1 && i != 4 && i != 5 && i != 7 && i != 9 && i != 11), L, limb, LEGS),
    );
    const shoe = new THREE.SphereGeometry(1, fine ? 12 : rough ? 4 : 7, fine ? 9 : rough ? 3 : 5),
      q = shoe.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(q, i),
        z = v.z * 0.138 - 0.042;
      q.setXYZ(
        i,
        x + v.x * (0.041 + 0.008 * Math.max(0, -v.z)),
        Math.max(0, 0.042 + v.y * (0.048 - 0.014 * -v.z * (v.z < 0 ? 1 : 0)) + 0.014 * v.z),
        z,
      );
    }
    shoe.computeVertexNormals();
    out.push(mark(shoe, limb, SHOE, 0, 1, 2));
  }
  // --- what not everyone has
  const line = v =>
    v.z < -0.3
      ? v.y > 0.56 - 0.1 * Math.sin(v.x * 7)
      : v.z < 0.1
        ? v.y > 0.2 - (v.z + 0.3) * 0.5
        : v.y > -0.1 - v.z * 0.4;
  out.push(
    mark(shell(0.1, line, fine), HEAD, HAIR, HAS.short),
    mark(
      shell(0.16, v => (v.z < -0.25 ? v.y > 0.58 || (Math.abs(v.x) > 0.8 && v.y > -0.3) : v.y > -0.7), fine),
      HEAD,
      HAIR,
      HAS.long,
    ),
    loft(
      [
        [0, 1.66, 0.05, 0.08, 0.065],
        [0, 1.56, 0.062, 0.095, 0.055],
        [0, 1.46, 0.085, 0.105, 0.042],
        [0, 1.38, 0.1, 0.085, 0.026],
      ],
      fine ? 12 : 6,
      HEAD,
      HAIR,
      HAS.long,
    ),
    mark(shell(0.08, line, fine), HEAD, HAIR, HAS.bun),
    mark(ball(0.042, 0, 1.72, 0.085), HEAD, HAIR, HAS.bun),
    mark(
      shell(0.17, v => v.y > 0.48, fine),
      HEAD,
      EXTRA,
      HAS.cap,
    ),
    mark(
      new THREE.CylinderGeometry(0.085, 0.085, 0.008, 14, 1, false, Math.PI / 2, Math.PI)
        .scale(0.95, 1, 0.9)
        .rotateX(0.12)
        .translate(0, 1.692, -0.085),
      HEAD,
      EXTRA,
      HAS.cap,
    ),
    mark(
      shell(0.2, v => v.y > 0.38 - v.z * 0.25, fine),
      HEAD,
      EXTRA,
      HAS.hat,
    ),
    mark(
      shell(0.07, v => (v.y < -0.42 || (Math.abs(v.x) > 0.72 && v.y < 0.05)) && v.z < 0.2, fine),
      HEAD,
      HAIR,
      HAS.beard,
    ),
  );
  if (fine)
    for (const s of [-1, 1])
      out.push(
        mark(new THREE.TorusGeometry(0.021, 0.0022, 5, 16).translate(s * 0.033, 1.64, -0.103), HEAD, DARK, HAS.glasses),
        mark(new THREE.BoxGeometry(0.003, 0.004, 0.1).translate(s * 0.08, 1.645, -0.055), HEAD, DARK, HAS.glasses),
      );
  out.push(
    loft(
      [
        [0, 1.45, 0.006, 0.1, 0.09],
        [0, 1.48, 0.004, 0.096, 0.092],
        [0, 1.52, 0, 0.085, 0.086],
        [0, 1.545, 0, 0.068, 0.07],
      ],
      L + 2,
      TORSO,
      EXTRA,
      HAS.scarf,
    ),
    mark(new THREE.BoxGeometry(0.07, 0.3, 0.025).translate(0.05, 1.32, -0.135), TORSO, EXTRA, HAS.scarf),
    loft(
      [
        [0, 1.0, 0.19, 0.11, 0.06],
        [0, 1.04, 0.2, 0.14, 0.085],
        [0, 1.25, 0.195, 0.14, 0.085],
        [0, 1.38, 0.175, 0.115, 0.065],
        [0, 1.42, 0.16, 0.07, 0.035],
      ],
      fine ? 12 : 6,
      TORSO,
      EXTRA,
      HAS.backpack,
    ),
    ...[-1, 1].map(s =>
      mark(
        new THREE.TorusGeometry(0.15, 0.016, 5, 12, Math.PI * 1.1)
          .scale(1, 1.2, 1)
          .rotateY(Math.PI / 2)
          .rotateX(0.1)
          .translate(s * 0.1, 1.27, 0.02),
        TORSO,
        EXTRA,
        HAS.backpack,
      ),
    ),
    mark(new THREE.BoxGeometry(0.1, 0.24, 0.3).translate(0.245, 0.9, 0.02), TORSO, EXTRA, HAS.bag),
    mark(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [-0.1, 1.475, 0.01],
            [-0.035, 1.36, -0.135],
            [0.08, 1.14, -0.13],
            [0.185, 0.98, -0.02],
            [0.08, 1.14, 0.118],
            [-0.035, 1.36, 0.128],
          ].map(v => new THREE.Vector3(...v)),
          true,
        ),
        22,
        0.0095,
        4,
        true,
      ),
      TORSO,
      EXTRA,
      HAS.bag,
    ),
  );
  // a coat and a skirt: cloth that each leg pulls along on its own side
  for (const s of [-1, 1]) {
    const half = (rings, slot, option) => {
      const g = loft(rings, S, s < 0 ? LEG_L : LEG_R, slot, option, false),
        q = g.attributes.position,
        b = g.attributes.aB;
      for (let i = 0; i < q.count; i++) {
        // the half of the other leg follows half as much, so the cloth does not tear in the middle
        const side = Math.min(1, Math.max(0, 0.5 + (q.getX(i) * s) / 0.16));
        b.setY(i, b.getY(i) * side * 0.85);
        if (q.getX(i) * s < -0.004) q.setX(i, 0);
      }
      return g;
    };
    out.push(
      half(
        [
          [0, 1.08, 0, 0.162, 0.12, 0],
          [0, 0.95, 0, 0.185, 0.14, 0.05],
          [0, 0.8, 0, 0.196, 0.155, 0.5],
          [0, 0.62, 0, 0.205, 0.168, 0.8],
          [0, 0.5, 0, 0.212, 0.176, 0.85],
        ],
        COAT,
        HAS.coat,
      ),
      half(
        [
          [0, 1.06, 0, 0.158, 0.116, 0],
          [0, 0.93, 0, 0.186, 0.142, 0.05],
          [0, 0.75, 0, 0.215, 0.17, 0.5],
          [0, 0.56, 0, 0.245, 0.2, 0.75],
        ],
        EXTRA,
        HAS.skirt,
      ),
    );
  }
  // far off only what shows in the outline
  if (rough)
    for (let i = out.length - 1; i >= 0; i--)
      if (![0, HAS.short, HAS.long, HAS.backpack, HAS.coat, HAS.skirt].includes(out[i].attributes.aB.getW(0) >> 4))
        out.splice(i, 1);
  return mergeGeometries(out.map(g => (g.index ? g : mark(g, TORSO, COAT))));
}

/** Bends a point and its normal to the pose. */
const BEND = `attribute vec4 aB,aL,aA,aM,aC,aO;
vec3 hue(float f){float r=floor(f/65536.),g=floor(mod(f,65536.)/256.),b=mod(f,256.);return pow(vec3(r,g,b)/255.,vec3(2.2));}
void turnX(inout vec3 p,inout vec3 n,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);p+=o;n.yz=vec2(n.y*c-n.z*s,n.y*s+n.z*c);}
void turnY(inout vec3 p,inout vec3 n,float a){float c=cos(a),s=sin(a);p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c);n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c);}
void turnZ(inout vec3 p,inout vec3 n,vec3 o,float a){float c=cos(a),s=sin(a);p-=o;p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);p+=o;n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);}
void shape(inout vec3 p,inout vec3 n){
  int opt=int(aB.w)/16,limb=int(aB.x);
  // seen through one's own eyes: no head, no collar
  if(((int(aO.x)>>14)&1)==1&&(limb==0||opt>0)){p=vec3(0.,1.,0.);return;}
  if(((int(aO.x)>>15)&1)==1&&(limb==1||(limb==0&&p.y>1.4)||opt==7)){p=vec3(0.,1.,0.);return;}
  if(opt>0&&((int(aO.x)>>opt)&1)==0){p=vec3(0.,1.,0.);return;}
  if(limb==0||limb>=4){float f=aO.w,w=aO.z;p.xz*=mix(1.,w,(1.-smoothstep(1.4,1.52,p.y))*smoothstep(.4,.8,p.y));
    p.x*=1.+f*(-.13*exp(-pow((p.y-1.12)/.09,2.))+.05*exp(-pow((p.y-.9)/.1,2.))-.07*smoothstep(1.25,1.4,p.y)*(1.-smoothstep(1.44,1.52,p.y)));
    p.z-=f*.032*exp(-pow((p.y-1.28)/.06,2.))*step(n.z,0.);}
  if(limb==2||limb==3){bool L=limb==2;float a=L?aA.x:aA.z,e=L?aA.y:aA.w,s=L?-1.:1.;p.x-=s*aO.w*.016;p.x+=s*(aO.z-1.)*.13*aB.y;
    turnX(p,n,vec3(0.,1.14,0.),e*aB.z);turnX(p,n,vec3(0.,1.42,0.),a*aB.y);turnZ(p,n,vec3(s*.19,1.42,0.),s*aM.w*aB.y);
    // elbows that bend far bring the hands together
    p.x-=s*.1*smoothstep(1.2,2.2,e)*aB.z;}
  if(limb>=4){bool L=limb==4;float h=L?aL.x:aL.z,k=L?aL.y:aL.w;
    if(aB.z>1.5)turnX(p,n,vec3(0.,.06,0.),-(h-k)*.75);
    turnX(p,n,vec3(0.,.48,0.),-k*min(aB.z,1.));turnX(p,n,vec3(0.,${HIP.toFixed(2)},0.),h*aB.y);}
  if(limb==1){turnX(p,n,vec3(0.,1.52,0.),-aM.z);turnY(p,n,aM.y);}
  if(limb<4)turnX(p,n,vec3(0.,${HIP.toFixed(2)},0.),-aM.x);
}`;
const posed = m => {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base?.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${BEND}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal,bent=position;shape(bent,objectNormal);')
      .replace(
        '#include <begin_vertex>',
        s.vertexShader.includes('beginnormal_vertex') && !m.isMeshDepthMaterial
          ? '#include <begin_vertex>\ntransformed=bent;'
          : 'vec3 transformed=position,bn=normal;shape(transformed,bn);',
      );
  };
  return m;
};
const skin = posed(
    patch(
      std({ roughness: 0.85 }),
      [],
      `int slot=int(vSlot+.5);C=vHue;
      if(slot==0){gR=.55;C*=1.-.12*vn(vL.xy*60.);}
      else if(slot==1){gR=.6;C*=.7+.6*vn(vec2(vL.x*190.+vL.z*150.,vL.y*14.));}
      else if(slot==2||slot==3||slot==8){C*=.86+.28*vn(vL.xy*vec2(9.,5.)+vL.z*7.)-.06*vn(vL.xy*420.);
        if(slot==2&&abs(vL.x)<.006&&vL.z<-.05&&vL.y<1.5)C*=.4;if(slot==2&&vL.y>1.49)C*=.8;}
      else if(slot==4){gR=.45;if(vL.y<.016)C=vec3(.55);}
      else if(slot==5||slot==6)gR=.15;`,
      {
        snow: false,
        head: 'varying float vSlot;varying vec3 vHue;',
        vertex: `{vSlot=mod(aB.w,16.);int k=int(vSlot+.5);vHue=k==0?hue(aC.z):k==1?hue(aC.w):k==2?hue(aC.x):k==3?hue(aC.y):k==4?vec3(.03,.025,.022):k==5?vec3(.75):k==6?vec3(.015):k==7?hue(aC.z)*vec3(.8,.42,.42):hue(aO.y);}`,
      },
    ),
  ),
  shade = posed(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
skin.customProgramCacheKey = () => 'figure';
shade.customProgramCacheKey = () => 'figure-shade';

const sets = [];
/** Room for n people, drawn in detail nearby (`fine`) or plainly. */
function set(fine, n, plain = true) {
  const g = build(fine, plain),
    I = new THREE.InstancedMesh(g, skin, n);
  for (const k of ['aL', 'aA', 'aM', 'aC', 'aO']) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, a);
  }
  I.customDepthMaterial = shade;
  I.castShadow = I.receiveShadow = true;
  I.frustumCulled = false;
  I.count = 0;
  scene.add(I);
  sets.push(I);
  return I;
}
/** Others that want to draw figures: called each time, before the picture is finished. */
export const crew = [];
const near = set(true, 48),
  // those in detail throw the shadow of the plain body
  dim = set(false, 48),
  far = set(false, 90),
  hint = set(false, 130, false),
  o = new THREE.Object3D();
near.castShadow = hint.castShadow = false;
dim.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
dim.receiveShadow = false;
unseen.add(dim);
export const figures = { detail: 20 }; // metres; the settings for quality change it
export function clearFigures() {
  near.count = far.count = dim.count = hint.count = 0;
}
/** Draws one person: feet at (x, y, z), looking along -z turned by `a`. `d`: distance to the camera. */
export function drawFigure(x, y, z, a, look, p, d, tilt = 0) {
  const I =
    d < figures.detail && near.count < near.instanceMatrix.count
      ? near
      : d < 42 && far.count < far.instanceMatrix.count
        ? far
        : hint;
  if (I.count >= I.instanceMatrix.count) return;
  if (I == near) add(dim, x, y, z, a, look, p, tilt);
  add(I, x, y, z, a, look, p, tilt);
}
function add(I, x, y, z, a, look, p, tilt) {
  const i = I.count++,
    G = I.geometry.attributes;
  o.position.set(x, y - p.drop * look.tall, z);
  o.rotation.set(0, a, tilt, 'YXZ');
  o.scale.setScalar(look.tall);
  o.updateMatrix();
  I.setMatrixAt(i, o.matrix);
  G.aL.setXYZW(i, p.hipL, p.kneeL, p.hipR, p.kneeR);
  G.aA.setXYZW(i, p.armL, p.elbowL, p.armR, p.elbowR);
  G.aM.setXYZW(i, p.lean, p.yaw, p.nod, p.spread);
  G.aC.setXYZW(i, look.coat, look.legs, look.skin, look.hair);
  G.aO.setXYZW(i, look.has, look.extra, look.wide, look.fem);
}
export function finishFigures() {
  for (const I of sets) {
    I.visible = I.count > 0;
    I.instanceMatrix.needsUpdate = true;
    for (const k of ['aL', 'aA', 'aM', 'aC', 'aO']) I.geometry.attributes[k].needsUpdate = true;
  }
}

const COATS = [
    0x1d2a44, 0x4a2326, 0x2f3b2f, 0x8a7a5c, 0x202022, 0x9c4a30, 0x4b5a6b, 0xc9a23c, 0x6d6d72, 0xb8b0a0, 0x35506b,
    0x5c6b3c, 0x7a2f45, 0xe2ddd0, 0x3a3a3e,
  ],
  PANTS = [0x1c2436, 0x2a3a5c, 0x18181a, 0x3d3a36, 0x6b6250, 0x4a5a78, 0x242424, 0x8a8272],
  SKINS = [0xe6b596, 0xf0c6aa, 0xd9a27c, 0xb87a52, 0x8a5636, 0x5e3a26, 0xeebd9f, 0xc68f68],
  HAIRS = [0x2a1b12, 0x5c3d24, 0xa88048, 0x14110f, 0x8e8a86, 0xc9a86a, 0x6e2f18, 0x3a2a1e, 0xd6d2cc],
  EXTRAS = [0xa8322a, 0x24405e, 0xd8b23a, 0x2f5a46, 0x20201f, 0xd9d2c0, 0x7a4a6b, 0x8a4a28];
/** Someone who has never been there before. */
export function someone(rnd = Math.random) {
  const pick = l => l[Math.floor(rnd() * l.length)],
    fem = rnd() < 0.5 ? 1 : 0,
    top = rnd(),
    bits = [];
  if (fem) bits.push(top < 0.5 ? HAS.long : top < 0.72 ? HAS.bun : top < 0.86 ? HAS.short : HAS.long);
  else if (top < 0.72) bits.push(HAS.short);
  else if (top < 0.82) bits.push(HAS.cap, HAS.short);
  else if (top < 0.92) bits.push(HAS.hat);
  if (fem && top > 0.86) bits.push(HAS.hat);
  if (!fem && rnd() < 0.3) bits.push(HAS.beard);
  if (rnd() < 0.24) bits.push(HAS.glasses);
  if (rnd() < 0.2) bits.push(HAS.scarf);
  const bag = rnd();
  if (bag < 0.2) bits.push(HAS.backpack);
  else if (bag < 0.38) bits.push(HAS.bag);
  const cloth = rnd();
  if (cloth < 0.3) bits.push(HAS.coat);
  else if (fem && cloth < 0.52) bits.push(HAS.skirt);
  return {
    has: bits.reduce((a, b) => a | (1 << b), 0),
    coat: pick(COATS),
    legs: pick(PANTS),
    skin: pick(SKINS),
    hair: pick(HAIRS),
    extra: pick(EXTRAS),
    wide: 0.93 + rnd() * 0.22,
    tall: (fem ? 0.94 : 1.01) + rnd() * 0.09,
    fem,
  };
}
