import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { touch } from './dom.js';
import { rnd } from './math.js';
import { focus, game } from './state.js';
import { scene } from './render/engine.js';
import { mats } from './render/materials/index.js';
import { box, cyl, tint, tube } from './props/geometry.js';
import { bikeGeo } from './props/models.js';
import { cls, floor } from './world/tiles.js';
import { P } from './player/player.js';
// Walkers on footpaths, cyclists on roads and cycleways.
const NP = touch ? 24 : 54,
  NC = touch ? 10 : 20,
  npcs = [],
  tmp = new THREE.Object3D(),
  tM = new THREE.Matrix4();
const person = mergeGeometries([
  cyl(0.17, 0.23, 0.66, 0xffffff, 0, 1.16, 0, 9),
  cyl(0.23, 0.21, 0.16, 0xffffff, 0, 0.84, 0, 9),
  tube([-0.24, 1.42, 0], [-0.27, 0.88, 0.03], 0.05, 0xffffff),
  tube([0.24, 1.42, 0], [0.27, 0.88, 0.03], 0.05, 0xffffff),
]);
const headG = mergeGeometries([
    tint(new THREE.SphereGeometry(0.115, 10, 8).scale(0.9, 1.12, 1).translate(0, 1.66, 0), 0xffffff),
  ]),
  hairG = tint(new THREE.SphereGeometry(0.128, 10, 7, 0, 6.3, 0, 1.7).translate(0, 1.69, 0.02), 0xffffff),
  legG = mergeGeometries([
    cyl(0.075, 0.055, 0.82, 0x24262e, 0, -0.41),
    box(0.09, 0.07, 0.24, 0x15120f, 0, -0.82, -0.05),
  ]);
const IM = (g, n) => {
  const m = new THREE.InstancedMesh(g, mats.prop, n);
  m.castShadow = true;
  m.frustumCulled = false;
  scene.add(m);
  return m;
};
const nBody = IM(person, NP + NC),
  nHead = IM(headG, NP + NC),
  nHair = IM(hairG, NP + NC),
  nLeg = IM(legG, (NP + NC) * 2),
  nBike = IM(bikeGeo, NC);
for (let i = 0; i < NP + NC; i++) {
  const c = new THREE.Color(),
    coats = [0x1d2a44, 0x5b2b2b, 0x2f3b2f, 0x8a7a5c, 0x262626, 0xa8452e, 0x4b5a6b, 0xd0b04a, 0x6d6d72];
  nBody.setColorAt(i, c.set(coats[i % 9]));
  nHead.setColorAt(i, c.set([0xe8b999, 0xc68c64, 0x8a5a3c, 0xf0c8ac, 0x5c3a26][i % 5]));
  nHair.setColorAt(i, c.set([0x2a1b12, 0x6b4a2a, 0xb08a4a, 0x111111, 0x8c8c8c][(i * 3) % 5]));
  npcs.push({ x: 1e9, y: 0, z: 0, a: 0, s: 0, t: rnd(9), bike: i >= NP });
}
// may walk there, and it is no more than a step up or down
const level = (n, x, z) => okC(n.bike, cls(x, z)) && Math.abs(floor(x, z).h - n.y) < 0.6;
const okC = (b, c) => (b ? c == 5 || c == 6 || c == 10 : c == 4 || c == 10);
export function people(dt) {
  npcs.forEach((n, i) => {
    if (Math.hypot(n.x - focus.x, n.z - focus.z) > 95) {
      n.on = false;
      for (let q = 0; q < 5; q++) {
        const a = rnd(6.283),
          r = rnd(85, 18),
          x = focus.x + Math.cos(a) * r,
          z = focus.z + Math.sin(a) * r;
        if (okC(n.bike, cls(x, z))) {
          n.x = x;
          n.z = z;
          n.y = floor(x, z).h;
          n.a = rnd(6.283);
          n.s = n.bike ? rnd(5, 3.4) : rnd(1.6, 0.9);
          n.on = true;
          break;
        }
      }
    }
    if (n.on) {
      const look = n.bike ? 2.6 : 0.9,
        ahead = a =>
          level(n, n.x - Math.sin(a) * look, n.z - Math.cos(a) * look) &&
          level(n, n.x - Math.sin(a) * look * 0.5, n.z - Math.cos(a) * look * 0.5);
      let near = Math.hypot(n.x - P.x, n.z - P.z) < 1.3 && game.mode == 'play';
      if (!ahead(n.a)) {
        let best = null;
        for (let q = 1; q < 13; q++) {
          const s = (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 0.26 * (i % 2 ? 1 : -1);
          if (ahead(n.a + s)) {
            best = s;
            break;
          }
        }
        n.a += best == null ? Math.PI * 0.8 : best * Math.min(1, dt * 9);
      } else n.a += Math.sin(n.t * 0.3 + i) * dt * 0.12;
      const v = near ? 0 : n.s,
        x = n.x - Math.sin(n.a) * v * dt,
        z = n.z - Math.cos(n.a) * v * dt;
      if (level(n, x, z)) {
        n.x = x;
        n.z = z;
        n.y += (floor(x, z).h - n.y) * Math.min(1, dt * 12);
        n.t += dt * v * (n.bike ? 1.6 : 4.6);
      }
    }
    const sc = n.on ? 0.94 + ((i * 7) % 10) * 0.012 : 0,
      lift = n.bike ? 0.1 : Math.abs(Math.sin(n.t)) * 0.025;
    tmp.rotation.set(0, n.a, 0, 'YXZ');
    // someone who is not there: no size, under the street. Never far away: that can round to a huge triangle.
    const px = n.on ? n.x : focus.x,
      pz = n.on ? n.z : focus.z,
      py = n.on ? n.y : -60;
    tmp.scale.setScalar(sc);
    tmp.position.set(px, py + lift, pz);
    if (n.bike) {
      tmp.position.x += Math.sin(n.a) * 0.2;
      tmp.position.z += Math.cos(n.a) * 0.2;
    }
    tmp.updateMatrix();
    nBody.setMatrixAt(i, tmp.matrix);
    nHead.setMatrixAt(i, tmp.matrix);
    nHair.setMatrixAt(i, tmp.matrix);
    for (let l = 0; l < 2; l++) {
      const sd = l ? 1 : -1,
        sw = Math.sin(n.t) * sd;
      tM.makeRotationX(n.bike ? 0.55 + sw * 0.3 : sw * 0.5).setPosition(sd * 0.09, 0.84, 0);
      tM.premultiply(tmp.matrix);
      nLeg.setMatrixAt(i * 2 + l, tM);
    }
    if (n.bike) {
      tmp.position.set(px, py, pz);
      tmp.updateMatrix();
      nBike.setMatrixAt(i - NP, tmp.matrix);
    }
  });
  for (const m of [nBody, nHead, nHair, nLeg, nBike]) m.instanceMatrix.needsUpdate = true;
}
/** Sends everyone far away, so they come back around the new spot. */
export function resetPeople() {
  npcs.forEach(n => {
    n.x = 1e9;
  });
}
