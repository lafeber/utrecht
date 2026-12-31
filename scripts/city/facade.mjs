// 3DBAG draws a canal house up to the wharf, as its cellar belongs to it, and often lets the roof run on over the
// street. Here such a house is cut off along the street, where its facade really stands.

/** The line between a house and the part to cut off, as { nx, ny, d }: x * nx + y * ny > d is off. Null if it is no line. */
export function cutLine(keep, drop, edge) {
  if (edge.length < 4 || !keep.length) return null;
  const mean = ps => ps.reduce((a, p) => [a[0] + p[0] / ps.length, a[1] + p[1] / ps.length], [0, 0]),
    [mx, my] = mean(edge);
  let xx = 0,
    xy = 0,
    yy = 0;
  for (const [x, y] of edge) {
    xx += (x - mx) ** 2;
    xy += (x - mx) * (y - my);
    yy += (y - my) ** 2;
  }
  const a = Math.atan2(2 * xy, xx - yy) / 2;
  let nx = -Math.sin(a),
    ny = Math.cos(a);
  const [ox, oy] = mean(drop);
  if ((ox - mx) * nx + (oy - my) * ny < 0) [nx, ny] = [-nx, -ny];
  const off = ([x, y]) => (x - mx) * nx + (y - my) * ny;
  if (edge.some(p => Math.abs(off(p)) > 1.3)) return null;
  // a line runs on for ever: it must not cut off another wing
  if (keep.filter(p => off(p) > 1).length > keep.length * 0.03) return null;
  return { nx, ny, d: mx * nx + my * ny };
}

/** Cuts a ring of points [x, height, -y] along the line. The crossings, if any, are added to `cuts`. */
export function clip(ring, { nx, ny, d }, cuts) {
  const off = p => p[0] * nx - p[2] * ny - d,
    out = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = off(p),
      b = off(q);
    if (a <= 0) out.push(p);
    if (a <= 0 != b <= 0) {
      const t = a / (a - b),
        c = [0, 1, 2].map(k => p[k] + (q[k] - p[k]) * t);
      out.push(c);
      cuts?.push(c);
    }
  });
  return out.length > 2 ? out : null;
}

/** The facade below the cut edges of a roof, as rings that face the street. */
export function facade(cuts, { nx, ny }, base) {
  const at = p => p[0] * -ny - p[2] * nx,
    s = [...cuts].sort((a, b) => at(a) - at(b)),
    out = [];
  for (let i = 0; i + 1 < s.length; i += 2) {
    const [a, b] = [s[i], s[i + 1]],
      y = base(a[0], -a[2]),
      z = base(b[0], -b[2]);
    if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.05 || a[1] < y + 0.3 || b[1] < z + 0.3) continue;
    out.push([
      [a[0], y, a[2]],
      [a[0], a[1], a[2]],
      [b[0], b[1], b[2]],
      [b[0], z, b[2]],
    ]);
  }
  return out;
}
