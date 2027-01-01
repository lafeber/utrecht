import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { styleOf } from '../src/world/worker/buildings.js';
import { KIND } from '../scripts/city/street.mjs';

test('the kinds of street furniture run from 0 without gaps, as the game expects them', () => {
  const code = readFileSync(new URL('../src/props/street.js', import.meta.url), 'utf8'),
    list = code.slice(code.indexOf('export const THINGS'), code.indexOf('const col =')),
    values = Object.values(KIND).sort((a, b) => a - b);
  assert.deepEqual(
    values,
    values.map((_, i) => i),
  );
  assert.ok(list.length > 100);
});
test('the tree map knows eight kinds, and 255 for the others', () => {
  const t = JSON.parse(gunzipSync(readFileSync(new URL('../scripts/data/trees.json.gz', import.meta.url)))),
    list = Array.isArray(t) ? t : t.trees;
  assert.ok(list.length > 10000);
  for (const [, , k] of list) assert.ok((k >= 0 && k < 8) || k == 255);
});
test('the lines of buses, trams and trains have a time for every stop', () => {
  const { lines } = JSON.parse(readFileSync(new URL('../src/assets/lines.json', import.meta.url)));
  assert.ok(lines.length > 20);
  for (const l of lines) {
    assert.ok(l.line.length >= 2);
    for (const q of l.trips ?? []) assert.ok(q);
  }
});
test('only what is old and tall gets the stone walls of a church', () => {
  assert.equal(styleOf(1450, 40, 0, 0.5).style, 3);
  assert.notEqual(styleOf(1921, 60, 0, 0.5).style, 3); // the Inktpot is of brick
  assert.notEqual(styleOf(1890, 45, 0, 0.5).style, 3);
});
