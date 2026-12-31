import { mkdir, writeFile } from 'node:fs/promises';
const get = async u => (await fetch(u, { headers: { 'user-agent': 'utrecht-on-foot asset build' } })).json();
await mkdir('raw', { recursive: true });
const tex = await get('https://api.polyhaven.com/assets?t=textures');
await writeFile(
  'raw/ph-textures.json',
  JSON.stringify(
    Object.fromEntries(
      Object.entries(tex).map(([k, v]) => [
        k,
        {
          d: v.dimensions,
          a: Object.keys(v.authors),
          c: v.categories,
          t: v.tags,
          desc: (v.description || '').slice(0, 200),
        },
      ]),
    ),
  ),
);
await writeFile(
  'raw/ph-file.json',
  JSON.stringify({
    hdr: (await get('https://api.polyhaven.com/files/kloofendal_48d_partly_cloudy_puresky')).hdri,
    tex: await get('https://api.polyhaven.com/files/brick_wall_09'),
  }).slice(0, 80000),
);
