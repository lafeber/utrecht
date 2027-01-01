// How a body holds itself, as angles in radians. Knows nothing of the scene, so it can be tested.
// Legs and arms swing forward with a positive angle; knees and elbows only bend one way.
export const HIP = 0.92,
  THIGH = 0.44,
  SHIN = 0.44,
  ARM = 0.28,
  FORE = 0.3,
  SHOULDER = 1.42;
export const pose = () => ({
  hipL: 0,
  kneeL: 0,
  hipR: 0,
  kneeR: 0,
  armL: 0,
  elbowL: 0,
  armR: 0,
  elbowR: 0,
  lean: 0,
  yaw: 0,
  nod: 0,
  spread: 0.1,
  drop: 0, // how far the hips sink
});
const TAU = Math.PI * 2,
  hump = (x, mid, width) => {
    const d = ((((x - mid) % TAU) + TAU * 1.5) % TAU) - Math.PI;
    return Math.exp(-((d / width) ** 2));
  };
/** How far below the hip the sole of a leg is. */
export const reach = (hip, knee) => THIGH * Math.cos(hip) + SHIN * Math.cos(hip - knee);
/**
 * Walking or running at `speed` m/s; `t` counts the steps in radians, 2 pi for a left and a right one.
 * The leg swings through with a bent knee and lands with a straight one; the arms go the other way.
 */
export function walk(p, t, speed) {
  const run = Math.max(0, Math.min(1, (speed - 2.2) / 2.5)),
    A = Math.min(0.62, 0.16 + speed * 0.19) + run * 0.1,
    leg = q => [
      A * Math.cos(q) + 0.05 + run * 0.18,
      0.06 + 0.16 * hump(q, 0.75, 0.55) + (0.85 + run * 0.7) * Math.min(1, speed) * hump(q, 4.45, 0.85) + run * 0.25,
    ],
    arm = A * (0.85 + run * 0.5);
  [p.hipL, p.kneeL] = leg(t);
  [p.hipR, p.kneeR] = leg(t + Math.PI);
  p.armL = -arm * Math.cos(t) * 0.9 + 0.02;
  p.armR = arm * Math.cos(t) * 0.9 + 0.02;
  p.elbowL = 0.22 + run * 1.1 + 0.25 * Math.max(0, -Math.cos(t)) * A * 2;
  p.elbowR = 0.22 + run * 1.1 + 0.25 * Math.max(0, Math.cos(t)) * A * 2;
  p.lean = 0.03 + run * 0.12;
  p.spread = 0.1;
  p.drop = THIGH + SHIN - Math.max(reach(p.hipL, p.kneeL), reach(p.hipR, p.kneeR)) - run * 0.05 * Math.abs(Math.sin(t));
  return p;
}
export function stand(p, t) {
  p.hipL = 0.05;
  p.kneeL = 0.06 + 0.05 * Math.max(0, Math.sin(t * 0.4));
  p.hipR = 0.02;
  p.kneeR = 0.06;
  p.armL = 0.06 + Math.sin(t * 0.7) * 0.03;
  p.armR = 0.06 - Math.sin(t * 0.6) * 0.03;
  p.elbowL = p.elbowR = 0.25;
  p.lean = 0.02 + Math.sin(t * 0.5) * 0.012;
  p.spread = 0.12;
  p.drop = THIGH + SHIN - Math.max(reach(p.hipL, p.kneeL), reach(p.hipR, p.kneeR));
  return p;
}
/** On a seat of `h` metres high. */
export function sit(p, t, h = 0.46) {
  p.hipL = 1.5 + Math.sin(t * 0.2) * 0.03;
  p.hipR = 1.46;
  p.kneeL = 1.48;
  p.kneeR = 1.5 + Math.sin(t * 0.3) * 0.08;
  p.armL = 0.55;
  p.armR = 0.5 + 0.35 * Math.max(0, Math.sin(t * 0.37)) ** 8;
  p.elbowL = 1;
  p.elbowR = 1.05 + 0.95 * Math.max(0, Math.sin(t * 0.37)) ** 8; // a sip, now and then
  p.lean = -0.06 + Math.sin(t * 0.45) * 0.03;
  p.spread = 0.14;
  p.drop = HIP - h - 0.1;
  return p;
}
/** Two bones that reach for a point: dy down and dz forward from the joint. Returns both angles. */
export function bend(a, b, down, ahead, knee) {
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, Math.hypot(down, ahead))),
    to = Math.atan2(ahead, down),
    inner = Math.acos((a * a + d * d - b * b) / (2 * a * d)),
    fold = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
  return knee ? [to + inner, fold] : [to - inner, fold];
}
/** On a bicycle; `t` is the angle of the pedals. Sizes as in bicycle.js. */
export const SADDLE = { y: 1.02, z: 0.2 },
  CRANK = { y: 0.3, z: 0.06, r: 0.17 },
  GRIP = { y: 1.1, z: -0.1 };
export function ride(p, t) {
  const leg = q =>
    bend(
      THIGH,
      SHIN,
      SADDLE.y - (CRANK.y + Math.cos(q) * CRANK.r + 0.06),
      SADDLE.z - (CRANK.z - Math.sin(q) * CRANK.r) + 0.02,
      true,
    );
  [p.hipL, p.kneeL] = leg(t);
  [p.hipR, p.kneeR] = leg(t + Math.PI);
  p.lean = 0.1;
  const y = SADDLE.y + (SHOULDER - HIP) * Math.cos(p.lean),
    z = SADDLE.z - (SHOULDER - HIP) * Math.sin(p.lean),
    [a, e] = bend(ARM, FORE, y - GRIP.y, z - GRIP.z, false);
  // the arms hang from a back that leans
  p.armL = p.armR = a - p.lean;
  p.elbowL = p.elbowR = e;
  p.spread = 0.16;
  p.drop = HIP - SADDLE.y;
  return p;
}
/** A phone at the ear, or held in front of the eyes. */
export function phone(p, look) {
  p.armR = look ? 0.55 : 0.75;
  p.elbowR = look ? 1.55 : 2.35;
  p.nod = look ? 0.45 : 0.05;
  return p;
}
/** Hands to the face: what happens there? 0 to 1. */
export function gasp(p, k) {
  const m = (a, b) => a + (b - a) * k;
  p.armL = m(p.armL, 1);
  p.armR = m(p.armR, 1);
  p.elbowL = m(p.elbowL, 2);
  p.elbowR = m(p.elbowR, 2);
  return p;
}
