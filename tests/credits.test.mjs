import assert from 'node:assert/strict';
import { test } from 'node:test';
import { problems, toMarkdown } from '../scripts/credits.mjs';

const item = { name: 'Brick', by: 'Someone', url: 'https://example.org', licence: 'CC0 1.0', changes: 'Resized.' };
const credits = extra => ({ sections: [{ title: 'Surfaces', items: [{ ...item, ...extra }] }] });

test('an asset without a credit is reported', () => {
  assert.deepEqual(problems(credits(), ['textures/brick.png'], []), ['assets/textures/brick.png is not credited']);
  assert.deepEqual(problems(credits({ files: ['textures/brick.png'] }), ['textures/brick.png'], []), []);
});
test('a credit for a missing file, a missing licence or an uncredited package is reported', () => {
  assert.equal(problems(credits({ files: ['models/gone.glb'], licence: '' }), [], ['three']).length, 3);
});
test('the Markdown names maker, licence and changes', () => {
  assert.match(toMarkdown(credits()), /\[Brick\]\(https:\/\/example\.org\) by Someone\. CC0 1\.0\. Resized\./);
});
