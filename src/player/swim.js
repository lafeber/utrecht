// How a body moves in water. Knows nothing of the map, so it can be tested.
export const TALL = 1.75,
  EYES = 1.68;
const G = 9.8,
  FLOAT = 0.9; // part of the body that is below water when it lies still
/**
 * One step of dt seconds (at most 1/60).
 * b: { y (feet), vx, vy, vz }; surface: height of the water here; bed: height of the bottom.
 * wish: { x, z, up } the direction in which someone swims, each up to 1; fast: swims hard.
 * Returns how much of the body is under water, 0 to 1.
 */
export function swimStep(b, surface, bed, wish, fast, dt) {
  const s = Math.max(0, Math.min(1, (surface - b.y) / TALL)),
    speed = Math.hypot(b.vx, b.vz),
    k = Math.exp(-(1.3 * speed + 0.5) * s * dt), // water resists with the square of the speed
    push = fast ? 5.4 : 3;
  b.vx = b.vx * k + wish.x * push * s * dt;
  b.vz = b.vz * k + wish.z * push * s * dt;
  // lifted by the water that the body pushes aside
  b.vy += (G * (s / FLOAT - 1) + wish.up * (wish.up > 0 ? 5 : 5.5) * s) * dt;
  b.vy *= Math.exp(-(0.85 * Math.abs(b.vy) + 1.1) * s * dt);
  b.y += b.vy * dt;
  if (b.y < bed) {
    b.y = bed;
    b.vy = Math.max(0, b.vy);
  }
  return s;
}
