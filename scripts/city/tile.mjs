// Builds one finished tile: ground that follows the terrain, wharves, quay walls, vaulted bridges, buildings, props.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import earcut from 'earcut';
import { BASE, DEPTH, RES, T } from '../../src/config.js';
import { hash, strHash } from '../../src/world/worker/random.js';
import { bareKind, greenKind, roadKind, vergeKind } from '../../src/world/worker/surfaces.js';
import { brick, finishWalls, newell, styleOf, surface } from '../../src/world/worker/buildings.js';
import { inPoly } from '../../src/world/worker/polygons.js';
import { pack } from '../../src/world/format.js';
import { cell, distance, HOLE, N, sample, scan } from './grid.mjs';
import { drape, edges } from './mesh.mjs';
import { clip, cutLine, facade } from './facade.mjs';
import { furnish } from './street.mjs';
import { roofColour } from './photo.mjs';
import { DOM, LOOKS, MILL } from '../../src/world/landmarks.js';
import { DOM_DARK, DOM_FAR, domtoren, saucer } from './domtoren.mjs';
import { DOMKERK, gothic } from './landmarks.mjs';
import { boards, settle, useOf } from './shops.mjs';
import { build as station, roofOf } from './station.mjs';
import { gather, terrain } from './terrain.mjs';
import { dress, roofs, Trim } from './trim.mjs';

const H = T / 2,
  STONE = 12; // ground kind of copings
const BED = DEPTH + 0.2; // how far quays go down below the water
const WALL = { quay: 0, cellar: 1, brick: 2, bridge: 3, vault: 4, fence: 5, passage: 6 };

/** The 20th, 50th and 80th in a hundred. */
const spread = v => {
  v = v.filter(h => h != HOLE).sort((a, b) => a - b);
  return [0.2, 0.5, 0.8].map(q => v[Math.floor(v.length * q)] ?? 0);
};
/** Kind and year of planting of the trees of the city, per square of 20 m; see scripts/life.mjs. */
const planted = new Map();
for (const [x, y, kind, year] of JSON.parse(
  gunzipSync(readFileSync(new URL('../data/trees.json.gz', import.meta.url))),
)) {
  const k = `${Math.floor(x / 200)},${Math.floor(y / 200)}`;
  if (!planted.has(k)) planted.set(k, []);
  planted.get(k).push([x / 10 + 677 * 200, y / 10 + 2272 * 200, kind, year]);
}
/** The tree of the city that stands nearest to a tree in the BGT, if they are the same. */
function species(x, y) {
  const i = Math.floor((x - 677 * 200) / 20),
    j = Math.floor((y - 2272 * 200) / 20);
  let best = null,
    d = 3.5;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (const t of planted.get(`${i + a},${j + b}`) ?? []) {
        const q = Math.hypot(t[0] - x, t[1] - y);
        if (q < d) ((d = q), (best = t));
      }
  return best;
}
const ARCADE = 4.5; // metres a house may reach out over the pavement; what goes on further is a cellar below the street

/** photos: see photo.mjs; uses: what buildings are for, by the number of the building; walls, panes: see walls.mjs and panes.mjs. */
export function bake(dir, tx, ty, photos = null, uses = null, shops = null, walls = null, panes = null) {
  const g = gather(dir, tx, ty);
  if (!g.own) return null;
  const t = terrain(g),
    { L, level, at } = t;
  // --- what lies where: the lowest layer (code, height) and, on bridges, a second one above it
  const wells = new Uint8Array(N * N); // stairs in the station
  for (const f of t.station?.stairs ?? []) scan(f.rings, i => (wells[i] = 1));
  const code = new Uint8Array(N * N),
    height = new Float32Array(N * N).fill(HOLE),
    top = new Uint8Array(N * N),
    topH = new Float32Array(N * N).fill(HOLE),
    deck = new Uint8Array(N * N);
  const put = (f, c) => scan(f.rings, i => ((code[i] = c), (height[i] = t.fields[f.level][i])));
  const raise = (f, c) =>
    scan(f.rings, i => {
      if (f.level == 'high') {
        // a floor above the street, with holes where the stairs go down
        if (!wells[i]) ((top[i] = c), (topH[i] = t.fields.high[i]));
        return;
      }
      const h = t.fields[f.level][i];
      if (deck[i] || (height[i] != HOLE && h - height[i] > 1.2)) {
        top[i] = c;
        topH[i] = h;
      } else {
        code[i] = c;
        height[i] = h;
      }
    });
  const parts = []; // [feature, ground kind, code]
  const take = (name, fn) => {
    for (const f of L(name)) {
      const [k, c] = fn(f.p);
      parts.push([f, k, c]);
      // stairs of the station come later: they may lead over a road
      if (f.lev <= 0 && !(t.station && f.level == 'stair')) put(f, c);
    }
  };
  for (const f of L('waterdeel')) if (f.lev <= 0) scan(f.rings, i => ((code[i] = 1), (height[i] = level)));
  take('ondersteunendwaterdeel', () => [4, 2]);
  take('begroeidterreindeel', greenKind);
  take('onbegroeidterreindeel', bareKind);
  take('ondersteunendwegdeel', vergeKind);
  take('wegdeel', roadKind);
  for (const f of L('kunstwerkdeel_vlak')) if (f.level == 'wall' || f.p.type == 'steiger') take2(f);
  for (const f of L('scheiding_vlak')) if (f.p.type == 'kademuur') take2(f);
  function take2(f) {
    f.level ??= 'street';
    parts.push([f, f.p.type == 'steiger' ? 10 : STONE, 4]);
    if (f.lev <= 0 || f.p.type == 'steiger') put(f, 4);
  }
  for (const f of L('kunstwerkdeel_vlak'))
    if (f.platform != null) {
      parts.push([f, 3, 4]);
      put(f, 4);
    }
  for (const f of L('wegdeel')) {
    if (f.level != 'stair') continue;
    if (!t.station) put(f, 4);
    else
      scan(f.rings, i => {
        // high enough to pass below: then the street, or the platform, goes on there
        const h = t.fields.stair[i],
          low = height[i] == HOLE ? t.fields.street[i] : height[i];
        if (h - low > 2.6) ((top[i] = 4), (topH[i] = h), (code[i] ||= 7), (height[i] = low));
        else ((code[i] = 4), (height[i] = h));
      });
  }
  // bridges: the BGT cuts the canal there, so put the water back
  const decks = L('overbruggingsdeel').filter(f => f.p.type_overbruggingsdeel == 'dek' && f.level == 'deck');
  for (const f of L('overbruggingsdeel')) if (f.level == 'low') (parts.push([f, 10, 4]), put(f, 4));
  const underDeck = f => {
    let open = 0,
      all = 0;
    scan(f.rings, i => {
      all++;
      if (t.wet[i] < 14) open++;
    });
    return open > all * 0.5;
  };
  for (const f of decks) {
    f.over = underDeck(f);
    if (f.over)
      scan(f.rings, i => {
        deck[i] = 1;
        if (code[i] == 0 || height[i] > level + 2) {
          code[i] = 1;
          height[i] = level;
        }
      });
  }
  for (const f of decks) {
    parts.push([f, 10, 10]);
    raise(f, 10);
  }
  for (const [f, , c] of parts) if (f.lev > 0 && f.level != 'low' && !decks.includes(f)) raise(f, c);
  const highest = i => (topH[i] != HOLE ? topH[i] : height[i] != HOLE ? height[i] : t.fields.street[i]);
  const spot = (x, n) => {
    const i = cell(x, n);
    return i < 0 ? { c: 0, h: 0 } : { c: top[i] || code[i], h: highest(i) };
  };

  // --- buildings: footprints first
  const feet = [];
  const foot = new Uint8Array(N * N);
  const seen = new Set(),
    roof = new Float32Array(N * N).fill(HOLE);
  const own = g.own.bag.map(({ f, tf }) => {
    const V = f.vertices.map(p => [0, 1, 2].map(k => p[k] * tf.scale[k] + tf.translate[k]));
    for (const v of V) {
      v[0] -= g.cx;
      v[1] -= g.cy;
      v[2] -= BASE;
    }
    const root = Object.values(f.CityObjects).find(o => o.type == 'Building') ?? Object.values(f.CityObjects)[0],
      flat = (root.geometry ?? []).find(q => String(q.lod) == '0'),
      rings = flat ? flat.boundaries.map(s => s.map(r => r.map(i => V[i]))) : [];
    // what the register calls a building there is the box around a flight of stairs
    let all = 0,
      onStairs = 0;
    if (t.station) for (const r of rings) scan(r, i => (all++, (onStairs += wells[i])));
    const gone = onStairs > all * 0.4 && all > 0;
    if (gone) return { f, V, root, rings: [], gone };
    for (const r of rings) scan(r, i => (foot[i] = 1));
    feet.push(rings);
    // how high the building reaches above each spot
    for (const o of Object.values(f.CityObjects)) {
      const q = (o.geometry ?? []).find(q => String(q.lod) == '2.2');
      if (!q || q.type != 'Solid' || !q.semantics) continue;
      q.boundaries.forEach((sh, si) =>
        sh.forEach((face, fi) => {
          if (q.semantics.surfaces[q.semantics.values[si][fi]]?.type != 'RoofSurface') return;
          const z = Math.max(...face[0].map(i => V[i][2]));
          scan(
            face.map(r => r.map(i => V[i])),
            i => (roof[i] = Math.max(roof[i], z)),
          );
        }),
      );
    }
    return { f, V, root, rings };
  });
  // The cellars of the canal houses run on below the street, out to the wharf. The BGT knows where that street is; the
  // height of the building there says nothing, as it is often that of a tree. When a building only reaches a
  // few metres over a street, or the AHN could not see the ground there, the house is above: an arcade.
  const covered = distance(i => g.dtm[i] != HOLE),
    street = new Uint8Array(N * N);
  for (const f of [
    ...L('wegdeel'),
    ...L('begroeidterreindeel'),
    ...L('ondersteunendwegdeel'),
    ...L('scheiding_vlak'),
    ...L('kunstwerkdeel_vlak'),
  ])
    scan(f.rings, i => (street[i] = t.wet[i] < 16 && covered[i] < 1 ? 1 : 0));
  for (const house of own) {
    const { rings } = house,
      cells = [];
    house.lines = [];
    for (const r of rings) scan(r, i => cells.push(i));
    const todo = new Set(cells.filter(i => street[i]));
    if (!todo.size) continue;
    // walk out from the house, ring by ring, to see how far each part reaches
    const depth = new Map();
    let edge = cells.filter(i => !street[i]);
    for (let d = 0.5; edge.length; d += 0.5) {
      const next = [];
      for (const i of edge)
        for (const j of [i - 1, i + 1, i - N, i + N])
          if (todo.has(j) && !depth.has(j)) {
            depth.set(j, d);
            next.push(j);
          }
      edge = next;
    }
    while (todo.size) {
      const part = [todo.values().next().value];
      todo.delete(part[0]);
      let far = 0;
      for (let k = 0; k < part.length; k++) {
        far = Math.max(far, depth.get(part[k]) ?? Infinity);
        for (const j of [part[k] - 1, part[k] + 1, part[k] - N, part[k] + N])
          if (todo.has(j)) {
            todo.delete(j);
            part.push(j);
          }
      }
      if (far <= 1.5) continue;
      const y = part.reduce((a, i) => a + t.fields.street[i] / part.length, 0),
        clear = () => part.forEach(i => (foot[i] = 0));
      if (spread(part.map(i => g.dsm[i]))[0] > y + 2.5) {
        // the AHN sees something up there too: a real overhang if it is not too deep, else trees above a cellar
        if (far > ARCADE) clear();
        continue;
      }
      if (spread(part.map(i => roof[i]))[1] < y + 2.5) {
        clear();
        continue;
      }
      const spot = i => [((i % N) + 0.5) / 2 - N / 4, N / 4 - (Math.floor(i / N) + 0.5) / 2],
        line = cutLine(
          cells.filter(i => !street[i]).map(spot),
          part.map(spot),
          part.filter(i => depth.get(i) == 0.5).map(spot),
        );
      if (line) house.lines.push(line);
      // a round front has no such line: such a house keeps its shape, and one walks below it
      if (line || far > 2 * ARCADE) clear();
    }
  }
  for (let i = 0; i < foot.length; i++)
    if (foot[i] && roof[i] != HOLE && roof[i] < t.fields.street[i] + 1.3 && t.wet[i] < 30) foot[i] = 0;
  // A road that runs on well inside a footprint is a passage, such as the one below the Domtoren.
  const roads = new Uint8Array(N * N);
  for (const f of L('wegdeel')) if (f.lev <= 0 && f.level == 'street') scan(f.rings, i => (roads[i] = 1));
  // Facades that merely lean over the pavement do not count: it has to be deep, and more than a corner.
  const deep = distance(i => !foot[i]),
    seed = new Uint8Array(N * N),
    pass = new Uint8Array(N * N);
  for (let i = 0; i < seed.length; i++)
    seed[i] = roads[i] && foot[i] && deep[i] > 1.7 && roof[i] > height[i] + 5.5 ? 1 : 0;
  for (let i = 0; i < seed.length; i++) {
    if (seed[i] != 1) continue;
    const part = [i];
    seed[i] = 2;
    for (let k = 0; k < part.length; k++)
      for (const j of [part[k] - 1, part[k] + 1, part[k] - N, part[k] + N])
        if (seed[j] == 1) {
          seed[j] = 2;
          part.push(j);
        }
    if (part.length < 40) for (const k of part) seed[k] = 3;
  }
  const byPassage = distance(i => seed[i] == 2);
  for (let i = 0; i < pass.length; i++) pass[i] = roads[i] && foot[i] && byPassage[i] < 1.9 ? 1 : 0;
  // the passage below the Domtoren is in its model: five metres wide, straight through
  const dom = [DOM.x - g.cx, DOM.y - g.cy];
  for (let i = 0; i < pass.length; i++) {
    const x = ((i % N) + 0.5) / 2 - N / 4 - dom[0],
      n = N / 4 - (Math.floor(i / N) + 0.5) / 2 - dom[1],
      a = x * Math.cos(DOM.turn) + n * Math.sin(DOM.turn),
      b = n * Math.cos(DOM.turn) - x * Math.sin(DOM.turn);
    if (Math.abs(a) > 9.9 || Math.abs(b) > 9.9) continue;
    pass[i] = 0;
    foot[i] = Math.abs(b) < 2.5 ? 0 : 1;
    if (!foot[i] && !code[i]) ((code[i] = 4), (height[i] = t.fields.street[i]));
  }
  for (let i = 0; i < foot.length; i++) if (foot[i] && !pass[i]) ((code[i] = 9), (top[i] = 0), (topH[i] = HOLE));
  const PASS = 4.4; // clear height
  // Spots the BGT leaves open, mostly on top of cellars: pave them at street height.
  const bare = new Uint8Array(N * N);
  for (let i = 0; i < code.length; i++)
    if (!code[i] && !foot[i]) {
      bare[i] = 1;
      code[i] = 7;
      height[i] = t.fields.street[i];
    }

  const byHouse = distance(i => foot[i] == 1);

  // --- triangles
  const G = { pos: [], nor: [], kind: [] },
    W = { pos: [] },
    Q = { pos: [], nor: [], uv: [], par: [] };
  const slope = (lv, x, n) => {
    const a = at(lv, x + 0.75, n) - at(lv, x - 0.75, n),
      b = at(lv, x, n + 0.75) - at(lv, x, n - 0.75),
      l = Math.hypot(a / 1.5, 1, b / 1.5);
    return Math.abs(a) > 1 || Math.abs(b) > 1 ? [0, 1, 0] : [-a / 1.5 / l, 1 / l, b / 1.5 / l];
  };
  const quad = (a, b, lo0, lo1, hi0, hi1, nx, ny, u, type, base, h, seed = 0) => {
    // from a to b, seen from the side (nx, ny) points to
    const v = (p, y, uu) => {
      Q.pos.push(p[0], y, -p[1]);
      Q.nor.push(nx, 0, -ny);
      Q.uv.push(uu, y - base);
      Q.par.push(type, h, seed);
    };
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      flip = (b[0] - a[0]) * -ny + (b[1] - a[1]) * nx < 0;
    const order = flip
      ? [
          [a, lo0, u],
          [a, hi0, u],
          [b, lo1, u + l],
          [b, lo1, u + l],
          [a, hi0, u],
          [b, hi1, u + l],
        ]
      : [
          [a, lo0, u],
          [b, lo1, u + l],
          [a, hi0, u],
          [a, hi0, u],
          [b, lo1, u + l],
          [b, hi1, u + l],
        ];
    for (const o of order) v(...o);
  };
  const shrubs = [];
  /** A floor of the station in convex pieces, without the holes for the stairs. */
  const clipStairs = f => {
    let list = [];
    drape(f.rings, 8, tri => list.push(tri.map(p => [...p])));
    for (const s of t.station.stairs) {
      const hole = s.rings[0],
        turn = hole.reduce(
          (a, p, i) => a + p[0] * hole[(i + 1) % hole.length][1] - hole[(i + 1) % hole.length][0] * p[1],
          0,
        ),
        r = turn > 0 ? hole : [...hole].reverse(),
        box = [0, 1].flatMap(k => [Math.min(...r.map(p => p[k])), Math.max(...r.map(p => p[k]))]);
      list = list.flatMap(c => {
        if (
          c.every(p => p[0] < box[0]) ||
          c.every(p => p[0] > box[1]) ||
          c.every(p => p[1] < box[2]) ||
          c.every(p => p[1] > box[3])
        )
          return [c];
        const out = [];
        let rest = c;
        r.forEach((p, i) => {
          if (rest.length < 3) return;
          const q = r[(i + 1) % r.length],
            l = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (l < 0.01) return;
          const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l],
            o = behind(rest, ...p, -n[0], -n[1]);
          if (o.length > 2) out.push(o);
          rest = behind(rest, ...p, ...n);
        });
        return out;
      });
    }
    return list;
  };
  for (const [f, k, c] of parts) {
    const lift = f.lev > 0 && !decks.includes(f) ? 0.012 : c == 10 ? -0.02 : 0,
      step = f.level == 'stair' ? 1 : 4;
    const pieces =
      f.level == 'high'
        ? fn => clipStairs(f).forEach(c => c.forEach((_, i) => i > 1 && fn([c[0], c[i - 1], c[i]])))
        : null;
    (pieces ?? (fn => drape(f.rings, step, fn)))(tri => {
      for (const p of tri) {
        G.pos.push(p[0], at(f.level, ...p) + lift, -p[1]);
        G.nor.push(...slope(f.level, ...p));
        G.kind.push(k);
      }
    });
    if (k == 5 && f.lev <= 0) {
      const xs = f.rings[0].map(p => p[0]),
        ys = f.rings[0].map(p => p[1]),
        x0 = Math.max(-H, Math.min(...xs)),
        x1 = Math.min(H, Math.max(...xs)),
        y0 = Math.max(-H, Math.min(...ys)),
        y1 = Math.min(H, Math.max(...ys));
      if (x1 > x0 && y1 > y0)
        for (let i = 0; i < Math.min(260, ((x1 - x0) * (y1 - y0)) / 2.2) && shrubs.length < 9600; i++) {
          const x = x0 + hash(i + x0) * (x1 - x0),
            n = y0 + hash(i * 1.7 + y0) * (y1 - y0);
          if (inPoly(x, n, f.rings)) shrubs.push(x, -n, 0.5 + hash(i * 3.1) * 0.7, at(f.level, x, n));
        }
    }
  }
  const wet = tri => {
    for (const p of tri) W.pos.push(p[0], level, -p[1]);
  };
  for (const f of L('waterdeel')) if (f.lev <= 0) drape(f.rings, 25, wet);
  for (const f of decks) if (f.over) drape(f.rings, 25, wet);

  const trim = new Trim(),
    ladders = [];
  // walls between levels, seen from the lower side
  const baseAt = (x, n) => {
    const i = cell(x, n);
    return i < 0 ? null : [code[i], height[i], i];
  };
  const rise = (f, lv, bottom) =>
    edges(f.rings, 1, (a, b, nx, ny, u) => {
      const mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2,
        o = baseAt(mx + nx * 0.4, my + ny * 0.4);
      if (!o || o[0] == 9 || o[1] == HOLE) return;
      const mine = lv == 'water' ? level : at(lv, mx, my),
        up = o[1] - mine;
      if (up < 0.12) return;
      const near = p => {
        const q = baseAt(p[0] + nx * 0.4, p[1] + ny * 0.4);
        return q && q[1] != HOLE && q[0] != 9 && Math.abs(q[1] - o[1]) < 0.5 ? q[1] : o[1];
      };
      const type = lv == 'water' ? WALL.quay : up > 2.1 && lv == 'low' ? WALL.cellar : WALL.brick;
      quad(a, b, mine - bottom, mine - bottom, near(a), near(b), -nx, -ny, u, type, mine, up, strHash(f.id));
      // a ladder out of the water, never further than about ten metres away
      if (
        lv == 'water' &&
        up > 0.9 &&
        up < 6 &&
        o[0] != 12 &&
        Math.abs(mx) < H &&
        Math.abs(my) < H &&
        !ladders.some((v, k) => k % 4 == 0 && Math.hypot(v - mx, -ladders[k + 1] - my) < 19)
      ) {
        const at = (s, y, d) => [mx - ny * s - nx * d, y, -(my + nx * s - ny * d)],
          iron = [0.05, 0.05, 0.048];
        for (const s of [-0.21, 0.21])
          trim.bar(at(s, level - 0.9, 0.13), at(s + 0.0001, o[1] + 0.02, 0.13), 0.04, 0.04, iron);
        for (let y = level - 0.75; y < o[1]; y += 0.3)
          trim.bar(at(-0.21, y, 0.13), at(0.21, y, 0.13), 0.03, 0.03, iron);
        for (const s of [-0.21, 0.21]) trim.bar(at(s, o[1] - 0.1, 0.13), at(s, o[1] - 0.1, -0.05), 0.04, 0.04, iron);
        ladders.push(mx, -my, 0, level);
      }
    });
  for (const f of L('waterdeel')) if (f.lev <= 0) rise(f, 'water', BED);
  for (const [f] of parts) if ((f.level == 'low' || f.level == 'stair') && f.lev <= 0) rise(f, f.level, 0.1);

  // the same seen from the upper side, just behind it: closes the chinks where polygons do not quite meet
  for (const [f] of parts)
    if (f.lev <= 0 && (f.level == 'wall' || f.level == 'street'))
      edges(f.rings, 1, (a, b, nx, ny, u) => {
        const mx = (a[0] + b[0]) / 2,
          my = (a[1] + b[1]) / 2,
          o = baseAt(mx + nx * 0.4, my + ny * 0.4);
        if (!o || o[0] == 9 || o[1] == HOLE || t.wet[o[2]] > 20) return;
        const S = at(f.level, mx, my);
        if (S - o[1] < 0.8) return;
        const back = p => [p[0] - nx * 0.05, p[1] - ny * 0.05];
        quad(back(a), back(b), o[1] - 1.3, o[1] - 1.3, S, S, nx, ny, u, WALL.brick, o[1], S - o[1], 0.1);
      });

  // --- bridges: sides, abutments and a vault
  const shore = distance(i => !(code[i] == 1 || (height[i] != HOLE && height[i] < level + 1.6 && code[i] != 9)));
  for (const f of decks.filter(f => f.over)) {
    const ds = [];
    scan(f.rings, i => ds.push(shore[i]));
    ds.sort((a, b) => a - b);
    const half = Math.max(1.5, Math.min(14, ds[Math.floor(ds.length * 0.96)] ?? 3));
    const under = (x, n) => {
      const crown = at('deck', x, n) - 0.55,
        foot0 = Math.min(level + 1.1, crown - 0.3),
        d = Math.min(1, sample(shore, x, n) / half);
      return foot0 + (crown - foot0) * Math.sqrt(1 - (1 - d) ** 2);
    };
    edges(f.rings, 0.5, (a, b, nx, ny, u) => {
      const mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2,
        out = baseAt(mx + nx * 0.4, my + ny * 0.4),
        ins = baseAt(mx - nx * 0.4, my - ny * 0.4),
        S = at('deck', mx, my);
      if (!out || !ins) return;
      if (S - out[1] > 1.5 && out[0] != 9)
        quad(
          a,
          b,
          under(...a),
          under(...b),
          at('deck', ...a) + 0.02,
          at('deck', ...b) + 0.02,
          nx,
          ny,
          u,
          WALL.bridge,
          level,
          S - level,
          strHash(f.id),
        );
      else if (S - ins[1] > 1.5) quad(a, b, level - BED, level - BED, S, S, -nx, -ny, u, WALL.quay, level, S - level);
    });
    drape(f.rings, 1, tri => {
      const m = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3],
        i = cell(...m);
      if (i < 0 || !(code[i] == 1 || height[i] < level + 1.6)) return;
      for (const p of [tri[0], tri[2], tri[1]]) {
        const e = 0.3,
          y = under(...p),
          a = (under(p[0] + e, p[1]) - under(p[0] - e, p[1])) / (2 * e),
          b = (under(p[0], p[1] + e) - under(p[0], p[1] - e)) / (2 * e),
          l = Math.hypot(a, 1, b);
        Q.pos.push(p[0], y, -p[1]);
        Q.nor.push(a / l, -1 / l, -b / l);
        Q.uv.push(p[0], p[1]);
        Q.par.push(WALL.vault, 1, 0);
      }
    });
  }
  // wharves that go on below a bridge need a front towards the water
  for (const [f] of parts)
    if (f.level == 'low')
      edges(f.rings, 1, (a, b, nx, ny, u) => {
        const o = baseAt((a[0] + b[0]) / 2 + nx * 0.4, (a[1] + b[1]) / 2 + ny * 0.4);
        if (o && o[0] == 1 && deck[o[2]])
          quad(a, b, level - BED, level - BED, at('low', ...a), at('low', ...b), nx, ny, u, WALL.quay, level, 1);
      });

  // --- garden walls and railings
  const blockAt = (x, n) => {
    const i = cell(x, n);
    if (i < 0) return;
    if (top[i]) top[i] = 9 + 3;
    else if (code[i] != 1 && code[i] != 9) code[i] = 9 + 3;
  };
  for (const f of L('scheiding_vlak')) {
    if (f.p.type != 'muur') continue;
    const hs = [];
    let s = 0,
      k = 0;
    scan(f.rings, i => {
      if (g.dsm[i] != HOLE) hs.push(g.dsm[i] - highest(i));
      s += highest(i);
      k++;
    });
    if (!k) continue;
    hs.sort((a, b) => a - b);
    const h = Math.max(0.5, Math.min(3.2, hs[Math.floor(hs.length * 0.6)] ?? 1.2)),
      y = s / k;
    if (Math.abs(h) > 3.1 && f.lev > 0) continue;
    drape(f.rings, 25, tri => {
      for (const p of tri) {
        G.pos.push(p[0], y + h, -p[1]);
        G.nor.push(0, 1, 0);
        G.kind.push(STONE);
      }
    });
    edges(f.rings, 6, (a, b, nx, ny, u) => quad(a, b, y - 0.4, y - 0.4, y + h, y + h, nx, ny, u, WALL.brick, y, h));
    scan(f.rings, i => {
      if (top[i]) top[i] = 12;
      else if (code[i] != 9) code[i] = 12;
    });
  }
  for (const f of L('scheiding_lijn')) {
    if (!/hek|muur/.test(f.p.type) || f.p.type == 'kademuur') continue;
    let u = 0;
    for (let i = 1; i < f.line.length; i++) {
      const a = f.line[i - 1],
        b = f.line[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.02) continue;
      const m = Math.ceil(l / 2),
        nx = (b[1] - a[1]) / l,
        ny = -(b[0] - a[0]) / l,
        p = q => [a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m];
      for (let q = 0; q < m; q++) {
        const s = p(q),
          e = p(q + 1);
        if (Math.abs(s[0] + e[0]) / 2 < H && Math.abs(s[1] + e[1]) / 2 < H) {
          // stand on the higher side of the line
          const y = r =>
            Math.max(...[-0.35, 0, 0.35].map(d => spot(r[0] + nx * d, r[1] + ny * d)).map(o => (o.c == 9 ? -99 : o.h)));
          const ya = y(s),
            yb = y(e);
          if (ya > -50 && yb > -50 && Math.abs(ya - yb) < 1.5)
            quad(
              s,
              e,
              ya,
              yb,
              ya + 1.02,
              yb + 1.02,
              nx,
              ny,
              u,
              f.p.type == 'hek' ? WALL.fence : WALL.brick,
              (ya + yb) / 2,
              1.02,
            );
        }
        for (let d = 0; d <= 4; d++) blockAt(s[0] + ((e[0] - s[0]) * d) / 4, s[1] + ((e[1] - s[1]) * d) / 4);
        u += l / m;
      }
    }
  }

  // Stairs are often a metre wide, between railings and low walls: give them their full width, and a way on at both ends.
  const steps = new Uint8Array(N * N);
  for (const f of L('wegdeel')) if (f.level == 'stair' && f.lev <= 0 && !t.station) scan(f.rings, i => (steps[i] = 1));
  for (let ring = 0; ring < 3; ring++) {
    const more = [];
    for (let i = N; i < steps.length - N; i++) {
      if (steps[i] || code[i] == 9 || code[i] == 1) continue;
      const j = [i - 1, i + 1, i - N, i + N].find(j => steps[j] == 1);
      if (j == null) continue;
      if (code[i] == 12 || Math.abs(height[i] - height[j]) > 0.5) {
        // a wall or a drop beside the stair; further out only what is still a railing
        if (ring < 2 || code[i] == 12) more.push([i, j]);
      }
    }
    for (const [i, j] of more) {
      steps[i] = 1;
      code[i] = 4;
      height[i] = height[j];
    }
  }

  // --- buildings
  const B = { pos: [], nor: [], col: [], uv: [], par: [] },
    mine = [];
  let count = 0;
  const around = (x, n) => {
    let lo = 99;
    for (const [a, b] of [
      [0.7, 0],
      [-0.7, 0],
      [0, 0.7],
      [0, -0.7],
      [1.2, 1.2],
      [-1.2, 1.2],
      [1.2, -1.2],
      [-1.2, -1.2],
    ]) {
      const i = cell(x + a, n + b);
      if (i >= 0 && code[i] && code[i] != 9 && height[i] != HOLE) lo = Math.min(lo, height[i]);
    }
    return lo == 99 ? at('street', x, n) : lo;
  };
  const hall = t.station && roofOf(t.station, foot);
  const styles = [],
    here = settle(
      (shops ?? [])
        .map(([name, kind, what, x, y]) => ({ name, kind, what, x: x - g.cx, y: y - g.cy }))
        .filter(s => Math.abs(s.x) < H + 40 && Math.abs(s.y) < H + 40),
      own.map(o => o.rings),
    );
  for (const [k, { f, V, root, rings, lines, gone }] of own.entries()) {
    if (gone || seen.has(f.id)) continue;
    seen.add(f.id);
    const r = rings[0]?.[0] ?? V;
    let x = 0,
      n = 0;
    for (const p of r) {
      x += p[0] / r.length;
      n += p[1] / r.length;
    }
    if (x < -H || x >= H || n < -H || n >= H) continue;
    let hi = -1e9,
      lo = 1e9;
    for (const v of V) {
      hi = Math.max(hi, v[2]);
      lo = Math.min(lo, v[2]);
    }
    // 3DBAG took the walls of the Domtoren for the roofs of the small houses against it
    if (!f.id.endsWith(DOM.pand) && Math.hypot(x - dom[0], n - dom[1]) < 22) {
      const most = at('street', x, n) + 11;
      for (const v of V) v[2] = Math.min(v[2], most);
      hi = Math.min(hi, most);
    }
    // the windmill has a model of its own, with sails that turn
    if (Math.hypot(x + g.cx - MILL.x, n + g.cy - MILL.y) < MILL.reach && hi - lo > 12) continue;
    const S = styleOf(+root.attributes?.oorspronkelijkbouwjaar || 1950, hi - at('street', x, n), 0, strHash(f.id));
    // lifts and stairs of the station: plain boxes that end below its roof
    const under = hall && cell(x, n) >= 0 && hall[cell(x, n)] && V.length < 200;
    if (under) {
      const lid = Math.min(hi, at('street', x, n) + 9.5);
      for (const v of V) v[2] = Math.min(v[2], lid);
      Object.assign(S, { style: 2, wall: [0.55, 0.57, 0.58], blank: true });
    }
    const look = hi - lo > 15 && LOOKS.find(q => Math.hypot(x + g.cx - q.x, n + g.cy - q.y) < q.reach);
    // what photos or the neighbours tell about its wall
    const pand = f.id.replace(/\D/g, '').slice(-16),
      wall = S.style < 3 && !under && walls?.of(pand, x + g.cx, n + g.cy, S.year, S.seed);
    if (wall) Object.assign(S, { wall: wall.wall, plaster: wall.plaster });
    if (look) Object.assign(S, { wall: look.wall, piers: look.piers, plaster: false });
    if (look?.saucer) {
      const high = V.filter(v => v[2] > hi - 3),
        [sx, sn] = [0, 1].map(k => high.reduce((a, v) => a + v[k] / high.length, 0) + look.saucer[k]),
        i = cell(sx, sn),
        on = i >= 0 && roof[i] != HOLE ? roof[i] : hi - 14;
      saucer(B, [sx, -sn], on, Math.max(on + 4.5, hi - 9));
    }
    if (f.id.endsWith(DOM.pand)) {
      const y = at('street', dom[0] + 14, dom[1] + 4);
      domtoren(B, [dom[0], -dom[1]], y, S.seed);
      S.dom = y;
      styles[k] = S;
      count++;
      continue;
    }
    S.groups = [];
    S.roofs = [];
    S.church = f.id.endsWith(DOMKERK);
    S.shops = here[k];
    S.pand = pand;
    if (panes && !under)
      S.panes = ([px, pz], n, W, H, street) => street && panes.of(pand, px + g.cx, g.cy - pz, W, H, S.year, S.seed);
    if (uses) S.use = useOf(S.shops) ?? uses.get(pand) ?? 0;
    if (photos) {
      const px = [[], []];
      for (const o of Object.values(f.CityObjects)) {
        const q = (o.geometry ?? []).find(q => String(q.lod) == '2.2');
        if (q?.type != 'Solid' || !q.semantics) continue;
        q.boundaries.forEach((sh, si) =>
          sh.forEach((face, fi) => {
            if (q.semantics.surfaces[q.semantics.values[si][fi]]?.type != 'RoofSurface') return;
            const m = newell(face[0].map(i => [V[i][0], V[i][2], -V[i][1]]));
            if (!m) return;
            const into = px[Math.abs(m[1]) > 0.97 ? 1 : 0];
            scan(
              face.map(r => r.map(i => V[i])),
              i => {
                const x = ((i % N) + 0.5) / 2 - N / 4 + g.cx,
                  y = N / 4 - (Math.floor(i / N) + 0.5) / 2 + g.cy;
                for (const [a, b] of [
                  [-0.12, -0.12],
                  [0.12, 0.12],
                ]) {
                  const c = photos.at(x + a, y + b);
                  if (c) into.push(c);
                }
              },
            );
          }),
        );
      }
      S.roof = roofColour(px[0]) ?? S.roof;
      S.flat = roofColour(px[1]);
      S.top = px[1].length > px[0].length ? S.flat : S.roof;
    }
    const P = V.map(v => [v[0], v[2] < lo + 0.3 ? Math.min(v[2], around(v[0], v[1])) - 0.35 : v[2], -v[1]]);
    for (const o of Object.values(f.CityObjects)) {
      const q = (o.geometry ?? []).find(q => String(q.lod) == '2.2');
      if (!q) continue;
      const shells = q.type == 'Solid' ? q.boundaries : [q.boundaries],
        vals = q.semantics ? (q.type == 'Solid' ? q.semantics.values : [q.semantics.values]) : null;
      shells.forEach((sh, si) =>
        sh.forEach((face, fi) => {
          const s = vals?.[si]?.[fi];
          if (s != null && q.semantics.surfaces[s]?.type == 'GroundSurface') return;
          const roofed = q.semantics?.surfaces[s]?.type == 'RoofSurface';
          let ring = face.map(r => r.map(i => P[i]));
          for (const line of lines ?? []) {
            const cuts = roofed ? [] : null;
            ring = ring.map(r => clip(r, line, cuts)).filter(Boolean);
            if (cuts?.length)
              for (const r of facade(cuts, line, (x, n) => around(x + line.nx, n + line.ny) - 0.35)) surface([r], S, B);
            if (!ring.length) return;
          }
          // leave out what lies below the street: the cellars
          const m = ring[0].reduce(
              (a, p) => [a[0] + p[0] / ring[0].length, a[1] - p[2] / ring[0].length, Math.max(a[2], p[1])],
              [0, 0, -99],
            ),
            c = cell(m[0], m[1]);
          // a facade may stand a little outside what is left of the footprint: the BGT and 3DBAG differ by a metre or two
          const inHouse = c >= 0 && byHouse[c] < (roofed || m[2] < t.fields.street[c] + 1.3 ? 0.8 : 3);
          if (c >= 0 && !inHouse && t.wet[c] < 30) return;
          // the underside of a wall that now runs on down to the street
          if (!roofed && c >= 0 && byHouse[c] < 0.3 && m[2] < t.fields.street[c] + 2.3) {
            const n = newell(ring[0]);
            if (!n || Math.abs(n[1]) > 0.9) return;
          }
          surface(ring, S, B);
          if (roofed) {
            const n = newell(ring[0]);
            if (n) S.roofs.push({ ring: ring[0], n });
          }
        }),
      );
    }
    mine.push(S);
    styles[k] = S;
    count++;
  }
  const walk = c => c == 4 || c == 5 || c == 6 || c == 10,
    ground = (x, z) => {
      const o = spot(x, -z);
      return { h: o.c == 9 ? null : o.h, walk: walk(o.c) };
    },
    gate = (x, z) => {
      const i = cell(x, -z);
      return i >= 0 && pass[i] ? height[i] + PASS : null;
    };
  const terrace = [],
    faces = [];
  for (const S of mine) {
    finishWalls(S, B, ground, gate);
    const fronts = S.groups.filter(g => g.street),
      main = fronts.reduce((a, b) => (!a || b.W > a.W ? b : a), null);
    if (main) main.main = true;
    // for who looks up what they are made of: the building, the middle in RD, which way it looks, width, height, year, colour
    for (const q of fronts) {
      if (q.W < 2.5) continue;
      const [fx, fz] = q.at(q.u0 + q.W / 2);
      faces.push([S.pand, fx + g.cx, g.cy - fz, q.n[0], -q.n[2], q.W, q.H, S.year, ...S.wall]);
    }
    const names = boards(S.shops, fronts);
    for (const g of S.groups)
      for (const p of dress(trim, S, g, ring => brick(ring, S, B), names[fronts.indexOf(g)]).terrace) {
        const o = spot(p[0], -p[2]);
        // tables only where there is room to pass
        if (o.c == 4 && spot(p[0] + g.n[0] * 2, -p[2] - g.n[2] * 2).c != 9)
          terrace.push(p[0], p[2], Math.atan2(g.n[0], g.n[2]), o.h);
      }
    roofs(trim, S, S.roofs);
    if (S.church)
      gothic(
        trim,
        S.groups.flatMap(g => g.walls.map(w => ({ ring: w.P, n: g.n }))),
        (x, z) => {
          const i = cell(x, -z);
          return i < 0 || roof[i] == HOLE ? null : roof[i];
        },
      );
  }
  // inside the passages: walls and a ceiling
  for (const f of L('wegdeel')) {
    if (f.lev > 0 || f.level != 'street') continue;
    let any = false;
    scan(f.rings, i => (any ||= pass[i]));
    if (!any) continue;
    edges(f.rings, 0.5, (a, b, nx, ny, u) => {
      const mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2,
        i = cell(mx - nx * 0.4, my - ny * 0.4),
        o = cell(mx + nx * 0.4, my + ny * 0.4);
      if (i >= 0 && o >= 0 && pass[i] && foot[o] && !roads[o])
        quad(
          a,
          b,
          height[i] - 0.2,
          height[i] - 0.2,
          height[i] + PASS,
          height[i] + PASS,
          -nx,
          -ny,
          u,
          WALL.passage,
          height[i],
          PASS,
        );
    });
  }
  // the ceiling runs on to the facades, and is cut off there
  const ceiling = new Uint8Array(N * N),
    byPass = distance(i => pass[i] == 1),
    fronts = mine.flatMap(S =>
      S.groups.filter(g => g.open).map(g => ({ a: g.at(g.u0), b: g.at(g.u0 + g.W), nx: g.n[0], ny: -g.n[2] })),
    );
  for (let i = 0; i < pass.length; i++) ceiling[i] = byPass[i] < 1.3 ? 1 : 0;
  cells(ceiling, (x0, n0, x1, n1) => {
    let ring = [
      [x0, n0],
      [x1, n0],
      [x1, n1],
      [x0, n1],
    ];
    for (const { a, b, nx, ny } of fronts) {
      const mx = (x0 + x1) / 2 - a[0],
        my = (n0 + n1) / 2 + a[1],
        out = mx * nx + my * ny,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        u = (mx * (b[0] - a[0]) - my * (b[1] - a[1])) / l;
      if (Math.abs(out) < 4 && u > -0.4 && u < l + 0.4) ring = behind(ring, a[0], -a[1], nx, ny);
      if (ring.length < 3) return;
    }
    for (let i = 1; i + 1 < ring.length; i++)
      for (const [x, n] of [ring[0], ring[i + 1], ring[i]]) {
        Q.pos.push(x, at('street', x, n) + PASS, -n);
        Q.nor.push(0, -1, 0);
        Q.uv.push(x, n);
        Q.par.push(WALL.vault, 1, 0);
      }
  });
  cells(bare, (x0, n0, x1, n1) => {
    for (const [x, n] of [
      [x0, n0],
      [x1, n0],
      [x0, n1],
      [x0, n1],
      [x1, n0],
      [x1, n1],
    ]) {
      G.pos.push(x, at('street', x, n), -n);
      G.nor.push(...slope('street', x, n));
      G.kind.push(3);
    }
  });

  // --- things on points: x, z, a number of its own, height
  const trees = [],
    treeKinds = [],
    lamps = [],
    posts = [],
    bikes = [];
  const inside = p => Math.abs(p[0]) <= H && Math.abs(p[1]) <= H;
  for (const f of L('vegetatieobject_punt')) {
    if (!f.at || !inside(f.at) || !/boom/.test(f.p.plus_type || 'boom')) continue;
    const o = spot(...f.at);
    if (o.c == 9 || o.c == 1) continue;
    let hi = 0;
    for (let a = -4; a <= 4; a++)
      for (let b = -4; b <= 4; b++) {
        const i = cell(f.at[0] + a / 2, f.at[1] + b / 2);
        if (i >= 0 && g.dsm[i] != HOLE && !foot[i]) hi = Math.max(hi, g.dsm[i] - o.h);
      }
    trees.push(f.at[0], -f.at[1], hi > 2.5 ? Math.min(28, hi) : 6 + hash(f.at[0]) * 4, o.h);
    treeKinds.push(species(f.at[0] + g.cx, f.at[1] + g.cy)?.[2] ?? 255);
  }
  for (const f of L('paal')) {
    if (!f.at || !inside(f.at)) continue;
    const o = spot(...f.at),
      list = f.p.plus_type == 'lichtmast' ? lamps : f.p.plus_type == 'afsluitpaal' ? posts : null;
    list?.push(f.at[0], -f.at[1], hash(f.at[0] + f.at[1]), o.h);
  }
  for (const S of mine)
    for (const [P, , , n] of S.fronts) {
      const lo = Math.min(...P.map(p => p[1])),
        base = P.filter(p => p[1] < lo + 0.6);
      if (base.length < 2) continue;
      const a = base[0],
        c = base.reduce((m, p) =>
          Math.hypot(p[0] - a[0], p[2] - a[2]) > Math.hypot(m[0] - a[0], m[2] - a[2]) ? p : m,
        ),
        l = Math.hypot(c[0] - a[0], c[2] - a[2]),
        s = hash(a[0] * 7.7 + a[2]);
      if (l < 3.5 || s > 0.3) continue;
      for (let i = 0; i < 1 + Math.floor(s * 12); i++) {
        const q = (1 + i * 0.75) / l;
        if (q > 0.9) break;
        const x = a[0] + (c[0] - a[0]) * q + n[0] * 1.05,
          z = a[2] + (c[2] - a[2]) * q + n[2] * 1.05,
          o = spot(x, -z);
        if (o.c == 4) bikes.push(x, z, Math.atan2(n[0], n[2]) + (hash(i + s) - 0.5) * 0.35, o.h);
      }
    }

  const loose = furnish({ L, at, spot, inside, hash, trim, parts, terrace, block: blockAt, level, station: t.station });

  // --- the tile from afar: blocks, tree tops and a small map
  const far = { p: [], c: [], i: [] };
  own.forEach(({ V, rings }, k) => {
    const S = styles[k],
      r = rings[0]?.[0];
    if (!S || !r) return;
    if (S.dom != null) {
      const put = (q, a, h, col) => {
        far.p.push(
          Math.round((dom[0] + Math.cos(a) * q) * 10),
          Math.round((S.dom + h) * 10),
          Math.round(-(dom[1] + Math.sin(a) * q) * 10),
        );
        far.c.push(...col.map(v => Math.round(255 * v)));
      };
      for (const [w0, w1, h0, h1, m, col] of DOM_FAR) {
        const n = far.p.length / 3,
          turn = i => DOM.turn + ((i + 0.5) / m) * 2 * Math.PI;
        for (const [w, h] of [
          [w0, h0],
          [w1, h1],
        ])
          for (let i = 0; i < m; i++) put(w / Math.cos(Math.PI / m), turn(i), h, col);
        for (let i = 0; i < m; i++) {
          const j = (i + 1) % m;
          far.i.push(n + i, n + j, n + m + i, n + m + i, n + j, n + m + j);
          if (i > 1) far.i.push(n + m, n + m + i - 1, n + m + i);
        }
      }
      for (const [w, m, x, wide, h0, h1] of DOM_DARK)
        for (let i = 0; i < m; i++) {
          const a = DOM.turn + (i / m) * 2 * Math.PI,
            n = far.p.length / 3;
          for (const [u, h] of [
            [x - wide / 2, h0],
            [x + wide / 2, h0],
            [x - wide / 2, h1],
            [x + wide / 2, h1],
          ])
            put(Math.hypot(w + 0.15, u), a + Math.atan2(u, w + 0.15), h, [0.1, 0.075, 0.055]);
          far.i.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
        }
      return;
    }
    const line = r.filter((p, i) => {
      const a = r[(i + r.length - 1) % r.length],
        b = r[(i + 1) % r.length],
        d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return d < 0.1 || Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / d > 0.4;
    });
    if (line.length < 3) return;
    const zs = V.map(v => v[2]).sort((a, b) => a - b),
      y1 = S.style == 3 ? zs.at(-1) * 0.93 : zs[Math.floor(zs.length * 0.72)],
      y0 = at('street', ...line[0]) - 1,
      n = far.p.length / 3,
      m = line.length;
    if (y1 - y0 < 3.5) return;
    const put = (p, y, c) => {
      far.p.push(Math.round(p[0] * 10), Math.round(y * 10), Math.round(-p[1] * 10));
      far.c.push(...c.map(v => Math.round(v * 255)));
    };
    for (const p of line)
      put(
        p,
        y0,
        S.wall.map(v => v * 0.8),
      );
    for (const p of line)
      put(
        p,
        y1,
        S.wall.map(v => v * 0.8),
      );
    for (const p of line) put(p, y1, S.top ?? (S.style == 2 ? [0.36, 0.35, 0.35] : S.roof));
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      far.i.push(n + i, n + j, n + m + i, n + m + i, n + j, n + m + j);
    }
    for (const i of earcut(line.flat())) far.i.push(n + 2 * m + i);
  });
  const small = new Uint8Array(100 * 100);
  for (let j = 0; j < 100; j++)
    for (let i = 0; i < 100; i++) small[j * 100 + i] = spot(-H + i * 2 + 1, -H + j * 2 + 1).c;
  const tops = [];
  for (let i = 0; i < trees.length; i += 4)
    tops.push(trees[i] * 10, trees[i + 1] * 10, trees[i + 2] * 10, trees[i + 3] * 10);
  const hs = [];
  for (let j = -H + 10; j < H; j += 20) for (let i = -H + 10; i < H; i += 20) hs.push(at('street', i, j));
  const distant = {
    y: hs.sort((a, b) => a - b)[Math.floor(hs.length * 0.3)],
    arrays: {
      p: new Int16Array(far.p),
      c: new Uint8Array(far.c),
      i: new Uint16Array(far.i),
      m: small,
      t: new Int16Array(tops.map(Math.round)),
    },
  };

  if (t.station) {
    station({
      g,
      S: t.station,
      built: roof,
      roof: hall,
      foot,
      parts: [...L('kunstwerkdeel_vlak'), ...L('wegdeel')],
      H,
      B,
      behind,
      clipStairs,
    });
  }

  // the gallery of the Domtoren: a floor high above the street, between the parapet and the lantern
  if (own.some((o, k) => styles[k]?.dom != null)) {
    const y = styles.find(S => S?.dom != null).dom + DOM.gallery,
      c = Math.cos(DOM.turn),
      s = Math.sin(DOM.turn);
    for (let i = 0; i < top.length; i++) {
      const x = ((i % N) + 0.5) / 2 - N / 4 - dom[0],
        n = N / 4 - (Math.floor(i / N) + 0.5) / 2 - dom[1],
        a = x * c + n * s,
        b = n * c - x * s,
        m = Math.max(Math.abs(a), Math.abs(b));
      if (m > DOM.half) continue;
      const w = Math.PI / 4,
        t = Math.atan2(b, a),
        d = Math.hypot(a, b),
        q = t - w * Math.round(t / w), // from the middle of a side of the lantern
        e = t - w * (Math.floor(t / w) + 0.5); // from its corner
      top[i] =
        m > DOM.half - 0.45 || d * Math.cos(q) < 6.35 || (d * Math.cos(e) < 7.4 && Math.abs(d * Math.sin(e)) < 0.5)
          ? 12
          : 4;
      topH[i] = y;
    }
  }

  // --- pack it all
  const low = new Uint8Array(RES * RES),
    lowH = new Int16Array(RES * RES),
    up = new Uint8Array(RES * RES),
    upH = new Int16Array(RES * RES);
  for (let j = 0; j < RES; j++)
    for (let i = 0; i < RES; i++) {
      const q = cell(-H + (i + 0.5) / 2, -H + (j + 0.5) / 2),
        o = j * RES + i;
      low[o] = code[q];
      lowH[o] = Math.round((height[q] == HOLE ? t.fields.street[q] : height[q]) * 100);
      up[o] = top[q];
      upH[o] = top[q] ? Math.round(topH[q] * 100) : 0;
    }
  const arrays = {
    low,
    lowH: delta(lowH),
    up,
    upH: delta(upH),
    trees: F(trees),
    treeKinds: Uint8Array.from(treeKinds),
    things: F(loose.things),
    thingKinds: Uint8Array.from(loose.kinds),
    hedges: F(loose.hedges),
    cars: F(loose.cars),
    bulbs: F(loose.bulbs),
    lamps: F(lamps),
    posts: F(posts),
    shrubs: F(shrubs),
    bikes: F(bikes),
    ladders: F(ladders),
    terrace: F(terrace),
  };
  mesh(arrays, 'g', G.pos, { n: [G.nor, 3, 'i8', 127], k: [G.kind, 1, 'u8', 1] });
  mesh(arrays, 'w', W.pos, {});
  mesh(arrays, 'q', Q.pos, { n: [Q.nor, 3, 'i8', 127], u: [Q.uv, 2, 'i16', 128], a: [Q.par, 3, 'f32', 1] });
  mesh(arrays, 't', trim.t.pos, { n: [trim.t.nor, 3, 'i8', 127], c: [trim.t.col, 3, 'u8', 255] });
  const rows = Math.ceil(trim.names.length / 4);
  for (let i = 1; i < trim.s.uv.length; i += 2) trim.s.uv[i] = 1 - trim.s.uv[i] / rows;
  mesh(arrays, 's', trim.s.pos, { n: [trim.s.nor, 3, 'i8', 127], u: [trim.s.uv, 2, 'f32', 1] });
  mesh(arrays, 'b', B.pos, {
    n: [B.nor, 3, 'i8', 127],
    c: [B.col, 3, 'u8', 255],
    u: [B.uv, 2, 'i16', 128],
    a: [B.par, 4, 'f32', 1],
    f: [Array.from({ length: B.pos.length / 3 }, (_, i) => B.ids?.[i] ?? 0), 1, 'u16', 1],
  });
  arrays.fronts = F((B.fronts ?? []).map(v => Math.round(v * 1e4) / 1e4));
  return { near: pack({ v: 1, tx, ty, count, water: level, names: trim.names }, arrays), far: distant, faces };
}

/** The part of a flat shape behind the line through (px, py) that looks towards (nx, ny). */
function behind(ring, px, py, nx, ny) {
  const d = ([x, y]) => (x - px) * nx + (y - py) * ny,
    out = [];
  ring.forEach((q, i) => {
    const p = ring[(i + ring.length - 1) % ring.length],
      [a, b] = [d(p), d(q)];
    if (a > 0 != b > 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    if (b <= 0) out.push(q);
  });
  return out;
}

/** Covers the marked cells of the tile itself with rectangles, at most 4 m wide. */
function cells(mark, fn) {
  const done = new Uint8Array(N * N),
    lo = (N - T * 2) / 2,
    hi = N - lo,
    on = (r, c) => c < hi && r < hi && mark[r * N + c] && !done[r * N + c];
  for (let r = lo; r < hi; r++)
    for (let c = lo; c < hi; c++) {
      if (!on(r, c)) continue;
      let w = 1,
        h = 1;
      while (w < 8 && on(r, c + w)) w++;
      grow: while (h < 8) {
        for (let k = 0; k < w; k++) if (!on(r + h, c + k)) break grow;
        h++;
      }
      for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) done[(r + a) * N + c + b] = 1;
      fn((c - lo) / 2 - H, H - (r - lo + h) / 2, (c - lo + w) / 2 - H, H - (r - lo) / 2);
    }
}

const F = a => new Float32Array(a);
/** Differences between neighbours compress far better than heights. */
const delta = a => a.map((v, i) => (i ? v - a[i - 1] : v));
const ARR = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, f32: Float32Array };

/** Joins equal corners and rounds everything to small numbers. */
function mesh(out, name, pos, extra) {
  const n = pos.length / 3,
    ids = new Map(),
    ix = new Uint32Array(n),
    p = [],
    ex = Object.fromEntries(Object.keys(extra).map(k => [k, []]));
  for (let i = 0; i < n; i++) {
    const q = [0, 1, 2].map(k => Math.max(-32767, Math.min(32767, Math.round(pos[i * 3 + k] * 256)))),
      e = {};
    let key = q.join();
    for (const [k, [a, m, t, s]] of Object.entries(extra)) {
      e[k] = Array.from({ length: m }, (_, j) => {
        const v = a[i * m + j] * s;
        return t == 'f32'
          ? Math.round(v * 1000) / 1000
          : t == 'i16'
            ? Math.max(-32767, Math.min(32767, Math.round(v)))
            : Math.round(v);
      });
      key += '|' + e[k].join();
    }
    let id = ids.get(key);
    if (id == null) {
      id = p.length / 3;
      ids.set(key, id);
      p.push(...q);
      for (const k in e) ex[k].push(...e[k]);
    }
    ix[i] = id;
  }
  out[name + 'p'] = new Int16Array(p);
  out[name + 'i'] = p.length / 3 < 65536 ? new Uint16Array(ix) : ix;
  for (const [k, [, , t]] of Object.entries(extra)) out[name + k] = new ARR[t](ex[k]);
}
