import { T, RES, WATER_Y } from '../../config.js';
import { bag, bgt } from './api.js';
import { hash, strHash } from './random.js';
import { fill, flat, inPoly, polys, toTile } from './polygons.js';
import { bareKind, greenKind, roadKind, vergeKind } from './surfaces.js';
import { finishWalls, styleOf, surface } from './buildings.js';

// Open data in, finished geometry out: one 200 m tile at a time.
export async function build({ tx, ty }) {
  const b = [tx * T, ty * T, tx * T + T, ty * T + T],
    cx = b[0] + T / 2,
    cy = b[1] + T / 2;
  const names = [
    'waterdeel',
    'ondersteunendwaterdeel',
    'begroeidterreindeel',
    'onbegroeidterreindeel',
    'ondersteunendwegdeel',
    'wegdeel',
    'overbruggingsdeel',
    'vegetatieobject_punt',
    'paal',
  ];
  let missing = 0,
    why = '';
  const [bagR, ...L] = await Promise.all([
    bag(b).catch(e => ((why = String(e.message || e)), null)),
    ...names.map(n =>
      bgt(n, b).catch(e => {
        missing++;
        why = String(e.message || e);
        return [];
      }),
    ),
  ]);
  if (missing == names.length && !bagR) throw new Error(why);
  const ras = new Uint8Array(RES * RES),
    G = { pos: [], kind: [] },
    W = { pos: [] },
    Q = { pos: [], nor: [] },
    B = { pos: [], nor: [], col: [], uv: [], par: [] };
  const trees = [],
    lamps = [],
    posts = [],
    shrubs = [],
    bikes = [],
    H = T / 2;
  const each = (fs, fn) => {
    for (const f of fs)
      try {
        for (const p of polys(f.geometry)) {
          const r = toTile(p, cx, cy);
          if (r) fn(r, f.properties);
        }
      } catch (e) {
        console.warn('feature skipped', e);
      }
  };

  each(L[0], r => {
    fill(ras, r, 1);
    flat(r, WATER_Y, W);
    for (const ring of r)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        // quay walls
        const a = ring[j],
          c = ring[i];
        if (
          (Math.abs(a[0]) > H - 0.01 && Math.abs(a[0] - c[0]) < 0.01) ||
          (Math.abs(a[1]) > H - 0.01 && Math.abs(a[1] - c[1]) < 0.01)
        )
          continue;
        const dx = c[0] - a[0],
          dy = c[1] - a[1],
          l = Math.hypot(dx, dy);
        if (l < 0.01) continue;
        const A = [a[0], 0, -a[1]],
          C = [c[0], 0, -c[1]],
          a2 = [a[0], WATER_Y - 0.3, -a[1]],
          c2 = [c[0], WATER_Y - 0.3, -c[1]];
        for (const p of [A, a2, C, C, a2, c2]) {
          Q.pos.push(...p);
          Q.nor.push(dy / l, 0, dx / l);
        }
      }
  });
  const ground = (fs, fn, lift = 0) =>
    each(fs, (r, p) => {
      const [k, code] = fn(p),
        lev = +p.relatieve_hoogteligging || 0;
      if (lev < 0) {
        flat(r, -0.04, G, k);
        return;
      }
      fill(ras, r, code);
      flat(r, lift + Math.min(lev, 2) * 0.012, G, k);
      if (k == 5) {
        let x0 = H,
          x1 = -H,
          y0 = H,
          y1 = -H;
        for (const q of r[0]) {
          x0 = Math.min(x0, q[0]);
          x1 = Math.max(x1, q[0]);
          y0 = Math.min(y0, q[1]);
          y1 = Math.max(y1, q[1]);
        }
        const n = Math.min(260, ((x1 - x0) * (y1 - y0)) / 2.2);
        for (let i = 0; i < n && shrubs.length < 2400; i++) {
          const x = x0 + hash(i + x0) * (x1 - x0),
            y = y0 + hash(i * 1.7 + y0) * (y1 - y0);
          if (inPoly(x, y, r)) shrubs.push(x, -y, 0.5 + hash(i * 3.1) * 0.7);
        }
      }
    });
  ground(L[1], () => [4, 2]);
  ground(L[2], greenKind);
  ground(L[3], bareKind);
  ground(L[4], vergeKind);
  ground(L[5], roadKind);
  // bridge decks go under the road surface that BGT also maps on them
  each(L[6], (r, p) => {
    if (/pijler|pyloon|sloof|landhoofd/.test(p.type_overbruggingsdeel || p.type || '')) return;
    flat(r, -0.02, G, 10);
    fill(ras, r, 10);
  });
  each(
    L[5].filter(f => +f.properties.relatieve_hoogteligging > 0),
    (r, p) => {
      const c = roadKind(p)[1];
      fill(ras, r, c == 8 ? 8 : c);
    },
  );

  let estimated = false,
    count = 0;
  const own = r => {
    let x = 0,
      y = 0;
    for (const p of r) {
      x += p[0];
      y += p[1];
    }
    return Math.floor(x / r.length / T) == tx && Math.floor(y / r.length / T) == ty;
  };
  const mine = [];
  if (bagR && bagR.length) {
    const zs = [],
      list = [];
    for (const { f, tf } of bagR) {
      const root = Object.values(f.CityObjects).find(o => o.type == 'Building') || Object.values(f.CityObjects)[0];
      const z = root.attributes?.b3_z_maaiveld ?? root.attributes?.b3_h_maaiveld;
      if (z != null) zs.push(z);
      list.push([f, tf, root, z]);
    }
    zs.sort((a, b) => a - b);
    const street = zs[Math.floor(zs.length * 0.6)] ?? 0; // canal houses start at wharf level; streets are higher
    for (const [f, tf, root] of list)
      try {
        const at = root.attributes || {},
          V = f.vertices.map(p => [
            p[0] * tf.scale[0] + tf.translate[0],
            p[1] * tf.scale[1] + tf.translate[1],
            p[2] * tf.scale[2] + tf.translate[2],
          ]);
        const foot = (root.geometry || []).find(g => String(g.lod) == '0');
        if (foot)
          for (const s of foot.boundaries) {
            const r = toTile(
              s.map(r => {
                const q = r.map(i => V[i]);
                return [...q, q[0]];
              }),
              cx,
              cy,
            );
            if (r) fill(ras, r, 9);
          }
        if (!own(foot ? foot.boundaries[0][0].map(i => V[i]) : V)) continue;
        let top = -1e9;
        for (const v of V) top = Math.max(top, v[2]);
        const low = Math.min(...V.map(v => v[2]));
        const S = styleOf(+at.oorspronkelijkbouwjaar || 1950, top - street, 0, strHash(f.id || ''));
        const P = V.map(v => [
          v[0] - cx,
          v[2] < low + 0.3 ? Math.min(v[2] - street, 0) - 0.25 : v[2] - street,
          -(v[1] - cy),
        ]);
        for (const o of Object.values(f.CityObjects)) {
          const gs = (o.geometry || []).filter(
            g => g.type == 'Solid' || (g.type == 'MultiSurface' && String(g.lod) != '0'),
          );
          const g = gs.find(g => String(g.lod) == '2.2') || gs[gs.length - 1];
          if (!g) continue;
          const shells = g.type == 'Solid' ? g.boundaries : [g.boundaries],
            vals = g.semantics ? (g.type == 'Solid' ? g.semantics.values : [g.semantics.values]) : null;
          shells.forEach((sh, si) =>
            sh.forEach((face, fi) => {
              const t = vals?.[si]?.[fi];
              if (t != null && g.semantics.surfaces[t]?.type == 'GroundSurface') return;
              surface(
                face.map(r => r.map(i => P[i])),
                S,
                B,
              );
            }),
          );
        }
        mine.push(S);
        count++;
      } catch (e) {
        console.warn('building skipped', e);
      }
  } else {
    // no 3DBAG: real footprints, guessed heights
    estimated = !bagR;
    const pand = await bgt('pand', b).catch(() => []);
    for (const f of pand)
      for (const p of polys(f.geometry))
        try {
          const r = toTile(p, cx, cy);
          if (r) fill(ras, r, 9);
          if (!own(p[0])) continue;
          const seed = strHash(f.id || ''),
            rs = p.map(q => q.slice(0, -1).map(c => [c[0] - cx, c[1] - cy]));
          let area = 0;
          const o = rs[0];
          for (let i = 0, j = o.length - 1; i < o.length; j = i++) area += (o[j][0] * o[i][1] - o[i][0] * o[j][1]) / 2;
          area = Math.abs(area);
          const h = area < 25 ? 2.8 : 7 + seed * 6 + (area > 900 ? 5 : 0),
            S = styleOf(1900, h, area, seed);
          surface(
            rs.map(q => q.map(c => [c[0], h, -c[1]])),
            S,
            B,
          );
          const ccw =
            o.reduce((s, c, i) => {
              const d = o[(i + 1) % o.length];
              return s + c[0] * d[1] - d[0] * c[1];
            }, 0) > 0;
          for (const q of rs)
            for (let i = 0; i < q.length; i++) {
              let a = q[i],
                c = q[(i + 1) % q.length];
              if (!ccw) [a, c] = [c, a];
              surface(
                [
                  [
                    [a[0], -0.25, -a[1]],
                    [c[0], -0.25, -c[1]],
                    [c[0], h, -c[1]],
                    [a[0], h, -a[1]],
                  ],
                ],
                S,
                B,
              );
            }
          mine.push(S);
          count++;
        } catch (e) {
          console.warn('building skipped', e);
        }
  }
  const cls = (x, z) => {
    const i = Math.floor((x + H) * 2),
      j = Math.floor((-z + H) * 2);
    return i < 0 || j < 0 || i >= RES || j >= RES ? 0 : ras[j * RES + i];
  };
  for (const S of mine) finishWalls(S, B, (x, z) => ({ h: 0, walk: [4, 5, 6, 10].includes(cls(x, z)) }));
  for (const f of L[7]) {
    const g = f.geometry;
    if (g.type != 'Point' || !/boom/.test(f.properties.plus_type || 'boom')) continue;
    const x = g.coordinates[0] - cx,
      z = -(g.coordinates[1] - cy);
    if (Math.abs(x) <= H && Math.abs(z) <= H && cls(x, z) != 9) trees.push(x, z, hash(x * 3.3 + z));
  }
  for (const f of L[8]) {
    const g = f.geometry;
    if (g.type != 'Point') continue;
    const x = g.coordinates[0] - cx,
      z = -(g.coordinates[1] - cy);
    if (Math.abs(x) > H || Math.abs(z) > H) continue;
    const t = f.properties.plus_type || '';
    if (t == 'lichtmast') lamps.push(x, z, hash(x + z));
    else if (t == 'afsluitpaal') posts.push(x, z, 0);
  }
  for (const S of mine)
    for (const [P, , , n] of S.fronts) {
      // parked bikes against house fronts
      const a = P.find(p => p[1] < 0.6),
        c = [...P].reverse().find(p => p[1] < 0.6 && p != a);
      if (!a || !c) continue;
      const L2 = Math.hypot(c[0] - a[0], c[2] - a[2]);
      if (L2 < 3.5) continue;
      const s = hash(a[0] * 7.7 + a[2]);
      if (s > 0.3) continue;
      const m = 1 + Math.floor(s * 12);
      for (let i = 0; i < m; i++) {
        const t = (1 + i * 0.75) / L2;
        if (t > 0.9) break;
        const x = a[0] + (c[0] - a[0]) * t + n[0] * 1.05,
          z = a[2] + (c[2] - a[2]) * t + n[2] * 1.05;
        if (cls(x, z) == 4) bikes.push(x, z, Math.atan2(n[0], n[2]) + (hash(i + s) - 0.5) * 0.35);
      }
    }
  const F = a => new Float32Array(a);
  return {
    tx,
    ty,
    ras,
    count,
    estimated,
    missing,
    why,
    gp: F(G.pos),
    gk: F(G.kind),
    wp: F(W.pos),
    qp: F(Q.pos),
    qn: F(Q.nor),
    bp: F(B.pos),
    bn: F(B.nor),
    bc: F(B.col),
    bu: F(B.uv),
    ba: F(B.par),
    bf: Uint16Array.from({ length: B.pos.length / 3 }, (_, i) => B.ids?.[i] ?? 0),
    fronts: F(B.fronts ?? []),
    trees: F(trees),
    lamps: F(lamps),
    posts: F(posts),
    shrubs: F(shrubs),
    bikes: F(bikes),
  };
}
