import assert from 'node:assert/strict';
import { test } from 'node:test';
import { swimStep, EYES } from '../src/player/swim.js';
import { DT, Field } from '../src/water/field.js';

// a canal of 14 m wide between two quays, along z
const canal = () => {
  const f = new Field();
  for (let j = 0; j < f.n; j++)
    for (let i = 0; i < f.n; i++) f.wet[j * f.n + i] = Math.abs((i + 0.5) * f.cell - 16) < 7 ? 1 : 0;
  return f;
};
test('a splash runs to the quay and comes back', () => {
  const f = canal(),
    seen = [];
  f.drop(16, 16, 0.6, 0.6);
  for (let i = 0; i < 60 * 7; i++) {
    f.step();
    seen.push(Math.abs(f.at(16, 16)));
  }
  const most = (a, b) => Math.max(...seen.slice(a * 60, b * 60));
  assert.ok(most(0, 0.5) > 0.1, 'high at first');
  // 7 m there and 7 m back at 2.6 m/s is 5.4 s: by then the middle, which had come to rest, moves again
  assert.ok(most(5, 6.4) > most(3.6, 4.6) * 1.5, `${most(5, 6.4)} against ${most(3.6, 4.6)}`);
});
test('waves stay finite, die out, and stay off the land', () => {
  const f = canal();
  for (let i = 0; i < 40; i++) f.drop(12 + (i % 8), 14 + (i % 5), 0.5, 0.7);
  for (let i = 0; i < 60 * 60; i++) f.step();
  assert.ok(f.h.every(v => Math.abs(v) < 0.02));
  assert.ok(f.h.every((v, o) => f.wet[o] || v == 0));
});
test('waves keep their place when the square moves along', () => {
  const f = canal();
  f.drop(16, 16, 0.6, 0.5);
  for (let i = 0; i < 30; i++) f.step();
  const before = f.at(17.3, 15.2);
  f.shift(32, -32);
  assert.ok(Math.abs(f.at(17.3, 15.2) - before) < 1e-6);
});
test('a jump from a bridge goes deep, comes up, and ends with the eyes above water', () => {
  const b = { y: 0, vx: 0, vy: -9, vz: 0 },
    still = { x: 0, z: 0, up: 0 };
  let low = 0;
  for (let i = 0; i < 60 * 12; i++) {
    swimStep(b, 0, -1.9 - 1.75, still, false, DT);
    low = Math.min(low, b.y + EYES);
  }
  assert.ok(low < -0.5, `the eyes went to ${low}`);
  assert.ok(b.y + EYES > 0.05 && b.y + EYES < 0.2, `the eyes ended at ${b.y + EYES}`);
  assert.ok(Math.abs(b.vy) < 0.02);
});
test('a swimmer is slow to start, and glides on', () => {
  const b = { y: -1.6, vx: 0, vy: 0, vz: 0 },
    go = { x: 1, z: 0, up: 0 };
  for (let i = 0; i < 12; i++) swimStep(b, 0, -9, go, false, DT);
  assert.ok(b.vx < 0.7);
  for (let i = 0; i < 300; i++) swimStep(b, 0, -9, go, false, DT);
  const top = b.vx;
  assert.ok(top > 1 && top < 1.8);
  for (let i = 0; i < 30; i++) swimStep(b, 0, -9, { x: 0, z: 0, up: 0 }, false, DT);
  assert.ok(b.vx > top * 0.35 && b.vx < top);
});
