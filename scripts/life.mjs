// A first look at the sources for trees, leaves, skies and public transport. Writes samples to <out>.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const step = async (name, fn) => {
  try {
    await fn();
    console.log('OK', name);
  } catch (e) {
    console.log('FAILED', name, e.message.slice(0, 300));
  }
};
const text = async u => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.text();
};
await step('tree services', async () => {
  const s = JSON.parse(await text('https://services-eu1.arcgis.com/SMnoOtmU2UWf0vRp/arcgis/rest/services?f=json'));
  writeFileSync(`${out}/services.txt`, s.services.map(v => `${v.name} ${v.type}`).join('\n'));
});
await step('tree layer', async () => {
  const base = 'https://services-eu1.arcgis.com/SMnoOtmU2UWf0vRp/arcgis/rest/services/bomenkaart_2026/FeatureServer';
  const info = JSON.parse(await text(`${base}?f=json`));
  writeFileSync(`${out}/treeinfo.json`, JSON.stringify(info).slice(0, 20000));
  const id = info.layers?.[0]?.id ?? 0;
  const q = `${base}/${id}/query?where=1%3D1&outFields=*&f=json&resultRecordCount=3&outSR=28992&geometry=136600,455800,136800,456000&geometryType=esriGeometryEnvelope&inSR=28992`;
  writeFileSync(`${out}/treesample.json`, await text(q));
});
await step('tree wfs', async () => {
  writeFileSync(
    `${out}/wfs.xml`,
    (
      await text(
        'https://dservices-eu1.arcgis.com/SMnoOtmU2UWf0vRp/arcgis/services/bomenkaart_2026/WFSServer?request=getcapabilities&service=wfs',
      )
    ).slice(0, 15000),
  );
});
for (const q of ['leaf', 'foliage', 'branch'])
  await step(`ambientcg ${q}`, async () => {
    const j = JSON.parse(
      await text(
        `https://ambientcg.com/api/v2/full_json?q=${q}&limit=60&include=displayData,imageData,downloadData,tagData`,
      ),
    );
    writeFileSync(
      `${out}/acg-${q}.json`,
      JSON.stringify(
        j.foundAssets.map(a => ({
          id: a.assetId,
          type: a.dataType,
          tags: a.tags,
          img: a.previewImage?.['256-PNG'] ?? Object.values(a.previewImage ?? {})[0],
          dl: a.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads?.map(d => [
            d.attribute,
            d.downloadLink,
            d.size,
          ]),
        })),
      ),
    );
  });
await step('polyhaven', async () => {
  for (const t of ['textures', 'hdris']) {
    const j = JSON.parse(await text(`https://api.polyhaven.com/assets?type=${t}`));
    writeFileSync(
      `${out}/ph-${t}.txt`,
      Object.entries(j)
        .filter(([id, a]) =>
          t == 'textures'
            ? /bark|leaves|snow|wet|cobble|kerb|curb|metal_plate|asphalt/.test(id)
            : /pure|overcast|rain|fog|dawn|sunrise/.test(id + a.tags.join()),
        )
        .map(([id, a]) => `${id} | ${a.categories.join(',')}`)
        .join('\n'),
    );
  }
});
await step('gtfs', async () => {
  execSync(
    `curl -sfL --max-time 900 -A 'github.com/lafeber/utrecht' -o /tmp/gtfs.zip https://gtfs.ovapi.nl/nl/gtfs-nl.zip && ls -la /tmp/gtfs.zip && unzip -l /tmp/gtfs.zip`,
    { stdio: 'inherit' },
  );
  execSync(
    `unzip -p /tmp/gtfs.zip routes.txt | head -3; unzip -p /tmp/gtfs.zip trips.txt | head -3; unzip -p /tmp/gtfs.zip shapes.txt | head -3; unzip -p /tmp/gtfs.zip stops.txt | head -3; unzip -p /tmp/gtfs.zip agency.txt`,
    { stdio: 'inherit' },
  );
});
await step('live positions', async () => {
  const r = await fetch('https://gtfs.ovapi.nl/nl/vehiclePositions.pb', {
    headers: { origin: 'https://example.org', 'user-agent': 'github.com/lafeber/utrecht' },
  });
  console.log('live', r.status, 'cors', r.headers.get('access-control-allow-origin'), r.headers.get('content-length'));
});
await step('weather', async () => {
  const r = await fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=52.09&longitude=5.12&current=temperature_2m,precipitation,cloud_cover,visibility',
    { headers: { origin: 'https://example.org' } },
  );
  console.log('weather', r.status, r.headers.get('access-control-allow-origin'), await r.text());
});
