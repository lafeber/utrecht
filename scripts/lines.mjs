// Buses, trams and trains: their lines through the area, their stops, and when they enter it, on an ordinary Tuesday.
// Usage: node scripts/lines.mjs <out.json>; copy the result to src/assets/lines.json. Needs curl and unzip. From the GTFS of OVapi, CC0.
import { execSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { toRd } from './rd.mjs';

const out = process.argv[2],
  MID = [136800, 455860],
  [X0, Y0, X1, Y1] = [677 * 200, 2272 * 200, 694 * 200, 2286 * 200];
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
  const p = toRd(+v[h.stop_lat], +v[h.stop_lon]);
  if (inside(p)) stops.set(v[h.stop_id], { at: p, name: v[h.stop_name] });
});
await table('shapes.txt', (v, h) => {
  const p = toRd(+v[h.shape_pt_lat], +v[h.shape_pt_lon]);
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
      stops: t.stops.map(([, s]) => s.at),
      names: t.stops.map(([, s]) => s.name),
      at: [],
    });
  }
  lines.get(k).at.push(t.stops[0][0]);
}
const list = [...lines.values()].filter(l => l.line.length > 3 && l.at.length > 3);
const names = [],
  flat = (pts, k) => pts.flatMap(p => p.map((v, i) => Math.round((v - MID[i]) * k) / k));
const index = n => (names.includes(n) ? names.indexOf(n) : names.push(n) - 1);
const packed = list
  .sort((a, b) => a.type - b.type || (a.name < b.name ? -1 : 1))
  .map(l => {
    let was = 0;
    return {
      name: l.name,
      type: l.type,
      to: l.to,
      line: flat(l.line, 2),
      stops: flat(l.stops, 1),
      names: l.names.map(index),
      // minutes since the one before
      at: l.at
        .sort((a, b) => a - b)
        .map(t => {
          const m = Math.round(t / 60),
            d = m - was;
          was = m;
          return d;
        }),
    };
  });
writeFileSync(out, JSON.stringify({ from: 'GTFS, OVapi, CC0', date, names, lines: packed }));
console.log(date, packed.length, 'lines', names.length, 'stops');
