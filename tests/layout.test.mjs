import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Panes } from '../scripts/city/panes.mjs';
import { models, pick } from '../src/props/joinery.js';
import { front, KEYS, layout, look, openings, spread } from '../src/world/layout.js';

const S = { style: 0, seed: 0.37, year: 1890 };

test('windows stay inside their front and never touch', () => {
  for (const style of [0, 1, 2])
    for (const W of [2.7, 5.2, 9, 31])
      for (const H of [2.6, 4.4, 7, 11.5, 28, 95]) {
        const L = layout(W, H, { ...S, style }),
          all = openings(L, true, 0);
        assert.equal(all.length, L.count * L.floors);
        for (const o of all) {
          assert.ok(o.u - o.hx >= 0 && o.u + o.hx <= W, `${style} ${W} ${H}: ${o.u} ${o.hx}`);
          assert.ok(o.y - o.hy > -0.01 && o.y + o.hy < H, `${style} ${W} ${H}: ${o.y} ${o.hy}`);
        }
        for (const a of all)
          for (const b of all)
            if (a != b)
              assert.ok(
                Math.abs(a.u - b.u) > a.hx + b.hx || Math.abs(a.y - b.y) > a.hy + b.hy,
                `${style} ${W} ${H} ${a.what} ${b.what}`,
              );
      }
});

test('a front comes back from the numbers in a tile, and every corner gets those of its front', () => {
  const L = layout(6, 10, S),
    all = { x: 1, z: 2, base: 0.5, nx: 0, nz: 1, st: 16 + 32, look: look(L, true), ...L, r: 0.4, g: 0.2, b: 0.1 },
    f = new Float32Array(KEYS.flatMap(k => all[k])),
    o = front(f, 0);
  assert.equal(o.count, L.count);
  assert.ok(o.street && o.real && o.use == 1 && !o.plaster);
  assert.ok(Math.abs(o.fh - L.fh) < 1e-5);
  const { q, r } = spread([0, 1], f, 2);
  assert.deepEqual([...q.slice(0, 4)], [0, 0, 0, 0]);
  assert.equal(q[4], L.count + 64 * L.floors + 2048 * (L.door + 1));
  assert.equal(r[7], look(L, true));
});

test('there is a model for every opening', () => {
  const all = models();
  for (const style of [0, 1, 2])
    for (let seed = 0.03; seed < 1; seed += 0.07) {
      const L = layout(8, 9, { ...S, style, seed });
      for (const use of [0, 1, 3])
        for (const o of openings(L, true, use)) assert.ok(all[pick(o, { ...L, use, look: look(L, true) })], o.what);
    }
  for (const g of all)
    for (const k of ['position', 'normal', 'aAnc', 'aPart'])
      assert.ok(g.attributes[k].array.every(Number.isFinite), 'no broken corners');
});

test('windows seen in photos are used, and a row takes after the one house that was seen', () => {
  const seen = { count: 3, off: 0.2, bw: 1.8, hx: 0.5, hy: 0.9, floors: 3, gfh: 3.6, cy: 1.6, door: 2 },
    others = [1, 2, 3, 4].map(i => [`o${i}`, 900 + i, 0, 1900, { ...seen, hx: 0.4 }]),
    P = new Panes([['a', 0, 0, 1905, seen], ...others]);
  assert.equal(P.of('a', 0.3, 0, 6, 10, 1905, 0.5), seen);
  const next = P.of('b', 6, 0, 5.9, 10, 1905, 0.5);
  assert.deepEqual([next.count, next.hx, next.door], [3, 0.5, 2]);
  assert.equal(P.of('c', 6, 0, 6, 10, 1700, 0.5), null, 'nobody saw a front from that time');
});

test('the layouts that were measured fit in a front', () => {
  const { list } = JSON.parse(readFileSync(new URL('../scripts/data/panes.json', import.meta.url)));
  assert.ok(list.length > 300);
  for (const [pand, , , year, s] of list) {
    assert.match(pand, /^\d{16}$/);
    assert.ok(year > 1000 && s.count > 0 && s.floors > 0 && s.hx * 2 < s.bw && s.hy > 0.2, pand);
  }
});
