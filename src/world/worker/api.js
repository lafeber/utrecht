const BGT = 'https://api.pdok.nl/lv/bgt/ogc/v1/collections/';
const RD = 'http://www.opengis.net/def/crs/EPSG/0/28992';
let bagBases = null; // tried in order; the first that answers is kept
async function getJSON(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
      if (r.status < 500 && r.status != 429) throw Object.assign(new Error('HTTP ' + r.status), { fatal: 1 });
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i > 1 || e.fatal) throw e;
      await new Promise(r => setTimeout(r, 500 * 3 ** i));
    }
  }
}
export async function bgt(coll, b) {
  // The BGT keeps history, so ask for the situation today.
  const day = new Date().toISOString().slice(0, 10) + 'T00:00:00Z',
    crs = encodeURIComponent(RD);
  let url = `${BGT}${coll}/items?f=json&limit=1000&bbox=${b.join(',')}&bbox-crs=${crs}&crs=${crs}&datetime=${day}`,
    out = [];
  for (let n = 0; url && n < 6; n++) {
    const j = await getJSON(url);
    out = out.concat(j.features || []);
    url = (j.links || []).find(l => l.rel == 'next')?.href;
  }
  return out.filter(f => f.geometry && !f.properties.eind_registratie);
}
export async function bag(b) {
  let last;
  for (const base of [...bagBases]) {
    try {
      const out = [],
        url = `${base}/latest/features/collections/pand/items?bbox=${b.join(',')}&limit=100`;
      const add = j => {
        const tf = j.metadata?.transform || j.transform;
        for (const f of j.features || []) out.push({ f, tf: f.transform || tf });
      };
      const first = await getJSON(url);
      add(first);
      // 3DBAG takes about a second per answer, so ask for the other pages at the same time
      const next = (first.links || []).find(l => l.rel == 'next')?.href.replace(/^https?:\/\/[^/]+/, base),
        rest = [];
      if (next)
        for (let o = 101; o <= first.numberMatched; o += 100) rest.push(next.replace(/offset=\d+/, `offset=${o}`));
      (await Promise.all(rest.map(getJSON))).forEach(add);
      bagBases = [base];
      return out;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
/** Addresses that serve 3DBAG; the first that answers is kept. */
export function setBagBases(bases) {
  bagBases ??= bases;
}

/** The BGT layers the game uses. */
export const BGT_LAYERS = [
  'waterdeel',
  'ondersteunendwaterdeel',
  'begroeidterreindeel',
  'onbegroeidterreindeel',
  'ondersteunendwegdeel',
  'wegdeel',
  'overbruggingsdeel',
  'vegetatieobject_punt',
  'paal',
];

/** Names of all BGT layers. */
export const collections = async () => (await getJSON(`${BGT.replace(/\/$/, '')}?f=json`)).collections.map(c => c.id);
