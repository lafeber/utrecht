// Trees with their species, photographed leaves, and the lines of public transport. Writes them, made small, to <out>.
// Usage: node scripts/life.mjs <out>. Needs curl and unzip.
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import sharp from 'sharp';

const out = process.argv[2] ?? 'life',
  [X0, Y0, X1, Y1] = [677 * 200, 2272 * 200, 694 * 200, 2286 * 200];
mkdirSync(out, { recursive: true });
const json = async u => {
  for (let i = 0; ; i++)
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return await r.json();
    } catch (e) {
      if (i > 2) throw e;
      await new Promise(r => setTimeout(r, 2000));
    }
};

// --- trees: place, genus and year of planting, from the tree map of the city
{
  const base = 'https://services-eu1.arcgis.com/SMnoOtmU2UWf0vRp/arcgis/rest/services/bomenkaart_2026/FeatureServer',
    id = (await json(`${base}?f=json`)).layers[0].id,
    trees = [],
    kinds = {};
  for (let offset = 0; ; offset += 2000) {
    const q = new URLSearchParams({
        where: '1=1',
        outFields: 'Wetenschap,plantjaar',
        f: 'json',
        outSR: 28992,
        inSR: 28992,
        geometry: [X0, Y0, X1, Y1].join(','),
        geometryType: 'esriGeometryEnvelope',
        orderByFields: 'OBJECTID',
        resultOffset: offset,
        resultRecordCount: 2000,
      }),
      j = await json(`${base}/${id}/query?${q}`);
    for (const { attributes: a, geometry: g } of j.features) {
      const name = (a.Wetenschap ?? '').split(' ').slice(0, 2).join(' ');
      kinds[name] = (kinds[name] ?? 0) + 1;
      trees.push([Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, a.Wetenschap ?? '', a.plantjaar ?? 0]);
    }
    if (!j.exceededTransferLimit) break;
  }
  writeFileSync(`${out}/trees.json`, JSON.stringify(trees));
  writeFileSync(
    `${out}/kinds.txt`,
    Object.entries(kinds)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${n} ${k}`)
      .join('\n'),
  );
  console.log(trees.length, 'trees');
}

// --- leaves: colour with its cut-out, 1024 pixels
for (const n of [1, 2, 3, 4, 5, 9, 10, 14, 16, 18, 22, 23, 24, 25, 29, 21, 8]) {
  const id = `LeafSet${String(n).padStart(3, '0')}`,
    tmp = `/tmp/${id}`;
  try {
    execSync(
      `curl -sfL -A github.com/lafeber/utrecht -o ${tmp}.zip 'https://ambientcg.com/get?file=${id}_1K-JPG.zip' && mkdir -p ${tmp} && unzip -qo ${tmp}.zip -d ${tmp}`,
    );
    const f = k => `${tmp}/${readdirSync(tmp).find(v => v.includes(k))}`,
      a = await sharp(f('Opacity')).resize(1024, 1024, { fit: 'fill' }).greyscale().raw().toBuffer();
    // first the colours alone: sharp would take the new channel away again with the old one
    const c = await sharp(f('Color')).resize(1024, 1024, { fit: 'fill' }).removeAlpha().raw().toBuffer(),
      raw = { width: 1024, height: 1024 };
    await sharp(c, { raw: { ...raw, channels: 3 } })
      .joinChannel(a, { raw: { ...raw, channels: 1 } })
      .webp({ quality: 88 })
      .toFile(`${out}/${id}.webp`);
  } catch (e) {
    console.log('no', id, e.message.slice(0, 200));
  }
  rmSync(tmp, { recursive: true, force: true });
}

// --- buses, trams and trains: their lines through the area and when they enter it, on an ordinary Tuesday
{
  const zip = '/tmp/gtfs.zip';
  execSync(`curl -sfL --max-time 1200 -A github.com/lafeber/utrecht -o ${zip} https://gtfs.ovapi.nl/nl/gtfs-nl.zip`);
  const table = async (file, fn) => {
    const p = spawn('unzip', ['-p', zip, file]);
    let head;
    for await (const l of createInterface({ input: p.stdout })) {
      const v = l.includes('"') ? [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1]) : l.split(',');
      if (!head) head = Object.fromEntries(v.map((k, i) => [k.replace(/^\uFEFF/, '').trim(), i]));
      else fn(v, head);
    }
  };
  // RD from latitude and longitude, the usual approximation; good to half a metre here
  const rd = (lat, lon) => {
    const p = 0.36 * (lat - 52.1551744),
      l = 0.36 * (lon - 5.38720621),
      K = [
        [0, 1, 190094.945],
        [1, 1, -11832.228],
        [2, 1, -114.221],
        [0, 3, -32.391],
        [1, 0, -0.705],
        [3, 1, -2.34],
        [1, 3, -0.608],
        [0, 2, -0.008],
        [2, 3, 0.148],
      ],
      L = [
        [1, 0, 309056.544],
        [0, 2, 3638.893],
        [2, 0, 73.077],
        [1, 2, -157.984],
        [3, 0, 59.788],
        [0, 1, 0.433],
        [2, 2, -6.439],
        [1, 1, -0.032],
        [0, 4, 0.092],
        [1, 4, -0.054],
      ],
      f = k => k.reduce((s, [a, b, c]) => s + c * p ** a * l ** b, 0);
    return [155000 + f(K), 463000 + f(L)];
  };
  const inside = ([x, y], m = 0) => x > X0 - m && x < X1 + m && y > Y0 - m && y < Y1 + m;
  const day = new Date();
  do day.setDate(day.getDate() + 1);
  while (day.getDay() != 2 || day.getDate() < 5);
  const date = day.toISOString().slice(0, 10).replaceAll('-', ''),
    services = new Set(),
    routes = new Map(),
    shapes = new Map(),
    stops = new Map(),
    trips = new Map();
  await table(
    'calendar_dates.txt',
    (v, h) => v[h.date] == date && v[h.exception_type] == '1' && services.add(v[h.service_id]),
  );
  await table('routes.txt', (v, h) =>
    routes.set(v[h.route_id], { name: v[h.route_short_name], type: +v[h.route_type], by: v[h.agency_id] }),
  );
  await table('stops.txt', (v, h) => {
    const p = rd(+v[h.stop_lat], +v[h.stop_lon]);
    if (inside(p)) stops.set(v[h.stop_id], { at: p, name: v[h.stop_name] });
  });
  await table('shapes.txt', (v, h) => {
    const p = rd(+v[h.shape_pt_lat], +v[h.shape_pt_lon]);
    if (!inside(p, 500)) return;
    const id = v[h.shape_id];
    if (!shapes.has(id)) shapes.set(id, []);
    shapes.get(id).push([+v[h.shape_pt_sequence], ...p]);
  });
  await table('trips.txt', (v, h) => {
    if (services.has(v[h.service_id]) && shapes.has(v[h.shape_id]))
      trips.set(v[h.trip_id], {
        shape: v[h.shape_id],
        route: v[h.route_id],
        to: v[h.trip_headsign],
        t: null,
        stops: [],
      });
  });
  await table('stop_times.txt', (v, h) => {
    const t = trips.get(v[h.trip_id]),
      s = t && stops.get(v[h.stop_id]);
    if (!s) return;
    const [a, b, c] = (v[h.departure_time] || v[h.arrival_time]).split(':').map(Number);
    t.stops.push([a * 3600 + b * 60 + c, s]);
  });
  const lines = new Map();
  for (const t of trips.values()) {
    if (!t.stops.length) continue;
    t.stops.sort((a, b) => a[0] - b[0]);
    const pts = shapes.get(t.shape).sort((a, b) => a[0] - b[0]),
      r = routes.get(t.route),
      k = `${t.shape}`;
    if (!lines.has(k)) {
      const line = [];
      for (const [, x, y] of pts) {
        const q = line.at(-1);
        if (!q || Math.hypot(x - q[0], y - q[1]) > 4) line.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
      }
      lines.set(k, {
        name: r.name,
        type: r.type,
        by: r.by,
        to: t.to,
        line,
        stops: t.stops.map(([, s]) => s.at.map(v => Math.round(v))),
        at: [],
      });
    }
    lines.get(k).at.push(t.stops[0][0]);
  }
  const list = [...lines.values()].filter(l => l.line.length > 3 && l.at.length > 3);
  for (const l of list) l.at.sort((a, b) => a - b);
  writeFileSync(`${out}/lines.json`, JSON.stringify({ date, lines: list }));
  console.log(
    date,
    services.size,
    'services',
    list.length,
    'lines',
    list.reduce((s, l) => s + l.at.length, 0),
    'rides',
  );
}

// who made the new scans
for (const id of [
  'bark_brown_02',
  'bark_platanus',
  'forest_leaves_02',
  'snow_02',
  'qwantani_sunrise_puresky',
  'qwantani_dusk_2_puresky',
  'kloofendal_overcast_puresky',
  'kloofendal_misty_morning_puresky',
]) {
  const i = await json(`https://api.polyhaven.com/info/${id}`);
  console.log('by', id, Object.keys(i.authors).join(', '), JSON.stringify(i.dimensions ?? ''));
}
