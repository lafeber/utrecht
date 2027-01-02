// The colours of walls. What street photos showed of a building counts; a building that nobody photographed gets the
// colour of one nearby from the same time, so a street still looks like its part of the town.
import { hash } from '../../src/world/worker/random.js';

/** Buildings of one period look alike: old town, the first ring of streets, between the wars, after it, and now. */
const SINCE = [0, 1850, 1900, 1920, 1945, 1965, 1990, 2010];
export const period = year => SINCE.findLastIndex(y => year >= y);

export class Walls {
  /** @param list [building, x, y (RD, m), year, r, g, b (linear, 0..255), plaster] */
  constructor(list) {
    this.own = new Map();
    this.times = SINCE.map(() => []);
    for (const [pand, x, y, year, r, g, b, plaster] of list) {
      const q = { x, y, year, wall: [r, g, b].map(v => v / 255), plaster: !!plaster };
      this.own.set(pand, q);
      this.times[period(year)].push(q);
    }
  }

  /** What the wall of a building is like, or null when nobody knows anything about its time. */
  of(pand, x, y, year, seed) {
    const own = this.own.get(pand);
    if (own) return { ...own, seen: true };
    const all = this.times[period(year)].map(q => ({ q, d: Math.hypot(q.x - x, q.y - y) }));
    if (!all.length) return null;
    // a row built in one go is of one brick
    if (year > 1850) {
      const row = all.filter(o => o.q.year == year && o.d < 45);
      if (row.length) return { ...row.reduce((a, b) => (b.d < a.d ? b : a)).q, seen: false };
    }
    all.sort((a, b) => a.d - b.d);
    const near = all.slice(0, 24).filter((o, i) => i < 6 || o.d < 350),
      weights = near.map(o => 1 / (40 + o.d)),
      // neighbours of one year, in one part of a street, take the same
      luck =
        year > 1850 ? hash(year * 3.7 + Math.round(x / 60) * 17.3 + Math.round(y / 60) * 5.9) : hash(seed * 571 + 3),
      total = weights.reduce((a, b) => a + b, 0);
    let left = luck * total;
    const pick = near.find((o, i) => (left -= weights[i]) <= 0) ?? near[0];
    return { ...pick.q, seen: false };
  }
}
