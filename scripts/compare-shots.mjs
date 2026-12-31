// Puts two sets of test views side by side. Usage: node scripts/compare-shots.mjs before after out [address of out]
// Writes out/<name>.jpg and out/README.md. Without a "before" the new view stands alone.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import sharp from 'sharp';

const [before, after, out, base = '.'] = process.argv.slice(2),
  W = 1280,
  H = 720;
const names = JSON.parse(await readFile(new URL('../src/shots.json', import.meta.url), 'utf8')).map(s => s.name);
const raw = p => sharp(p).resize(W, H).ensureAlpha().raw().toBuffer();
await mkdir(out, { recursive: true });
const md = ['### Test views', '', 'Left: before. Right: this branch.', ''];
for (const name of names) {
  const a = join(before, `${name}.png`),
    b = join(after, `${name}.png`);
  if (!existsSync(b)) {
    md.push(`**${name}**: no picture, see the log`, '');
    continue;
  }
  const had = existsSync(a);
  let note = 'new';
  if (had)
    note = `${((pixelmatch(await raw(a), await raw(b), null, W, H, { threshold: 0.1 }) / (W * H)) * 100).toFixed(1)}% of the pixels changed`;
  const half = p =>
    sharp(p)
      .resize(W / 2, H / 2)
      .toBuffer();
  const parts = had
    ? [
        { input: await half(a), left: 0, top: 0 },
        { input: await half(b), left: W / 2, top: 0 },
      ]
    : [{ input: await half(b), left: 0, top: 0 }];
  await sharp({ create: { width: had ? W : W / 2, height: H / 2, channels: 3, background: '#fff' } })
    .composite(parts)
    .jpeg({ quality: 85 })
    .toFile(join(out, `${name}.jpg`));
  md.push(`**${name}**: ${note}`, `![${name}](${base}/${name}.jpg)`, '');
}
await writeFile(join(out, 'README.md'), md.join('\n'));
