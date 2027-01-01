// Sixty things to find: cats that sit along the walls, and what once fell into the canal.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEPTH } from '../config.js';
import { focus, game, origin } from '../state.js';
import { ding, meow } from '../audio.js';
import { camera, scene } from '../render/engine.js';
import { patch, std } from '../render/materials/patch.js';
import { toast } from '../ui/toast.js';
import { tr } from '../ui/lang.js';
import { level, waterAt } from '../water/index.js';
import { floor } from '../world/tiles.js';
import { box, cyl, tint, tube } from './geometry.js';
import places from '../finds.json';

const M = mergeGeometries,
  egg = (x, y, z, a, b, c, hex, tilt = 0) =>
    tint(new THREE.SphereGeometry(1, 12, 9).scale(a, b, c).rotateX(tilt).translate(x, y, z), hex),
  W = 0xffffff,
  cat = M([
    egg(0, 0.15, 0.03, 0.075, 0.15, 0.1, W, 0.25),
    egg(0, 0.07, 0.06, 0.1, 0.08, 0.115, W),
    egg(0, 0.325, -0.045, 0.062, 0.056, 0.058, W),
    egg(0, 0.305, -0.095, 0.026, 0.02, 0.02, 0xe8ded0),
    egg(0, 0.314, -0.113, 0.006, 0.005, 0.005, 0xc07a6a),
    ...[-1, 1].flatMap(s => [
      tint(new THREE.ConeGeometry(0.022, 0.05, 4).rotateZ(s * -0.2).translate(s * 0.037, 0.39, -0.035), W),
      egg(s * 0.024, 0.335, -0.095, 0.011, 0.012, 0.008, 0xb8c832),
      egg(s * 0.024, 0.335, -0.102, 0.004, 0.01, 0.004, 0x050505),
      tube([s * 0.04, 0.19, -0.05], [s * 0.038, 0.015, -0.085], 0.019, W),
      egg(s * 0.038, 0.014, -0.1, 0.021, 0.014, 0.03, 0xe8ded0),
    ]),
    tint(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [0, 0.04, 0.14],
            [0.1, 0.02, 0.13],
            [0.15, 0.02, 0.02],
            [0.11, 0.03, -0.08],
          ].map(v => new THREE.Vector3(...v)),
        ),
        14,
        0.016,
        7,
      ),
      W,
    ),
  ]),
  GOLD = 0xd8a93a,
  ring = (r, t, x, y, z, hex) =>
    tint(new THREE.TorusGeometry(r, t, 7, 22).rotateX(Math.PI / 2).translate(x, y, z), hex),
  sunk = [
    // a crown, a teapot, a key, an anchor, a street sign, a radio
    M([
      ring(0.13, 0.02, 0, 0.03, 0, GOLD),
      cyl(0.13, 0.125, 0.07, GOLD, 0, 0.06, 0, 16),
      ...[0, 1, 2, 3, 4, 5].map(i =>
        tint(
          new THREE.ConeGeometry(0.03, 0.11, 6).translate(Math.cos(i * 1.047) * 0.12, 0.14, Math.sin(i * 1.047) * 0.12),
          GOLD,
        ),
      ),
      ...[0, 2, 4].map(i =>
        egg(Math.cos(i * 1.047 + 0.5) * 0.13, 0.06, Math.sin(i * 1.047 + 0.5) * 0.13, 0.018, 0.018, 0.018, 0xa8202c),
      ),
    ]),
    M([
      egg(0, 0.11, 0, 0.13, 0.1, 0.13, 0x3a6ea8),
      cyl(0.05, 0.06, 0.02, 0xe8e4da, 0, 0.21, 0, 12),
      egg(0, 0.235, 0, 0.018, 0.018, 0.018, GOLD),
      tube([0, 0.09, -0.11], [0, 0.18, -0.23], 0.018, 0x3a6ea8),
      tint(
        new THREE.TorusGeometry(0.06, 0.013, 6, 14, 3.6)
          .rotateZ(-1.9)
          .rotateY(Math.PI / 2)
          .translate(0, 0.12, 0.14),
        0x3a6ea8,
      ),
    ]),
    M([
      ring(0.07, 0.016, 0, 0.02, -0.16, GOLD),
      tube([0, 0.02, -0.09], [0, 0.02, 0.2], 0.014, GOLD),
      box(0.07, 0.02, 0.025, GOLD, 0.04, 0.02, 0.17),
      box(0.05, 0.02, 0.025, GOLD, 0.03, 0.02, 0.11),
    ]),
    M([
      tube([0, 0.05, -0.3], [0, 0.05, 0.25], 0.025, 0x54483c),
      tube([-0.14, 0.05, -0.2], [0.14, 0.05, -0.2], 0.018, 0x54483c),
      ring(0.05, 0.012, 0, 0.05, -0.34, 0x54483c),
      tint(new THREE.TorusGeometry(0.2, 0.025, 6, 16, Math.PI).rotateX(Math.PI / 2).translate(0, 0.05, 0.08), 0x54483c),
    ]),
    M([
      box(0.62, 0.02, 0.2, 0x0b4ea2, 0, 0.06, 0),
      box(0.58, 0.004, 0.16, 0xffffff, 0, 0.071, 0),
      box(0.56, 0.006, 0.14, 0x0b4ea2, 0, 0.072, 0),
      ...[-0.2, -0.1, 0.0, 0.1, 0.2].map(x => box(0.05, 0.004, 0.07, 0xffffff, x, 0.077, 0)),
    ]),
    M([
      box(0.34, 0.2, 0.1, 0xb0402c, 0, 0.11, 0),
      cyl(0.06, 0.06, 0.02, 0x1a1a1a, -0.08, 0.11, -0.05, 14),
      box(0.12, 0.05, 0.01, 0xe8e4da, 0.08, 0.15, -0.052),
      egg(0.05, 0.07, -0.05, 0.015, 0.015, 0.012, GOLD),
      egg(0.11, 0.07, -0.05, 0.015, 0.015, 0.012, GOLD),
      tube([0.13, 0.2, 0], [0.24, 0.5, 0], 0.005, 0xb9bcbc),
    ]),
  ],
  glow = patch(std({ vertexColors: true, roughness: 0.35 }), [], 'gE+=C*(.35+.35*sin(uTime*2.2));', { wet: true });
const FUR = [0xd98b3a, 0x2a2622, 0x8d8a86, 0xe8e2d6, 0x6b4a30, 0x4a4844],
  pool = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(
      cat,
      patch(std({ vertexColors: true }), [], 'C*=.8+.4*vn(vL.xy*26.)*step(.25,C.r);', { snow: false }),
    );
    m.castShadow = m.receiveShadow = true;
    m.visible = false;
    scene.add(m);
    return m;
  }),
  deep = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(sunk[0], glow);
    m.visible = false;
    scene.add(m);
    return m;
  });
export const all = Object.entries(places).flatMap(([kind, l]) =>
  l.map(([x, y], i) => ({ id: `${kind}${i}`, kind, x, y, i, done: false })),
);
try {
  const was = new Set(JSON.parse(localStorage.utrechtFinds ?? '[]'));
  for (const f of all) f.done = was.has(f.id);
} catch {}
export const score = kind => all.filter(f => f.kind == kind && f.done).length;
let t = 0,
  near = [],
  tMeow = 2;
export function updateFinds(dt, P) {
  if ((t -= dt) < 0) {
    t = 0.5;
    near = all
      .map(f => ({ f, x: f.x - origin.x, z: origin.y - f.y }))
      .filter(q => Math.hypot(q.x - focus.x, q.z - focus.z) < 60);
    for (const [list, kind] of [
      [pool, 'cat'],
      [deep, 'canal'],
    ]) {
      const here = near
        .filter(q => q.f.kind == kind)
        .sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z));
      list.forEach((m, i) => {
        const q = here[i],
          bed = q && waterAt(q.x, q.z);
        m.visible = !!q && floor(q.x, q.z).c != -1 && (kind == 'cat' || (bed != null && level != null));
        if (!m.visible) return;
        if (kind == 'cat') {
          m.position.set(q.x, floor(q.x, q.z).h, q.z);
          m.material.color.setHex(FUR[q.f.i % 6]);
          // with its back to the wall
          let a = 0;
          for (let k = 0; k < 8; k++)
            if (floor(q.x + Math.sin(k * 0.785) * 0.8, q.z + Math.cos(k * 0.785) * 0.8).c == 9) a = k * 0.785;
          m.rotation.y = a;
        } else {
          m.geometry = sunk[q.f.i % sunk.length];
          m.visible = !q.f.done;
          m.position.set(q.x, bed - DEPTH + 0.1, q.z);
          m.rotation.set(0.12, q.f.i, 0.15);
        }
      });
    }
  }
  if (game.mode != 'play') return;
  tMeow -= dt;
  for (const q of near) {
    const f = q.f,
      d = Math.hypot(q.x - P.x, q.z - P.z);
    if (f.done) continue;
    if (f.kind == 'cat') {
      if (d < 20 && tMeow < 0) {
        tMeow = 5 + Math.random() * 5;
        meow(q);
      }
      if (d > 2.3 || P.swim) continue;
    } else if (d > 1.5 || !P.swim || P.y > level - DEPTH + 0.75) continue;
    f.done = true;
    t = 0;
    const n = score(f.kind),
      of = all.filter(g => g.kind == f.kind).length;
    toast(
      tr(f.kind == 'cat' ? 'A cat' : 'From the bottom'),
      `${n} / ${of} ${tr(f.kind == 'cat' ? 'cats' : 'from the canal')}`,
      4500,
    );
    f.kind == 'cat' ? meow(null) : (ding(880, 0, 0.1), ding(1320, 0.12, 0.1));
    try {
      localStorage.utrechtFinds = JSON.stringify(all.filter(g => g.done).map(g => g.id));
    } catch {}
  }
  // a cat follows you with its eyes
  for (const m of pool)
    if (m.visible) {
      const a = Math.atan2(-(camera.position.x - m.position.x), -(camera.position.z - m.position.z)),
        d = Math.atan2(Math.sin(a - m.rotation.y), Math.cos(a - m.rotation.y));
      if (Math.hypot(camera.position.x - m.position.x, camera.position.z - m.position.z) < 9)
        m.rotation.y += d * Math.min(1, dt * 2);
    }
}
