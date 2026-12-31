import { LOCATIESERVER } from './config.js';
/* ---- places: address is looked up in PDOK at start, x/y (RD) is the fallback ---- */
export const PLACES = [
  [
    'Domtoren',
    'Domplein 9',
    136783,
    455857,
    'At 112 metres the tallest church tower in the Netherlands. A storm in 1674 brought down the nave, so tower and church stand apart.',
  ],
  [
    'Stadhuis',
    'Stadhuisbrug 1',
    136663,
    455994,
    'The old city hall, given a deliberately broken-looking rear wing by Enric Miralles around 2000.',
  ],
  ['Museum Speelklok', 'Steenweg 6', 136615, 455850, 'Self-playing instruments inside the medieval Buurkerk.'],
  [
    'Bibliotheek Neude',
    'Neude 11',
    136567,
    456128,
    'The former main post office from 1924, with a parabolic hall of yellow brick. Now the city library.',
  ],
  [
    'TivoliVredenburg',
    'Vredenburgkade 11',
    136245,
    456084,
    'A stack of concert halls built around the original Vredenburg hall by Herman Hertzberger.',
  ],
  [
    'Janskerk',
    'Janskerkhof 26',
    136848,
    456183,
    'One of the churches bishop Bernold planned around the Dom in the 11th century.',
  ],
  [
    'De Inktpot',
    'Moreelsepark 3',
    136331,
    455449,
    'The largest brick building in the country, headquarters of ProRail. Look for the UFO on the roof.',
  ],
  [
    'Centraal Museum',
    'Agnietenstraat 1',
    137090,
    455092,
    'The city museum in a former convent, across the street from the Nijntje Museum.',
  ],
  [
    'Sonnenborgh',
    'Zonnenburg 2',
    137345,
    455326,
    'An observatory built on a 16th-century bastion. The Dutch weather institute KNMI began here.',
  ],
  ['Spoorwegmuseum', 'Maliebaanstation 16', 137460, 455537, 'The railway museum, in the 1874 Maliebaan station.'],
  [
    'Rietveld Schröderhuis',
    'Prins Hendriklaan 50',
    138576,
    455258,
    'Gerrit Rietveld designed this house in 1924 with Truus Schröder. It is a UNESCO World Heritage site.',
  ],
  [
    'Molen Rijn en Zon',
    'Adelaarstraat 30',
    136620,
    457090,
    'One of the tallest windmills in the country, in the middle of the Vogelenbuurt.',
  ],
].map(([name, addr, x, y, txt]) => ({ name, addr, x, y, txt, done: false }));
try {
  for (const n of JSON.parse(localStorage.utrecht || '[]')) {
    const p = PLACES.find(p => p.name == n);
    if (p) p.done = true;
  }
} catch {}
export async function geocode(q) {
  const r = await fetch(`${LOCATIESERVER}free?q=${encodeURIComponent(q)}&rows=1&fl=weergavenaam,centroide_rd`),
    d = (await r.json()).response.docs[0];
  const m = d?.centroide_rd?.match(/POINT\(([\d.]+) ([\d.]+)\)/);
  return m ? { x: +m[1], y: +m[2], name: d.weergavenaam } : null;
}
PLACES.forEach((p, i) =>
  setTimeout(
    () =>
      geocode(p.addr + ', Utrecht')
        .then(r => {
          if (r && Math.hypot(r.x - p.x, r.y - p.y) < 500) {
            p.x = r.x;
            p.y = r.y;
          }
        })
        .catch(() => {}),
    i * 120,
  ),
);
