import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishWalls, joinWalls, styleOf, surface } from '../src/world/worker/buildings.js';

// a wall in the plane z = 0 that faces +z, from x0 to x1 and y0 to y1
const wall = (x0, x1, y0, y1) => [
  [
    [x0, y0, 0],
    [x1, y0, 0],
    [x1, y1, 0],
    [x0, y1, 0],
  ],
];
const make = (style, ...walls) => {
  const S = { ...styleOf(1900, 10, 0, 0.3), style },
    B = { pos: [], nor: [], col: [], uv: [], par: [] };
  for (const w of walls) surface(w, S, B);
  return [S, B];
};

test('strips of one facade become one wall, with one width for all windows', () => {
  const [S, B] = make(0, wall(0, 4, -0.2, 9), wall(4, 10, -0.2, 9));
  assert.equal(joinWalls(S.walls).length, 1);
  finishWalls(S, B, () => ({ h: 0, walk: true }));
  assert.deepEqual([...new Set(B.par.filter((_, i) => i % 4 == 0))], [10]);
});
test('a wall that is much lower stays on its own', () => {
  const [S] = make(0, wall(0, 4, -0.2, 9), wall(4, 10, -0.2, 3));
  assert.equal(joinWalls(S.walls).length, 2);
});
test('only fronts on the street get a door', () => {
  for (const street of [true, false]) {
    const [S, B] = make(0, wall(0, 6, -0.2, 9));
    finishWalls(S, B, () => ({ h: 0, walk: street }));
    assert.equal(Math.floor(B.par[3] / 16) % 2 == 1, street);
    assert.equal(S.fronts.length, street ? 1 : 0);
  }
});
test('upper walls are blank, except on church towers', () => {
  for (const [style, height] of [
    [0, 0],
    [3, 40],
  ]) {
    const [S, B] = make(style, wall(0, 6, 40, 80));
    finishWalls(S, B, () => ({ h: 0, walk: false }));
    assert.equal(B.par[1], height);
  }
});

test('a passage is left out of the wall', () => {
  const [S, B] = make(0, wall(0, 10, -0.2, 9)),
    gate = x => (x > 3 && x < 6 ? 4 : null);
  finishWalls(S, B, () => ({ h: 0, walk: true }), gate);
  // no triangle has its middle in the opening
  for (let i = 0; i < B.pos.length; i += 9) {
    const x = (B.pos[i] + B.pos[i + 3] + B.pos[i + 6]) / 3,
      y = (B.pos[i + 1] + B.pos[i + 4] + B.pos[i + 7]) / 3;
    assert.ok(!(x > 3.3 && x < 5.7 && y < 3.9), `${x}, ${y}`);
  }
});
