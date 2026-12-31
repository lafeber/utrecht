import { LOCATIESERVER } from './config.js';
/* ---- places, in RD metres ---- */
export const PLACES = [
  [
    'Domtoren',
    136778,
    455855,
    'At 112 metres the tallest church tower in the Netherlands. A storm in 1674 brought down the nave, so tower and church stand apart.',
  ],
  [
    'Stadhuis',
    136667,
    455964,
    'The old city hall, given a deliberately broken-looking rear wing by Enric Miralles around 2000.',
  ],
  ['Museum Speelklok', 136613, 455839, 'Self-playing instruments inside the medieval Buurkerk.'],
  [
    'Bibliotheek Neude',
    136564,
    456131,
    'The former main post office from 1924, with a parabolic hall of yellow brick. Now the city library.',
  ],
  [
    'TivoliVredenburg',
    136224,
    456046,
    'A stack of concert halls built around the original Vredenburg hall by Herman Hertzberger.',
  ],
  ['Janskerk', 136790, 456145, 'One of the churches bishop Bernold planned around the Dom in the 11th century.'],
  [
    'De Inktpot',
    136381,
    455498,
    'The largest brick building in the country, headquarters of ProRail. Look for the UFO on the roof.',
  ],
  [
    'Centraal Museum',
    137093,
    455092,
    'The city museum in a former convent, across the street from the Nijntje Museum.',
  ],
  [
    'Sonnenborgh',
    137322,
    455270,
    'An observatory built on a 16th-century bastion. The Dutch weather institute KNMI began here.',
  ],
  ['Spoorwegmuseum', 137446, 455553, 'The railway museum, in the 1874 Maliebaan station.'],
  [
    'Rietveld Schröderhuis',
    138572,
    455256,
    'Gerrit Rietveld designed this house in 1924 with Truus Schröder. It is a UNESCO World Heritage site.',
  ],
  [
    'Molen Rijn en Zon',
    136386,
    456820,
    'One of the tallest windmills in the country, in the middle of the Vogelenbuurt.',
  ],
].map(([name, x, y, txt]) => ({ name, x, y, txt, done: false }));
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
