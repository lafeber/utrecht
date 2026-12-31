import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clip, cutLine, facade } from '../scripts/city/facade.mjs';

// a house from y = 0 to 10 whose roof runs on to y = 16, over the street
const grid = (y0, y1) => {
  const out = [];
  for (let x = 0; x < 6; x++) for (let y = y0; y < y1; y++) out.push([x, y + 0.5]);
  return out;
};
const edge = grid(10, 11),
  line = cutLine(grid(0, 10), grid(10, 16), edge);
const roof = [
  [0, 12, 0],
  [6, 12, 0],
  [6, 12, -16],
  [0, 12, -16],
];

test('a house is cut off where the street begins, and gets a facade there', () => {
  assert.ok(Math.abs(line.ny - 1) < 1e-6 && Math.abs(line.d - 10.5) < 1e-6);
  const cuts = [],
    kept = clip(roof, line, cuts);
  assert.equal(Math.min(...kept.map(p => p[2])), -10.5);
  const [front, ...more] = facade(cuts, line, () => 1);
  assert.equal(more.length, 0);
  assert.deepEqual([...new Set(front.map(p => p[1]))], [1, 12]);
  assert.ok(front.every(p => p[2] == -10.5));
});
test('a round front gives no line', () => {
  const round = Array.from({ length: 20 }, (_, i) => [8 * Math.cos(i / 6), 8 * Math.sin(i / 6)]);
  assert.equal(cutLine(grid(0, 10), grid(10, 16), round), null);
});
