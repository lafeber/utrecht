// Boards above shops and cafes. The names are real, from OpenStreetMap; the lettering and the colours are made up, as real
// logos belong to somebody. Every tile has a sheet of its own, painted when somebody comes near.
import * as THREE from 'three';

const W = 384,
  H = 64,
  SERIF = 'Georgia, "Times New Roman", serif',
  SANS = 'Overpass, "Helvetica Neue", Arial, sans-serif',
  // background, ink
  DARK = [
    ['#16211b', '#e3cf95'],
    ['#221a17', '#e6b95c'],
    ['#3d1013', '#f0dcae'],
    ['#101a2b', '#e6dcc0'],
  ],
  LIGHT = [
    ['#f2efe6', '#1d1b19'],
    ['#151515', '#f4f2ee'],
    ['#e7e1d3', '#4b2f22'],
    ['#2c3436', '#f1efe9'],
    ['#dfe3df', '#21362f'],
  ],
  BRIGHT = [
    ['#8f1d1d', '#fbf3e4'],
    ['#14507a', '#ffffff'],
    ['#1e6a3c', '#ffffff'],
    ['#d9a521', '#231a0c'],
    ['#b4481a', '#fff6ea'],
    ['#f4f4f0', '#a31c1c'],
  ];
/** Colours and letters that suit what it is. */
const look = what =>
  /pub|bar|nightclub|cannabis|wine|alcohol|antiques|hotel|theatre|tea|coffee|chocolate/.test(what)
    ? [DARK, [`600 41px ${SERIF}`, `italic 600 41px ${SERIF}`]]
    : /fast_food|supermarket|convenience|bicycle|toys|chemist|laundry|car|mobile|kiosk|hardware|doityourself|ice_cream/.test(
          what,
        )
      ? [BRIGHT, [`800 37px ${SANS}`]]
      : /restaurant|cafe|bakery|butcher|deli|cheese|florist|books|pastry|confectionery/.test(what)
        ? [
            [...DARK, ...LIGHT, ...BRIGHT.slice(0, 3)],
            [`600 41px ${SERIF}`, `italic 600 41px ${SERIF}`, `600 36px ${SANS}`],
          ]
        : [LIGHT, [`600 36px ${SANS}`, `400 36px ${SANS}`, `600 38px ${SERIF}`]];

/** names: [name, what it is], four to a row; see board() in scripts/city/trim.mjs. */
export function signs(names) {
  const c = document.createElement('canvas');
  c.width = W * 4;
  c.height = H * Math.ceil(names.length / 4);
  const g = c.getContext('2d');
  names.forEach(([name, what], i) => {
    let k = 7;
    for (const ch of name) k = (k * 31 + ch.codePointAt(0)) >>> 0;
    const x = (i % 4) * W,
      y = Math.floor(i / 4) * H,
      [paints, faces] = look(what),
      [back, ink] = paints[k % paints.length];
    g.fillStyle = back;
    g.fillRect(x, y, W, H);
    g.fillStyle = ink;
    g.font = faces[(k >>> 8) % faces.length];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText((k >>> 12) % 4 ? name : name.toUpperCase(), x + W / 2, y + H / 2 + 2, W - 28);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
