// Puts the finished city in public/city, from the branch "city-<version>" that the workflow "City" fills.
// Without it (offline, or no such branch) the game still works: it then builds every tile live.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../src/world/format.js';

const dir = fileURLToPath(new URL('../public/city', import.meta.url)),
  repo = process.env.CITY_REPO ?? 'https://github.com/lafeber/utrecht';
let there = false;
try {
  there = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8')).v == VERSION;
} catch {
  // nothing there yet
}
if (there && !process.argv.includes('--fresh')) console.log('public/city is there already; --fresh fetches it again.');
else
  try {
    rmSync(dir, { recursive: true, force: true });
    execFileSync('git', ['clone', '-q', '--depth', '1', '-b', `city-${VERSION}`, repo, dir], { stdio: 'inherit' });
    rmSync(`${dir}/.git`, { recursive: true, force: true });
    console.log('Fetched the finished city.');
  } catch {
    console.warn('No finished city found; tiles will be built live.');
  }
