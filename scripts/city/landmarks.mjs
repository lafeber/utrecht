// Details on buildings that deserve better than the blocks 3DBAG has for them. The Domtoren is in domtoren.mjs.
export const DOMKERK = '0344100000069167';
const STONE = [0.5, 0.46, 0.38];

/**
 * Pinnacles on the buttresses of a Gothic church, and flying buttresses from there to the wall behind.
 * walls: [ring, normal] of the narrow outer faces; roof(x, z): how high the building is at a spot.
 */
export function gothic(T, faces, roof) {
  const done = [];
  for (const { ring, n } of faces) {
    const xs = ring.map(p => p[0]),
      zs = ring.map(p => p[2]),
      top = Math.max(...ring.map(p => p[1])),
      low = Math.min(...ring.map(p => p[1])),
      w = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    if (w < 0.7 || w > 2.7 || top - low < 7) continue;
    const m = [
      (Math.max(...xs) + Math.min(...xs)) / 2 - n[0] * 0.55,
      top,
      (Math.max(...zs) + Math.min(...zs)) / 2 - n[2] * 0.55,
    ];
    if (done.some(d => Math.hypot(d[0] - m[0], d[2] - m[2]) < 2)) continue;
    // sideways there must be air on both sides: a buttress, not a jog in the wall
    const t = [-n[2], 0, n[0]];
    if ([-1, 1].some(k => (roof(m[0] + t[0] * k * (w / 2 + 0.9), m[2] + t[2] * k * (w / 2 + 0.9)) ?? -99) > top - 3))
      continue;
    done.push(m);
    const e = Math.min(0.42, w * 0.32),
      box = (h, k, H) => T.box([m[0] - k, h, m[2] - k], [2 * k, 0, 0], [0, H, 0], [0, 0, 2 * k], STONE);
    box(top - 0.2, e, 1.7);
    const tip = [m[0], top + 4.6, m[2]],
      b = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([i, j]) => [m[0] + i * e * 1.2, top + 1.5, m[2] + j * e * 1.2]);
    b.forEach((p, i) =>
      T.face(
        [p, b[(i + 1) % 4], tip],
        STONE.map(v => v * 0.85),
      ),
    );
    for (let d = 2.5; d < 10; d += 0.5) {
      const h = roof(m[0] - n[0] * d, m[2] - n[2] * d);
      if (h == null || h < top + 5) continue;
      // two flyers, bent like a quarter of an arch
      for (const rise of [Math.min(h - top - 1, 5), Math.min(h - top - 0.6, 10)].filter(
        (v, i, a) => !i || v > a[0] + 2.5,
      )) {
        let p = null;
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * 1.35,
            q = [
              m[0] - n[0] * d * (i / 6),
              top - 0.6 + (rise * Math.sin(a)) / Math.sin(1.35),
              m[2] - n[2] * d * (i / 6),
            ];
          if (p) T.bar(p, q, 0.42, 0.6, STONE);
          p = q;
        }
      }
      break;
    }
  }
}
