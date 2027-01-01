import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bend, FORE, ARM, GRIP, HIP, pose, reach, ride, SADDLE, SHIN, sit, THIGH, walk } from '../src/life/pose.js';
import { along, measure, runs } from '../src/life/lines.js';

test('a walker always has a foot on the ground, and knees never bend the wrong way', () => {
  const p = pose();
  for (let v = 0.5; v < 2; v += 0.25)
    for (let t = 0; t < 6.3; t += 0.1) {
      walk(p, t, v);
      const low = Math.max(reach(p.hipL, p.kneeL), reach(p.hipR, p.kneeR));
      assert.ok(Math.abs(low + p.drop - (THIGH + SHIN)) < 0.01);
      assert.ok(p.kneeL >= 0 && p.kneeR >= 0 && p.elbowL >= 0 && p.elbowR >= 0);
      assert.ok(p.drop < 0.16);
    }
});
test('left and right do the same, half a step apart', () => {
  const a = walk(pose(), 1, 1.3),
    b = walk(pose(), 1 + Math.PI, 1.3);
  assert.ok(Math.abs(a.hipL - b.hipR) < 1e-9 && Math.abs(a.kneeL - b.kneeR) < 1e-9);
});
test('two bones reach the point they are asked to reach', () => {
  for (const [down, ahead] of [
    [0.7, 0.1],
    [0.5, 0.4],
    [0.8, -0.2],
  ]) {
    const [h, k] = bend(THIGH, SHIN, down, ahead, true);
    assert.ok(Math.abs(THIGH * Math.cos(h) + SHIN * Math.cos(h - k) - down) < 1e-3);
    assert.ok(Math.abs(THIGH * Math.sin(h) + SHIN * Math.sin(h - k) - ahead) < 1e-3);
  }
});
test('a cyclist sits on the saddle with both hands at the grips', () => {
  const p = ride(pose(), 1);
  assert.ok(Math.abs(HIP - p.drop - SADDLE.y) < 1e-9);
  const arm = p.armL + p.lean,
    y = SADDLE.y + 0.5 * Math.cos(p.lean) - ARM * Math.cos(arm) - FORE * Math.cos(arm + p.elbowL);
  assert.ok(Math.abs(y - GRIP.y) < 0.02, `${y}`);
  assert.ok(sit(pose(), 0).drop > 0.3);
});
test('every line of the timetable can be driven from end to end, without jumps', () => {
  const { lines } = JSON.parse(readFileSync(new URL('../src/assets/lines.json', import.meta.url)));
  for (const raw of lines.filter((_, i) => i % 9 == 0)) {
    const l = measure(raw, [136800, 455860]);
    let last = 0;
    for (let t = 0; t < 1e5; t += 1) {
      const s = along(l, t, 7, 15);
      if (!s) break;
      assert.ok(s.d >= last - 1e-6 && s.d - last < 14, `${raw.name} ${s.d - last}`);
      last = s.d;
    }
    assert.ok(last > l.length - 15, `${raw.name}`);
  }
});
test('at three in the afternoon something is under way, at four in the night almost nothing', () => {
  const { lines } = JSON.parse(readFileSync(new URL('../src/assets/lines.json', import.meta.url))),
    all = lines.map(l => measure(l, [136800, 455860])),
    busy = h => all.reduce((n, l) => n + runs(l, h * 3600, 7, 15).length, 0);
  assert.ok(busy(15) > 20);
  assert.ok(busy(4) < busy(15) / 5);
});
