import test from 'node:test';
import assert from 'node:assert/strict';
import { BOATS, bounce, hull, sailStep } from '../src/water/hull.js';

const flat = () => 0,
  sail = (kind, seconds, go, water = flat) => {
    const b = hull(kind, 0, 0, 0, 0);
    for (let t = 0; t < seconds * 60; t++) sailStep(b, water, typeof go == 'function' ? go(t / 60, b) : go, 1 / 60);
    return b;
  };
test('a boat lies still on flat water, and comes back to rest after a push', () => {
  for (const k of Object.keys(BOATS)) {
    const b = hull(k, 0, 0, 0, 0.15);
    b.vr = 0.4;
    for (let i = 0; i < 60 * 30; i++) sailStep(b, flat, {}, 1 / 60);
    assert.ok(Math.abs(b.y) < 0.01 && Math.abs(b.r) < 0.01 && Math.abs(b.p) < 0.01, k);
  }
});
test('the three boats feel different: speed, turning, balance', () => {
  const v = k => sail(k, 20, t => ({ push: k == 'canoe' ? (t % 0.82 < 0.47 ? 0.75 : 0) : 1 })).vz; // a paddle is half the time in the air
  assert.ok(v('sloop') > v('canoe') && v('pedalo') > 1, `${v('sloop')} ${v('canoe')} ${v('pedalo')}`);
  const spin = k => sail(k, 8, { push: 0.8, rudder: 1, side: k == 'canoe' ? 60 : 0 }).va;
  assert.ok(spin('canoe') > spin('pedalo') && spin('pedalo') > spin('sloop'));
  // only the canoe goes over when one keeps leaning
  const over = k => sail(k, 6, { lean: 1 }).over;
  assert.deepEqual([over('canoe'), over('pedalo'), over('sloop')], [true, false, false]);
  // and not from a short lean, or from waves of 12 cm
  assert.equal(sail('canoe', 10, t => ({ lean: t < 0.6 ? 1 : 0 })).over, false);
  let t = 0;
  assert.equal(sail('canoe', 15, {}, x => 0.12 * Math.sin(x * 1.5 + (t += 0.0004))).over, false);
});
test('paddling on one side turns the bow to the other', () => {
  assert.ok(sail('canoe', 2, { push: 0.5, side: 60 }).a > 0.2);
  assert.ok(sail('canoe', 2, { push: 0.5, side: -60 }).a < -0.2);
});
test('a quay stops a boat and throws it back a little', () => {
  const b = hull('sloop', 0, 0, 0, 0);
  let hard = 0;
  for (let i = 0; i < 60 * 15; i++) {
    sailStep(b, flat, { push: i < 500 ? 1 : 0 }, 1 / 60);
    hard = Math.max(
      hard,
      bounce(b, (x, z) => z < 12),
    );
  }
  assert.ok(hard > 1);
  assert.ok(b.z + BOATS.sloop.half < 12.4, `${b.z}`);
});
