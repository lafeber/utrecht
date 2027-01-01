// Measures the fixed ride on the three levels of quality. Usage: npm run build && node scripts/ride.mjs [pictures]
// Without a graphics card the times say nothing; the numbers of draw calls and triangles do.
import { existsSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const n = +(process.argv[2] ?? 12),
  chrome = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(p => p && existsSync(p)),
  server = await preview({ build: { outDir: 'dist' }, preview: { port: 4178, strictPort: true }, logLevel: 'warn' }),
  browser = await chromium.launch({
    ...(chrome ? { executablePath: chrome } : { channel: 'chrome' }),
    args: process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [],
  }),
  rows = [];
// draw calls and millions of triangles that a level may take at most
const LIMIT = { high: [750, 6.5], medium: [650, 5], low: [450, 3.5] };
let over = false;
for (const level of Object.keys(LIMIT)) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://localhost:4178/?ride=${n}&level=${level}`);
  await page.waitForFunction(() => document.body.dataset.ride, null, { timeout: 600_000 });
  const r = JSON.parse(await page.evaluate(() => document.body.dataset.ride)),
    bad = r.callsMax > LIMIT[level][0] || r.trianglesMax / 1e6 > LIMIT[level][1];
  over ||= bad;
  rows.push(
    `| ${level} | ${r.calls} (${r.callsMax}) | ${(r.triangles / 1e6).toFixed(1)} M (${(r.trianglesMax / 1e6).toFixed(1)} M) | ${LIMIT[level][0]}, ${LIMIT[level][1]} M | ${bad ? 'too much' : 'fine'} |`,
  );
  console.log(rows.at(-1));
  await page.close();
}
await browser.close();
await server.close();
const text = `| Level | Draw calls: middle (most) | Triangles: middle (most) | Limit | |\n| --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`;
console.log(text);
writeFileSync('ride.md', text);
process.exit(over ? 1 : 0);
