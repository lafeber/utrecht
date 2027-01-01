// The whole city on one sheet; a click takes you there.
import { $ } from '../dom.js';
import { toRD } from '../state.js';
import { PLACES } from '../places.js';
import { goTo, P, setBike } from '../player/player.js';
import { own, spot } from '../player/bike.js';
import { all } from '../props/finds.js';
import sheet from '../assets/map.webp';
import { tr } from './lang.js';

const box = $('bigmap'),
  cv = box.querySelector('canvas'),
  g = cv.getContext('2d'),
  FROM = { x: 677 * 200, y: 2286 * 200 }, // the north-west corner of the sheet, in metres RD
  view = { x: 136800, y: 455860, k: 0.6 };
let img = null,
  drag = null;
function draw() {
  const r = devicePixelRatio,
    w = innerWidth,
    h = innerHeight,
    at = (x, y) => [w / 2 + (x - view.x) * view.k, h / 2 - (y - view.y) * view.k];
  if (cv.width != w * r || cv.height != h * r) ((cv.width = w * r), (cv.height = h * r));
  g.setTransform(r, 0, 0, r, 0, 0);
  g.fillStyle = '#d6d2c8';
  g.fillRect(0, 0, w, h);
  if (img?.complete) {
    const [x, y] = at(FROM.x, FROM.y);
    g.imageSmoothingEnabled = view.k < 2;
    g.drawImage(img, x, y, img.width * view.k, img.height * view.k);
  }
  g.font = '600 14px Overpass, sans-serif';
  const dot = (x, y, r, c, text, bold) => {
    const [a, b] = at(x, y);
    g.beginPath();
    g.arc(a, b, r, 0, 7);
    g.fillStyle = c;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#fff';
    g.stroke();
    if (!text) return;
    g.lineWidth = 4;
    g.strokeText(text, a + r + 5, b + 5);
    g.fillStyle = bold ? c : '#1c1a19';
    g.fillText(text, a + r + 5, b + 5);
  };
  for (const f of all) if (f.done) dot(f.x, f.y, 4, f.kind == 'cat' ? '#d98b3a' : '#2f6d8a');
  for (const p of PLACES) dot(p.x, p.y, 7, p.done ? '#1c1a19' : '#c8102e', p.name);
  if (spot() && !P.bike) dot(own.at[0], own.at[1], 6, '#1c7a3c', tr('your bike'), true);
  const [X, Y] = toRD(P.x, P.z),
    [a, b] = at(X, Y);
  g.save();
  g.translate(a, b);
  g.rotate(-P.yaw);
  g.beginPath();
  g.moveTo(0, -14);
  g.lineTo(10, 11);
  g.lineTo(0, 5);
  g.lineTo(-10, 11);
  g.closePath();
  g.fillStyle = '#0b4ea2';
  g.lineWidth = 3;
  g.stroke();
  g.fill();
  g.restore();
}
export function bigMap(on) {
  box.hidden = !on;
  if (!on) return $('c').focus();
  document.exitPointerLock?.();
  $('pause').hidden = $('panel').hidden = true;
  const [X, Y] = toRD(P.x, P.z);
  Object.assign(view, { x: X, y: Y, k: Math.max(0.45, Math.min(innerWidth, innerHeight) / 1100) });
  if (!img) {
    img = new Image();
    img.onload = draw;
    img.src = sheet;
  }
  draw();
}
cv.onpointerdown = e => {
  drag = { x: e.clientX, y: e.clientY, far: 0 };
  cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = e => {
  if (!drag) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  drag.far += Math.hypot(dx, dy);
  view.x -= dx / view.k;
  view.y += dy / view.k;
  drag.x = e.clientX;
  drag.y = e.clientY;
  draw();
};
cv.onpointerup = e => {
  const click = drag && drag.far < 6;
  drag = null;
  if (!click) return;
  const x = view.x + (e.clientX - innerWidth / 2) / view.k,
    y = view.y - (e.clientY - innerHeight / 2) / view.k;
  bigMap(false);
  setBike(P.bike);
  goTo(x, y);
};
cv.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const k = Math.max(0.2, Math.min(5, view.k * Math.exp(-e.deltaY * 0.0014))),
      // what is under the mouse stays there
      dx = e.clientX - innerWidth / 2,
      dy = e.clientY - innerHeight / 2;
    view.x += dx / view.k - dx / k;
    view.y -= dy / view.k - dy / k;
    view.k = k;
    draw();
  },
  { passive: false },
);
addEventListener('resize', () => box.hidden || draw());
$('bMapClose').onclick = () => bigMap(false);
$('bMap').onclick = () => bigMap(true);
