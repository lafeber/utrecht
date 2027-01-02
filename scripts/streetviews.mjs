// Lists the open street photos of Mapillary in the centre: where each was taken, which way it looks, and when. No pictures.
// Usage: MAPILLARY_TOKEN=... node scripts/streetviews.mjs <out.json>. The list and the photos are CC BY-SA 4.0, Mapillary.
import { writeFileSync } from 'node:fs';
import { toRd } from './rd.mjs';

const token = process.env.MAPILLARY_TOKEN;
if (!token) {
  console.error('MAPILLARY_TOKEN is not set');
  process.exit(1);
}
const BOX = [5.0995, 52.0735, 5.1505, 52.1035],
  MOST = 2000,
  FIELDS =
    'id,computed_geometry,geometry,computed_compass_angle,compass_angle,captured_at,camera_type,width,height,sequence',
  found = new Map();
let calls = 0,
  failed = 0,
  full = 0;
/** One question; the token goes in a header, so it does not end up in an error message. */
async function ask(box) {
  for (let i = 0; i < 6; i++) {
    calls++;
    try {
      const r = await fetch(
        `https://graph.mapillary.com/images?fields=${FIELDS}&limit=${MOST}&bbox=${box.map(v => v.toFixed(6)).join(',')}`,
        { headers: { authorization: `OAuth ${token}` }, signal: AbortSignal.timeout(60000) },
      );
      const j = await r.json();
      if (r.ok) return j.data ?? [];
      console.error(r.status, j.error?.message?.slice(0, 120));
      if (r.status == 401 || r.status == 403 || j.error?.code == 190) process.exit(1);
    } catch (e) {
      console.error(e.name);
    }
    await new Promise(r => setTimeout(r, 1500 * 2 ** i));
  }
  return null;
}
/** Asks for a box, and for its quarters when there is too much in it. */
async function look([x0, y0, x1, y1], deep = 0) {
  const list = await ask([x0, y0, x1, y1]);
  if ((!list || list.length >= MOST) && deep < 5) {
    const x = (x0 + x1) / 2,
      y = (y0 + y1) / 2;
    for (const b of [
      [x0, y0, x, y],
      [x, y0, x1, y],
      [x0, y, x, y1],
      [x, y, x1, y1],
    ])
      await look(b, deep + 1);
    return;
  }
  if (!list) return void failed++;
  if (list.length >= MOST) full++;
  for (const p of list) found.set(p.id, p);
}
const boxes = [],
  [dx, dy] = [0.003, 0.0018];
for (let x = BOX[0]; x < BOX[2]; x += dx) for (let y = BOX[1]; y < BOX[3]; y += dy) boxes.push([x, y, x + dx, y + dy]);
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (boxes.length) await look(boxes.pop());
  }),
);
const sequences = [],
  list = [];
for (const p of found.values()) {
  const at = (p.computed_geometry ?? p.geometry)?.coordinates;
  if (!at) continue;
  const [x, y] = toRd(at[1], at[0]),
    s = sequences.indexOf(p.sequence);
  list.push([
    p.id,
    Math.round(x * 10) / 10,
    Math.round(y * 10) / 10,
    Math.round(p.computed_compass_angle ?? p.compass_angle ?? -1),
    +new Date(p.captured_at).toISOString().slice(0, 7).replace('-', ''),
    p.camera_type == 'spherical' || p.camera_type == 'equirectangular' ? 1 : 0,
    p.width ?? 0,
    p.computed_geometry ? 1 : 0,
    s < 0 ? sequences.push(p.sequence) - 1 : s,
  ]);
}
writeFileSync(
  process.argv[2],
  JSON.stringify({
    from: 'Mapillary, CC BY-SA 4.0',
    fields: ['id', 'x', 'y', 'angle', 'month', 'panorama', 'width', 'placed', 'sequence'],
    sequences: sequences.length,
    list,
  }),
);
console.log(
  list.length,
  'photos,',
  list.filter(l => l[5]).length,
  'panoramas,',
  sequences.length,
  'sequences,',
  calls,
  'questions,',
  failed,
  'boxes failed,',
  full,
  'boxes cut off',
);
if (failed) process.exitCode = 1;
