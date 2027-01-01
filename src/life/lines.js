// Where a bus, a tram or a train is, from its line and the timetable. Without the scene, so it can be tested.
let id = 0;
/** Unpacks a line: points and stops in RD metres, lengths along it, and the times at which one leaves, in seconds. */
export function measure(l, from, names = []) {
  const pts = [],
    sum = [0],
    box = [1e9, 1e9, -1e9, -1e9];
  for (let i = 0; i < l.line.length; i += 2) pts.push([l.line[i] + from[0], l.line[i + 1] + from[1]]);
  for (const [x, y] of pts) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  for (let i = 1; i < pts.length; i++)
    sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = sum.at(-1),
    /** Point and direction at d metres along the line; beyond an end it goes straight on. */
    at = d => {
      let i = 1,
        hi = pts.length - 1;
      while (i < hi) {
        const m = (i + hi) >> 1;
        if (sum[m] < d) i = m + 1;
        else hi = m;
      }
      const a = pts[i - 1],
        b = pts[i],
        n = sum[i] - sum[i - 1] || 1,
        t = (d - sum[i - 1]) / n,
        ux = (b[0] - a[0]) / n,
        uy = (b[1] - a[1]) / n;
      return [a[0] + ux * t * n, a[1] + uy * t * n, ux, uy];
    },
    /** The piece of line within `reach` metres of a point. */
    near = (x, y, reach) => {
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1],
          n = sum[i] - sum[i - 1];
        if (n < 0.01 || Math.hypot(x - ax, y - ay) > n + reach) continue;
        const ux = (pts[i][0] - ax) / n,
          uy = (pts[i][1] - ay) / n,
          f = (x - ax) * ux + (y - ay) * uy,
          d = (y - ay) * ux - (x - ax) * uy;
        if (f > -0.5 && f < n + 0.5 && Math.abs(d) < reach) return { d, ux, uy };
      }
      return null;
    },
    stops = [],
    halts = [];
  for (let i = 0; i < l.stops.length; i += 2) {
    // the nearest place on the line, no further back than the last stop
    const x = l.stops[i] + from[0],
      y = l.stops[i + 1] + from[1];
    let best = 1e9,
      d = 0;
    for (let k = stops.at(-1) ?? 0; k <= length; k += 4) {
      const p = at(k),
        q = Math.hypot(p[0] - x, p[1] - y);
      if (q < best - 0.5) ((best = q), (d = k));
    }
    if (best < 60) {
      stops.push(d);
      halts.push(names[l.names?.[i / 2]] ?? '');
    }
  }
  let t = 0;
  const times = l.at.map(v => (t += v) * 60);
  return { id: id++, name: l.name, to: l.to, type: l.type, box, length, at, near, stops, halts, times };
}
/** How long a ride takes up to d metres: driving, and waiting at each stop before it. */
const duration = (l, speed, dwell) => l.length / speed + l.stops.length * dwell;
/** The departures that are under way at `now` (seconds since midnight). */
export function runs(l, now, speed, dwell) {
  const D = duration(l, speed, dwell) + 400;
  return l.times.filter(t => now >= t - 1 && now < t + D);
}
/**
 * Where a ride is t seconds after it left, or null when it is over: { d: metres along the line, v: speed, stop: the number
 * of the stop it is at or on its way to, wait: how long it will stand there still }.
 */
export function along(l, t, speed, dwell) {
  if (t < 0) return null;
  let d = 0,
    left = t;
  for (const [stop, s] of [...l.stops, l.length].entries()) {
    const need = (s - d) / speed;
    if (left < need) {
      // it pulls up and slows down smoothly between two stops
      const q = left / need,
        ramp = Math.min(0.45, 9 / Math.max(need, 1)),
        e = q < ramp ? (q * q) / (2 * ramp) : q > 1 - ramp ? 1 - ramp - ((1 - q) * (1 - q)) / (2 * ramp) : q - ramp / 2,
        k = 1 / (1 - ramp);
      return { d: d + (s - d) * Math.min(1, e * k), v: speed * Math.min(1, q / ramp, (1 - q) / ramp), stop, wait: 0 };
    }
    left -= need;
    d = s;
    if (s == l.length) return null;
    if (left < dwell) return { d, v: 0, stop, wait: dwell - left };
    left -= dwell;
  }
  return null;
}
