// Fetches the shops, cafes and other places with a name from OpenStreetMap, for the boards above their doors.
// Usage: node scripts/shops.mjs <out.json>. Only the name, the kind and the place are kept. Data: OpenStreetMap, ODbL.
import { writeFileSync } from 'node:fs';
import { toRd } from './rd.mjs';

const BOX = '52.0735,5.0995,52.1005,5.1505',
  AMENITY =
    'restaurant|cafe|bar|pub|fast_food|ice_cream|pharmacy|bank|cinema|theatre|nightclub|library|post_office|arts_centre|marketplace|biergarten',
  query = `[out:json][timeout:120];(
    nwr["name"]["shop"](${BOX});
    nwr["name"]["amenity"~"^(${AMENITY})$"](${BOX});
    nwr["name"]["tourism"~"^(hotel|hostel|museum|gallery)$"](${BOX});
    nwr["name"]["craft"](${BOX});
  );out center tags;`,
  HOSTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
let data;
for (let i = 0; !data && i < 9; i++)
  try {
    const r = await fetch(HOSTS[i % HOSTS.length], {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'user-agent': 'utrecht-on-foot (github.com/lafeber/utrecht)',
      },
      body: new URLSearchParams({ data: query }),
    });
    if (!r.ok) throw new Error(`${r.status}`);
    data = await r.json();
  } catch (e) {
    console.error(HOSTS[i % HOSTS.length], e.message);
    await new Promise(r => setTimeout(r, 8000));
  }
if (!data) process.exit(1);
const list = [];
for (const { tags: t, lat, lon, center } of data.elements) {
  if (/^(vacant|no|yes;no)$/.test(t.shop ?? '') || t['disused:shop'] || t.name.length > 44) continue;
  // what is inside a mall or upstairs has no front on the street
  if (t.indoor == 'yes' || t.indoor == 'room' || (t.level && !t.level.split(';').includes('0'))) continue;
  const [x, y] = toRd(lat ?? center.lat, lon ?? center.lon),
    what = t.amenity ?? t.shop ?? t.tourism ?? t.craft,
    // 1 a shop, 2 somewhere to eat or drink, 3 anything else: no goods in the window
    kind = /restaurant|cafe|bar|pub|fast_food|ice_cream|biergarten/.test(t.amenity ?? '') ? 2 : t.shop ? 1 : 3;
  list.push([t.name, kind, what, Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}
list.sort((a, b) => a[3] - b[3] || a[4] - b[4]);
writeFileSync(
  process.argv[2],
  JSON.stringify({ from: 'OpenStreetMap contributors, ODbL 1.0', date: data.osm3s?.timestamp_osm_base, list }),
);
console.log(
  list.length,
  'places,',
  list.filter(l => l[1] == 1).length,
  'shops,',
  list.filter(l => l[1] == 2).length,
  'cafes and restaurants',
);
