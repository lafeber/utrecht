// Writes CREDITS.md from src/credits.json. With --check it only verifies:
// CREDITS.md is up to date and every model, texture and shipped package is credited.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = p => readFile(new URL(p, root), 'utf8');

export function toMarkdown({ sections }) {
  const line = i =>
    `- [${i.name}](${i.url}) by ${i.by}. ${i.licence}.` +
    (i.changes ? ` ${i.changes}` : '') +
    (i.files ? ` Files: ${i.files.map(f => `\`${f}\``).join(', ')}.` : '');
  return `# Credits\n\n<!-- Made by "npm run credits" from src/credits.json. Edit that file. -->\n\n${sections
    .map(s => `## ${s.title}\n\n${s.items.map(line).join('\n')}`)
    .join('\n\n')}\n`;
}

/** Returns the problems found: missing fields, uncredited files, uncredited packages. */
export function problems({ sections }, files, packages) {
  const items = sections.flatMap(s => s.items),
    out = [];
  for (const i of items)
    for (const k of ['name', 'by', 'url', 'licence']) if (!i[k]) out.push(`"${i.name}" has no ${k}`);
  for (const i of items) if (i.files && !i.changes) out.push(`"${i.name}" does not say what was changed`);
  const named = new Set(items.flatMap(i => i.files ?? []));
  for (const f of files) if (!named.has(f)) out.push(`assets/${f} is not credited`);
  for (const f of named) if (!files.includes(f)) out.push(`assets/${f} is credited but does not exist`);
  for (const p of packages) if (!items.some(i => i.package == p)) out.push(`package ${p} is not credited`);
  return out;
}

if (process.argv[1] == fileURLToPath(import.meta.url)) {
  const credits = JSON.parse(await read('src/credits.json')),
    pkg = JSON.parse(await read('package.json')),
    files = [];
  for (const dir of ['models', 'textures'])
    for (const f of await readdir(new URL(`assets/${dir}`, root))) if (!f.startsWith('.')) files.push(`${dir}/${f}`);
  const bad = problems(credits, files, Object.keys(pkg.dependencies)),
    md = toMarkdown(credits);
  if (!process.argv.includes('--check')) await writeFile(new URL('CREDITS.md', root), md);
  else if ((await read('CREDITS.md').catch(() => '')) != md)
    bad.push('CREDITS.md is out of date: run "npm run credits"');
  if (bad.length) {
    console.error(bad.join('\n'));
    process.exit(1);
  }
  console.log('Credits are complete.');
}
