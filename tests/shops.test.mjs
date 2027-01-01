import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { arch } from '../scripts/city/domtoren.mjs';
import { boards, settle, spread, useOf } from '../scripts/city/shops.mjs';

const house = (x, w = 6, d = 10) =>
    [
      [
        [
          [x, 0],
          [x + w, 0],
          [x + w, d],
          [x, d],
        ],
      ],
    ][0],
  shop = (name, x, y, kind = 1) => ({ name, kind, what: kind == 2 ? 'cafe' : 'books', x, y });

test('a shop goes to the building it is in, or the nearest one', () => {
  const out = settle(
    [shop('in', 8, 5), shop('before', 3, -2), shop('far', 3, -20)],
    [house(0), house(6)].map(h => [h]),
  );
  assert.deepEqual(
    out.map(l => l.map(s => s.name)),
    [['before'], ['in']],
  );
});
test('boards stay on the front, in order and without overlap', () => {
  const list = spread(
    [shop('b', 0, 0), shop('a', 0, 0), shop('c', 0, 0)].map((s, i) => ({ ...s, u: [9, 8.5, 1][i] })),
    12,
  );
  assert.deepEqual(
    list.map(s => s.name),
    ['c', 'a', 'b'],
  );
  list.forEach((s, i) => {
    assert.ok(s.from >= -1e-9 && s.to <= 12 + 1e-9 && s.to - s.from >= 2.2 - 1e-9);
    if (i) assert.ok(s.from >= list[i - 1].to - 1e-9);
  });
});
test('a shop hangs on the front it is nearest to, and one deep in a mall on none', () => {
  const front = (x0, z0, dx, dz, W) => ({ W, u0: 0, at: u => [x0 + dx * u, z0 + dz * u] }),
    fronts = [front(0, 0, 1, 0, 60), front(0, 0, 0, -1, 60)], // z runs to the south, y of a shop to the north
    many = Array.from({ length: 12 }, (_, i) => shop(`m${i}`, 30, 30));
  assert.deepEqual(
    boards([shop('s', 20, 2), shop('w', 2, 20)], fronts).map(l => l.map(s => s.name)),
    [['s'], ['w']],
  );
  assert.equal(boards(many, fronts).flat().length, 0);
});
test('what a building is for', () => {
  assert.equal(useOf([]), undefined);
  assert.equal(useOf([shop('a', 0, 0, 2)]), 2);
  assert.equal(useOf([shop('a', 0, 0, 2), shop('b', 0, 0)]), 1);
  assert.equal(useOf([shop('a', 0, 0, 3)]), 3);
});
test('the list of shops is what the baker expects', () => {
  const { list, from } = JSON.parse(readFileSync(new URL('../scripts/data/shops.json', import.meta.url), 'utf8'));
  assert.match(from, /OpenStreetMap/);
  assert.ok(list.length > 1000);
  for (const [name, kind, what, x, y] of list)
    assert.ok(name && [1, 2, 3].includes(kind) && what && x > 134000 && x < 140000 && y > 453000 && y < 459000, name);
});
test('grown arches keep the same number of corners and do not cross', () => {
  const a = arch(0, 4, 0, 10),
    b = arch(0, 4, 0, 10, 0.5);
  assert.equal(a.length, b.length);
  a.forEach(([x, y], i) => assert.ok(Math.hypot(x, y - 5) < Math.hypot(b[i][0], b[i][1] - 5)));
});
