import { RES, T } from '../config.js';
import { $ } from '../dom.js';
import { toRD } from '../state.js';
import { PLACES } from '../places.js';
import { P } from '../player/player.js';
import { tiles } from '../world/tiles.js';
const MC = [
  [214, 210, 200],
  [120, 170, 205],
  [168, 196, 130],
  [130, 168, 100],
  [245, 243, 238],
  [255, 255, 255],
  [222, 130, 115],
  [226, 222, 210],
  [150, 145, 142],
  [176, 120, 100],
  [250, 246, 235],
  [90, 86, 80],
  [90, 86, 80],
];
export function miniTile(low, up) {
  const c = document.createElement('canvas'),
    s = (c.width = c.height = RES / 2),
    g = c.getContext('2d'),
    im = g.createImageData(s, s);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const q = MC[up?.[(RES - 2 - y * 2) * RES + x * 2] || low[(RES - 2 - y * 2) * RES + x * 2]],
        i = (y * s + x) * 4;
      im.data[i] = q[0];
      im.data[i + 1] = q[1];
      im.data[i + 2] = q[2];
      im.data[i + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  return c;
}
const mg = $('map').getContext('2d');
export function drawMap(target) {
  const S = 352,
    k = 1.5;
  mg.setTransform(1, 0, 0, 1, 0, 0);
  mg.fillStyle = '#d6d2c8';
  mg.fillRect(0, 0, S, S);
  mg.translate(S / 2, S / 2);
  mg.rotate(P.yaw);
  mg.scale(k, k);
  const [X, Y] = toRD(P.x, P.z);
  for (const t of tiles.values()) if (t.map) mg.drawImage(t.map, t.tx * T - X, Y - (t.ty + 1) * T, T + 0.5, T + 0.5);
  for (const p of PLACES) {
    let dx = p.x - X,
      dy = Y - p.y,
      d = Math.hypot(dx, dy),
      m = 105;
    if (d > m) {
      if (p != target) continue;
      dx *= m / d;
      dy *= m / d;
    }
    mg.beginPath();
    mg.arc(dx, dy, 5.5, 0, 7);
    mg.fillStyle = p.done ? '#1c1a19' : '#c8102e';
    mg.fill();
    mg.lineWidth = 1.6;
    mg.strokeStyle = '#fff';
    mg.stroke();
  }
  mg.setTransform(1, 0, 0, 1, S / 2, S / 2);
  mg.beginPath();
  mg.moveTo(0, -15);
  mg.lineTo(10, 11);
  mg.lineTo(0, 5);
  mg.lineTo(-10, 11);
  mg.fillStyle = '#0b4ea2';
  mg.fill();
  mg.strokeStyle = '#fff';
  mg.lineWidth = 3;
  mg.stroke();
}
