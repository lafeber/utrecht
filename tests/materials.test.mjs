import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = p => JSON.parse(readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')),
  { textures, skies } = read('materials.json'),
  scans = read('assets/scans/scans.json'),
  credits = JSON.stringify(read('credits.json')),
  there = f => existsSync(new URL(`../src/assets/scans/${f}`, import.meta.url));

test('every surface has its scans, its mean colour and a credit', () => {
  for (const { id, from, relief } of textures) {
    assert.ok(!relief || there(`${id}_h.avif`), id);
    assert.ok(there(`${id}_a.avif`) && there(`${id}_n.avif`), id);
    assert.equal(scans.means[id]?.length, 3, id);
    assert.ok(
      credits.includes(`${from == 'ambientCG' ? 'ambientcg' : 'polyhaven'}.com/a/${id}"`),
      `${id} is not credited`,
    );
  }
});
test('every sky has its photo and a credit', () => {
  for (const { id } of skies) {
    assert.ok(there(`${id}.webp`) && scans.skies[id].range > 0, id);
    assert.ok(credits.includes(`polyhaven.com/a/${id}"`), `${id} is not credited`);
  }
});
