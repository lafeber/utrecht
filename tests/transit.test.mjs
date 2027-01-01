import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { along, measure } from '../src/life/lines.js';
import { FLEET, model, PARTS } from '../src/props/transit.js';

test('every part of a vehicle has walls, seats where one can walk, and no broken corners', () => {
  for (const name of PARTS) {
    const m = model(name),
      { position, normal, aDoor } = m.body.attributes;
    assert.ok(position.count > 1000 && position.count / 3 < 12000, name);
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), name);
    assert.equal(aDoor.count, position.count);
    assert.ok(m.seats.length > 8, name);
    for (const [x, z] of m.seats)
      assert.ok(Math.abs(x) < m.wide / 2 && z > m.room[0] - 0.5 && z < m.room[1] + 0.5, `${name} ${z}`);
    m.body.computeBoundingBox();
    const { min, max } = m.body.boundingBox;
    assert.ok(max.z - min.z < m.long + 1.2 && max.x < m.wide / 2 + 0.25 && min.y > -0.01, name);
  }
  for (const f of Object.values(FLEET)) for (const [n] of f.parts) assert.ok(PARTS.includes(n));
});
test('a ride tells which stop comes next, and waits there', () => {
  const { lines, names } = JSON.parse(readFileSync(new URL('../src/assets/lines.json', import.meta.url))),
    l = measure(
      lines.find(l => l.type == 3 && l.stops.length > 8),
      [136800, 455860],
      names,
    );
  assert.equal(l.halts.length, l.stops.length);
  assert.ok(l.halts.every(Boolean));
  let was = -1,
    waited = 0;
  for (let t = 0; ; t += 0.5) {
    const s = along(l, t, 7, 15);
    if (!s) break;
    assert.ok(s.stop >= was);
    was = s.stop;
    if (!s.v && s.wait > 0) waited += 0.5;
  }
  assert.equal(was, l.stops.length);
  assert.ok(Math.abs(waited - 15 * l.stops.length) < 2 * l.stops.length);
});
