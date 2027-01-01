// The player's own body: hands on the handlebar, legs that pedal, and everything else when seen from behind.
import * as THREE from 'three';
import { game } from '../state.js';
import { camera } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import { bicycle } from '../props/bicycle.js';
import { crew, drawFigure, HAS } from '../life/figure.js';
import { herd } from '../life/moving.js';
import { ARM, bend, FORE, gasp, pose, ride, SADDLE, sit, stand, walk } from '../life/pose.js';
import { BOATS } from '../water/hull.js';
import { my } from '../water/boats.js';
import { own, rest } from './bike.js';
import { eye, P, view } from './player.js';
import { SIT } from './ride.js';

const bike = herd(bicycle(true), 1),
  o = new THREE.Object3D(),
  p = pose(),
  has = (1 << HAS.short) | (1 << HAS.scarf),
  look = {
    has,
    coat: 0x24405e,
    legs: 0x23262e,
    skin: 0xe6b596,
    hair: 0x5c3d24,
    extra: 0xa8322a,
    wide: 1.02,
    tall: 1,
    fem: 0,
  },
  blind = { ...look, has: has | (1 << 15) },
  limbs = { ...look, has: has | (3 << 14) }, // from the saddle one sees arms and legs
  M = new THREE.Matrix4(),
  v = new THREE.Vector3();
crew.push(dt => {
  bike.clear();
  const me = view.third ? look : blind,
    on = game.mode == 'play' || game.mode == 'land';
  p.yaw = p.nod = 0;
  if (on && P.bike) {
    const t = own.tilt + (P.v < 0.4 ? 0.07 : 0) + own.fall * 1.3,
      y = P.y + own.shake * 0.5;
    o.position.set(P.x, y, P.z);
    o.rotation.set(0, P.yaw, t, 'YXZ');
    o.scale.setScalar(1);
    o.updateMatrix();
    bike.put(o.matrix, { spin: own.spin, turn: P.steer * 0.32 + own.tilt * 0.35, paint: 0x1a1a1a, extra: 1 });
    ride(p, own.pedal);
    if (Math.abs(P.v) < 0.4) {
      p.hipL = 0.1;
      p.kneeL = 0.1;
    }
    p.armL += P.steer * 0.1;
    p.armR -= P.steer * 0.1;
    if (own.fall) gasp(p, Math.min(1, own.fall * 2));
    const s = Math.sin(P.yaw),
      c = Math.cos(P.yaw);
    drawFigure(P.x + s * SADDLE.z, y, P.z + c * SADDLE.z, P.yaw, view.third ? look : limbs, p, 0, t);
  } else {
    const r = rest(dt);
    if (r && Math.hypot(r.x - camera.position.x, r.z - camera.position.z) < 120) {
      o.position.set(r.x, r.y, r.z);
      o.rotation.set(0, r.a, r.tilt, 'YXZ');
      o.scale.setScalar(1);
      o.updateMatrix();
      bike.put(o.matrix, { spin: own.spin, turn: 0.35, paint: 0x1a1a1a, extra: 1 });
    }
    if (on) body(me);
  }
  bike.finish();
});
function body(me) {
  const s = Math.sin(P.yaw),
    c = Math.cos(P.yaw);
  if (P.ride) {
    if (!view.third) return;
    if (P.ride.sit) sit(p, U.time.value, 0.46);
    else stand(p, U.time.value);
    return drawFigure(P.x, P.y + (P.ride.sit ? SIT : 0), P.z, P.ride.sit ? P.ride.face : P.yaw, me, p, 0);
  }
  if (my.boat) {
    const b = my.boat,
      S = BOATS[b.kind];
    M.compose(
      v.set(b.x, b.y, b.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-b.p, b.a, b.r, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    );
    sit(p, 0, S.eye - 0.72 - my.low * 0.6);
    p.lean = 0.05 + my.low * 0.7;
    if (b.kind == 'canoe') {
      // both hands on the paddle, the body goes with the stroke
      p.hipL = p.hipR = 1.42;
      p.kneeL = p.kneeR = 0.35;
      p.lean = 0.12 + (my.lunge ?? 0) * 0.2;
      // one hand on top of the paddle, the other halfway down; both measured from the shoulder
      const hold = ([down, ahead]) => {
          const [a, e] = bend(ARM, FORE, down, ahead, false);
          return [a + p.lean, e];
        },
        top = hold(my.grips?.[0] ?? [0.3, 0.35]),
        mid = hold(my.grips?.[1] ?? [0.45, 0.35]);
      [p.armR, p.elbowR, p.armL, p.elbowL] = my.hand > 0 ? [...top, ...mid] : [...mid, ...top];
      p.spread = 0.04;
    } else if (b.kind == 'pedalo') {
      p.hipL = 1.35 + Math.sin(my.stroke) * 0.22;
      p.hipR = 1.35 - Math.sin(my.stroke) * 0.22;
      p.kneeL = 0.75 + Math.sin(my.stroke) * 0.4;
      p.kneeR = 0.75 - Math.sin(my.stroke) * 0.4;
      p.armL = 0.3;
      p.armR = 0.8;
      p.elbowL = 0.9;
    } else {
      p.armL = p.armR = 0.95 + my.go.rudder * 0.12;
      p.elbowL = 0.75 - my.go.rudder * 0.2;
      p.elbowR = 0.75 + my.go.rudder * 0.2;
    }
    v.set(b.kind == 'pedalo' ? 0.36 : b.kind == 'sloop' ? 0.3 : 0, 0, S.seat - 0.1).applyMatrix4(M);
    drawFigure(v.x, v.y, v.z, b.a + Math.PI, me, p, 0, -b.r);
  } else if (P.swim) {
    // breaststroke: reach, pull, and a kick of the legs
    const t = P.bob % 6.2832,
      pull = Math.max(0, Math.sin(t)),
      kick = Math.max(0, Math.sin(t - 1.4));
    stand(p, 0);
    p.lean = Math.hypot(P.vx, P.vz) > 0.35 ? 1.25 : 0.35;
    p.armL = p.armR = 2.75 - pull * 1.3;
    p.elbowL = p.elbowR = 0.15 + pull * 0.9;
    p.spread = 0.1 + pull * 0.75;
    p.hipL = p.hipR = 0.05 + kick * 0.8;
    p.kneeL = p.kneeR = 0.1 + kick * 1.3;
    p.nod = -p.lean * 0.7;
    p.drop = 0;
    const up = 0.72 * Math.cos(p.lean),
      fwd = 0.72 * Math.sin(p.lean) + 0.1;
    drawFigure(eye.x + s * fwd, eye.y - up - 0.92 - 0.06, eye.z + c * fwd, P.yaw, me, p, 0);
  } else {
    const speed = Math.hypot(P.vx, P.vz);
    speed > 0.3 && !P.air ? walk(p, P.bob * 0.95, speed) : stand(p, U.time.value);
    if (P.air) ((p.armL = p.armR = 1.1), (p.hipL = 0.7), (p.kneeL = 0.9), (p.drop = 0));
    const back = view.third ? 0 : 0.17;
    drawFigure(P.x + s * back, P.y, P.z + c * back, P.yaw, me, p, 0);
  }
}
