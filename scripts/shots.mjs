// Photographs the fixed test views. Usage: npm run build && npm run shots -- [--dist dist] [--out shots] [name ...]
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { dist: { type: 'string', default: 'dist' }, out: { type: 'string', default: 'shots' } },
});
const all = JSON.parse(await readFile(new URL('../src/shots.json', import.meta.url), 'utf8')).map(s => s.name);
const names = positionals.length ? positionals : all;
const chrome = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && existsSync(p));

await mkdir(values.out, { recursive: true });
const server = await preview({
  build: { outDir: values.dist },
  preview: { port: 4179, strictPort: true },
  logLevel: 'warn',
});
const browser = await chromium.launch({
  ...(chrome ? { executablePath: chrome } : { channel: 'chrome' }),
  args: process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [],
});
let failed = 0;
for (const name of names) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }),
    began = Date.now(),
    errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(`http://localhost:4179/?shot=${name}`);
    await page.waitForFunction(() => document.body.dataset.shot, null, { timeout: 240_000 });
    const state = await page.evaluate(() => document.body.dataset.shot);
    await page.screenshot({ path: `${values.out}/${name}.png`, timeout: 120_000 });
    if (state != 'ready') throw new Error(state);
    if (errors.length) throw new Error(errors[0]);
    console.log(`${name}: ${((Date.now() - began) / 1000).toFixed(1)} s`);
  } catch (e) {
    failed++;
    console.error(`${name}: ${e.message}`);
  }
  await page.close();
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
