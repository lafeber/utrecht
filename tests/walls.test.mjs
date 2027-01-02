import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { period, Walls } from '../scripts/city/walls.mjs';

const red = [120, 50, 30],
  white = [220, 215, 200];
const walls = new Walls([
  ['a', 0, 0, 1900, ...red, 0],
  ['b', 10, 0, 1700, ...white, 1],
  ['c', 20, 0, 1935, ...white, 0],
]);

test('a building that was photographed keeps its own colour', () => {
  const w = walls.of('b', 500, 500, 1935, 0.3);
  assert.equal(w.seen, true);
  assert.equal(w.plaster, true);
  assert.ok(Math.abs(w.wall[0] - 220 / 255) < 1e-9);
});

test('others take after a neighbour from the same time, and always the same one', () => {
  assert.equal(walls.of('x', 15, 5, 1690, 0.1).plaster, true);
  const w = walls.of('y', 300, 5, 1910, 0.9);
  assert.equal(w.seen, false);
  assert.ok(w.wall[0] > w.wall[2] * 3);
  assert.deepEqual(w, walls.of('y', 300, 5, 1910, 0.9));
  assert.equal(walls.of('z', 0, 0, 2020, 0.5), null, 'nobody saw a building from that time');
});

test('the file has one line for every building, with colours the game can show', () => {
  const { list } = JSON.parse(readFileSync(new URL('../scripts/data/walls.json', import.meta.url)));
  assert.ok(list.length > 1000);
  assert.equal(new Set(list.map(q => q[0])).size, list.length);
  for (const [pand, , , year, r, g, b, plaster] of list) {
    assert.match(pand, /^\d{16}$/);
    assert.ok(period(year) >= 0);
    for (const v of [r, g, b]) assert.ok(v >= 5 && v <= 245, `${pand} ${v}`);
    assert.ok(plaster === 0 || plaster === 1);
  }
});
