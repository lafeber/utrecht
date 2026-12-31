import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack, unpack } from '../src/world/format.js';

test('a tile comes back as it went in', () => {
  const arrays = { a: new Uint8Array([1, 2, 3]), b: new Int16Array([-5, 300]), c: new Float32Array([0.5]) },
    out = unpack(pack({ v: 1, tx: 3 }, arrays).buffer);
  assert.equal(out.tx, 3);
  assert.deepEqual(out.arrays, arrays);
});
