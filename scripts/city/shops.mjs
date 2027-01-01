// Which shop is in which building, and where its board goes on the facade. The shops are from OpenStreetMap; see scripts/shops.mjs.

const inside = ([x, y], r) => {
    let odd = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > y != r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0])
        odd = !odd;
    return odd;
  },
  /** How far p is from the piece of line a-b, and how far along it. */
  reach = ([x, y], a, b) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = dx * dx + dy * dy || 1e-9,
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
    return [Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y), t * Math.sqrt(l)];
  };

/**
 * Gives every shop to the building it lies in, or else the nearest one within 7 m. places: [name, kind, what, x, y];
 * buildings: lists of [outer ring, ...holes]. Returns a list of places for every building.
 */
export function settle(places, buildings) {
  const out = buildings.map(() => []);
  for (const s of places) {
    let best = null,
      least = 7;
    buildings.forEach((rings, k) => {
      for (const [r] of rings) {
        if (!r || r.length < 3) continue;
        const d = inside([s.x, s.y], r)
          ? 0
          : Math.min(...r.map((p, i) => reach([s.x, s.y], p, r[(i + 1) % r.length])[0]));
        if (d < least) ((least = d), (best = k));
      }
    });
    if (best != null) out[best].push(s);
  }
  return out;
}

/** What a building full of shops is for: 1 shops, 2 places to eat or drink, 3 something else; undefined if it has none. */
export function useOf(shops) {
  const n = k => shops.filter(s => s.kind == k).length;
  if (!shops.length) return undefined;
  return n(1) + n(2) ? (n(1) >= n(2) ? 1 : 2) : 3;
}

/**
 * Puts the shops of a building on its fronts: each on the nearest one, unless it lies deep inside (a shop in a mall).
 * fronts: { W, u0, at(u) }. Returns for every front a list of { ...shop, from, to }, in metres along it.
 */
export function boards(shops, fronts) {
  const out = fronts.map(() => []),
    deep = shops.length > 10 ? 7 : 15;
  for (const s of shops) {
    let best = null,
      least = deep;
    fronts.forEach((g, k) => {
      if (g.W < 2.4) return;
      const a = g.at(g.u0),
        b = g.at(g.u0 + g.W),
        [d, u] = reach([s.x, s.y], [a[0], -a[1]], [b[0], -b[1]]);
      if (d < least) ((least = d), (best = [k, u]));
    });
    if (best) out[best[0]].push({ ...s, u: best[1] });
  }
  return out.map((list, k) => spread(list, fronts[k].W));
}

/** Divides a front of W metres between its shops, about where each of them is. */
export function spread(list, W) {
  const room = Math.max(1, Math.floor(W / 2.2));
  list = list.slice(0, room).sort((a, b) => a.u - b.u);
  const n = list.length,
    even = W / n;
  let cut = list.map((s, i) => (i ? (s.u + list[i - 1].u) / 2 : 0)).concat(W);
  if (cut.some((c, i) => i && c - cut[i - 1] < 2.2)) cut = list.map((_, i) => i * even).concat(W);
  return list.map((s, i) => {
    const a = cut[i],
      b = cut[i + 1],
      w = Math.min(b - a, 8),
      m = Math.max(a + w / 2, Math.min(b - w / 2, s.u));
    return { ...s, from: m - w / 2, to: m + w / 2 };
  });
}
