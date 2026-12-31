// Boards above shops and cafes: invented names, painted once on one sheet. The baker picks a cell; see scripts/city/trim.mjs.
import * as THREE from 'three';
const SHOPS = [
    'Kaas & Zonen',
    'De Gouden Spaak',
    'Boek & Banier',
    'Bakkerij Morgenrood',
    'Wol en Werf',
    'Fietsenier Janus',
    'Papier Hier',
    'De Zoete Inval',
    'Lamp & Licht',
    'Brillenhuis Oog',
    'Atelier Noord',
    'Het Theeblad',
    'Slagerij Van Donk',
    'Plaat en Naald',
    'Bloem & Blad',
    'De Knopendoos',
    'Speelgoed Tol',
    'Schoenlap',
    'Zeepziederij',
    'Kruiden van Kee',
    'De Oude Inkt',
    'Noten & Meer',
    'Kapper Krul',
    'Tweede Leven',
    'Stof tot Naad',
    'Klokkenluider',
    'Wijnkelder Zes',
    'De Vlieger',
    'Koffer & Co',
    'Verf & Kwast',
    'Drop Shop',
    'Juwelier Glans',
  ],
  CAFES = [
    'Café De Zwaan',
    'Eetcafé Het Anker',
    'De Dorstige Dom',
    'Koffie Kees',
    'Bar Sluis Negen',
    'Pannenkoekerij Rad',
    'Trattoria Lucia',
    'De Natte Kade',
    'Café Lantaarn',
    'Lunchroom Pluk',
    'Het Volle Vat',
    'Soep & Zo',
    'Bistro Brug',
    'De Late Merel',
    'Noedelhuis Han',
    'IJssalon Venezia',
  ],
  PAINT = [
    ['#1d2f27', '#e9dcb4'],
    ['#5a1717', '#f3e7cf'],
    ['#f1ead8', '#2a2522'],
    ['#16253a', '#dfe6ee'],
    ['#2b2623', '#d9a441'],
    ['#d8b04c', '#2b1d10'],
    ['#e8e8e4', '#9c1f1f'],
  ],
  FACES = [
    '600 58px Georgia, serif',
    '800 52px Overpass, sans-serif',
    'italic 600 58px Georgia, serif',
    '600 50px Overpass, sans-serif',
  ];

export function signs() {
  const c = document.createElement('canvas'),
    W = 512,
    H = 85;
  c.width = W * 4;
  c.height = H * 12;
  const g = c.getContext('2d');
  [...SHOPS, ...CAFES].forEach((name, i) => {
    const x = (i % 4) * W,
      y = Math.floor(i / 4) * H,
      [back, ink] = PAINT[(i * 5 + (i >> 2)) % PAINT.length];
    g.fillStyle = back;
    g.fillRect(x, y, W, H);
    g.strokeStyle = ink;
    g.lineWidth = 2;
    if (i % 3 == 0) g.strokeRect(x + 7, y + 7, W - 14, H - 14);
    g.fillStyle = ink;
    g.font = FACES[i % FACES.length];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, x + W / 2, y + H / 2 + 3, W - 40);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
