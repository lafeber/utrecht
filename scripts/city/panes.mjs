// The windows of fronts. What street photos showed of a front counts; others take after a front nearby from the same time.
import { hash } from '../../src/world/worker/random.js';
import { period } from './walls.mjs';

export class Panes {
  /** @param list [building, x, y (the middle of the front; RD, m), year, layout] */
  constructor(list) {
    this.own = new Map();
    this.times = new Map();
    for (const [pand, x, y, year, seen] of list) {
      const q = { pand, x, y, seen, year };
      if (!this.own.has(pand)) this.own.set(pand, []);
      this.own.get(pand).push(q);
      if (seen.floors < 2) continue;
      const t = period(q.year);
      if (!this.times.has(t)) this.times.set(t, []);
      this.times.get(t).push(q);
    }
  }

  /** What is known about the front of a building with its middle at (x, y), W wide and H high: for layout() in src/world/layout.js. */
  of(pand, x, y, W, H, year, seed) {
    const own = this.own.get(pand)?.find(q => Math.hypot(q.x - x, q.y - y) < 1.5);
    if (own) return own.seen;
    if (H < 5) return null;
    const all = (this.times.get(period(year)) ?? []).map(q => ({ q, d: Math.hypot(q.x - x, q.y - y) }));
    if (all.length < 4) return null;
    all.sort((a, b) => a.d - b.d);
    // houses of one row have the same windows
    const twin = year > 1850 && all.find(o => o.q.year == year && o.d < 60);
    const near = all.slice(0, 10),
      pick = twin ? twin.q : near[Math.floor(hash(seed * 733 + 5) * near.length)].q,
      { hx, hy, cy, gfh, bw, off, count } = pick.seen,
      wide = (pick.wide ??= count * bw + 2 * off);
    if (twin && Math.abs(wide - W) < 0.6) return fitted(pick.seen, W, H);
    const n = Math.max(1, Math.round((W - 0.3) / Math.max(bw, hx * 2 + 0.3)));
    return fitted({ hx, hy, cy, gfh, count: n, bw: (W - 0.3) / n, off: 0.15 }, W, H);
  }
}

/** The same windows in a front of another height: as many storeys as fit. */
function fitted(s, W, H) {
  const up = Math.max(1, Math.round((H - s.gfh) / Math.max(2.6, s.hy * 2 + 0.9))),
    gfh = Math.min(s.gfh, H - up * 2.35),
    bw = Math.min(s.bw, W / s.count);
  if (gfh < 2.5) return null;
  return {
    count: s.count,
    bw,
    off: Math.max(0, Math.min(s.off, W - bw * s.count)),
    floors: up + 1,
    gfh,
    hx: Math.min(s.hx, bw / 2 - 0.08),
    hy: s.hy,
    ...(s.door != null && { door: s.door }),
  };
}
