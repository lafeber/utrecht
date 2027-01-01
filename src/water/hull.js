// How a boat lies and sails: water lifts it at ten points of its hull, so it rolls, pitches and lists by itself.
// Knows nothing of the map or the scene, so it can be tested. The bow points along (sin a, cos a); s runs to port.
const G = 9.8,
  P = (half, wide) => [
    [half * 0.92, 0],
    [half * 0.62, wide * 0.7],
    [half * 0.62, -wide * 0.7],
    [half * 0.2, wide],
    [half * 0.2, -wide],
    [-half * 0.25, wide],
    [-half * 0.25, -wide],
    [-half * 0.66, wide * 0.8],
    [-half * 0.66, -wide * 0.8],
    [-half * 0.95, 0],
  ];
/**
 * mass kg; half the length and width; draft: depth at rest; side: height of the hull above the keel; high: how far the
 * weight is above the water; push N; drag along (linear and squared) and across; turn: what steering does; stand: the
 * crew's weight times how far they can lean out.
 */
export const BOATS = {
  canoe: {
    mass: 108,
    half: 2.35,
    wide: 0.37,
    draft: 0.13,
    side: 0.36,
    high: 0.25,
    push: 190,
    drag: [9, 17],
    across: 190,
    yaw: 55,
    turn: 95,
    slow: 75,
    crew: 76,
    lean: 0.3,
    eye: 1.02,
    seat: -0.45,
    top: 1.9,
  },
  pedalo: {
    mass: 320,
    half: 1.4,
    wide: 0.72,
    draft: 0.2,
    side: 0.55,
    high: 0.3,
    push: 230,
    drag: [45, 75],
    across: 420,
    yaw: 190,
    turn: 150,
    slow: 260,
    crew: 76,
    lean: 0.3,
    eye: 1.25,
    seat: -0.15,
    top: 1.4,
  },
  sloop: {
    mass: 880,
    half: 2.7,
    wide: 0.92,
    draft: 0.3,
    side: 0.85,
    high: 0.2,
    push: 620,
    drag: [38, 92],
    across: 1500,
    yaw: 1900,
    turn: 900,
    slow: 2300,
    crew: 76,
    lean: 0.5,
    eye: 1.5,
    seat: -1.95,
    top: 2.4,
  },
};
for (const b of Object.values(BOATS)) b.points = P(b.half, b.wide);
export const hull = (kind, x, z, a, y) => ({
  kind,
  x,
  y,
  z,
  a,
  p: 0,
  r: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  va: 0,
  vp: 0,
  vr: 0,
  over: false,
});
/**
 * One step of dt seconds (at most 1/60). water(x, z): height of the surface; push: -1 to 1 along; side: N m of turning
 * from a paddle; rudder: -1 to 1, to port; lean: -1 to 1, to port.
 */
export function sailStep(b, water, { push = 0, side = 0, rudder = 0, lean = 0 }, dt) {
  const S = BOATS[b.kind],
    sn = Math.sin(b.a),
    cs = Math.cos(b.a),
    k = (S.mass * G) / (S.draft * S.points.length);
  let F = -S.mass * G,
    Tp = 0,
    Tr = 0,
    bow = 0,
    port = 0;
  for (const [f, s] of S.points) {
    const h = water(b.x + sn * f + cs * s, b.z + cs * f - sn * s),
      up = b.y + f * Math.sin(b.p) + s * Math.sin(b.r),
      deep = Math.min(S.side, Math.max(0, h - up + S.draft)),
      v = b.vy + f * b.vp + s * b.vr,
      lift = k * deep - (deep > 0 ? k * 0.16 * v : 0);
    F += lift;
    Tp += lift * f;
    Tr += lift * s;
    bow += h * f;
    port += h * s;
  }
  // weight above the water wants to fall over; the crew leans against it, or goes along
  Tr += S.mass * G * S.high * Math.sin(b.r) - S.crew * G * S.lean * lean * Math.cos(b.r);
  const Ip = S.mass * S.half * S.half * 0.3,
    Ir = S.mass * (S.wide * S.wide * 0.5 + 0.05);
  b.vy += (F / S.mass) * dt;
  b.vp += (Tp / Ip) * dt;
  b.vr += (Tr / Ir) * dt;
  b.vp *= Math.exp(-0.6 * dt);
  b.vr *= Math.exp(-0.7 * dt);
  b.y += b.vy * dt;
  b.p = Math.max(-0.6, Math.min(0.6, b.p + b.vp * dt));
  b.r += b.vr * dt;
  // along and across: a hull slips forward and hardly sideways
  let u = b.vx * sn + b.vz * cs,
    w = b.vx * cs - b.vz * sn;
  const n = S.points.length,
    slopeF = bow / n / (S.half * S.half * 0.45),
    slopeS = port / n / (S.wide * S.wide * 0.6 + 0.01);
  u += ((push * S.push - S.drag[0] * u - S.drag[1] * u * Math.abs(u)) / S.mass - slopeF * G * 0.25) * dt;
  w += -slopeS * G * 0.12 * dt;
  w *= Math.exp(((-S.across * (1 + 2 * Math.abs(w))) / S.mass) * dt);
  // a rudder only works in water that flows past it
  b.va += ((side + rudder * S.turn * Math.max(-1, Math.min(1, u)) - S.slow * b.va * (1 + Math.abs(b.va))) / S.yaw) * dt;
  // leaning into a turn, or being thrown out of it
  b.vr -= (b.va * u * 0.35 * dt) / (S.wide + 0.2);
  b.a += b.va * dt;
  b.vx = u * sn + w * cs;
  b.vz = u * cs - w * sn;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  if (Math.abs(b.r) > 1.05) b.over = true;
  return u;
}
/** Points around the hull that may touch a quay, as [along, to port]. */
export const rim = kind => {
  const { half, wide } = BOATS[kind];
  return [
    [half, 0],
    [half * 0.75, wide * 0.6],
    [half * 0.75, -wide * 0.6],
    [half * 0.35, wide],
    [half * 0.35, -wide],
    [-half * 0.2, wide],
    [-half * 0.2, -wide],
    [-half * 0.7, wide * 0.9],
    [-half * 0.7, -wide * 0.9],
    [-half, 0],
  ];
};
/**
 * Keeps a boat in the water. wet(x, z) says whether there is room. Returns the speed of the hardest knock, 0 without one.
 */
export function bounce(b, wet) {
  const S = BOATS[b.kind],
    sn = Math.sin(b.a),
    cs = Math.cos(b.a);
  let hard = 0;
  for (const [f, s] of rim(b.kind)) {
    const rx = sn * f + cs * s,
      rz = cs * f - sn * s;
    if (wet(b.x + rx, b.z + rz)) continue;
    // away from what is hit: towards where there is water
    let nx = 0,
      nz = 0;
    for (let i = 0; i < 8; i++) {
      const c = Math.cos(i * 0.785),
        d = Math.sin(i * 0.785);
      if (wet(b.x + rx + c * 0.55, b.z + rz + d * 0.55)) ((nx += c), (nz += d));
    }
    if (!nx && !nz) ((nx = -rx), (nz = -rz));
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    b.x += nx * 0.03;
    b.z += nz * 0.03;
    const arm = rz * nx - rx * nz, // how much a knock here turns the boat
      v = b.vx * nx + b.vz * nz + b.va * arm;
    if (v >= 0) continue;
    hard = Math.max(hard, -v);
    const j = (-1.35 * v) / (1 / S.mass + (arm * arm) / S.yaw);
    b.vx += (j * nx) / S.mass;
    b.vz += (j * nz) / S.mass;
    b.va += (j * arm) / S.yaw;
    // the knock is above the keel: it heels
    b.vr += ((nx * cs - nz * sn) * j * 0.12) / (S.mass * (S.wide * S.wide * 0.5 + 0.05));
  }
  return hard;
}
