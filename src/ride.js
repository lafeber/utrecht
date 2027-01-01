// A ride that is always the same, to measure with. /?ride takes 60 seconds; /?ride=40 draws 40 pictures of it.
import * as THREE from 'three';
import { focus, game, origin } from './state.js';
import { camera } from './render/engine.js';
import { relight, setClock, skyReady } from './render/sky.js';
import { level, setLevel } from './render/quality.js';
import { floor, stream, tiles } from './world/tiles.js';
import { cost, summary } from './ui/meter.js';

// over the streets from the Domplein to the Neude and on to the Janskerkhof, found with the raster of the city
const WAY = [
  [136822, 455876],
  [136807, 455876],
  [136792, 455876],
  [136777, 455876],
  [136762, 455876],
  [136758, 455866],
  [136758, 455851],
  [136749, 455844],
  [136738, 455840],
  [136728, 455835],
  [136717, 455832],
  [136705, 455829],
  [136692, 455827],
  [136690, 455840],
  [136688, 455853],
  [136682, 455862],
  [136680, 455875],
  [136671, 455881],
  [136656, 455881],
  [136641, 455881],
  [136626, 455881],
  [136620, 455890],
  [136617, 455902],
  [136614, 455914],
  [136611, 455926],
  [136609, 455939],
  [136608, 455952],
  [136620, 455954],
  [136633, 455956],
  [136646, 455958],
  [136656, 455957],
  [136642, 455958],
  [136627, 455958],
  [136614, 455957],
  [136601, 455955],
  [136586, 455954],
  [136579, 455962],
  [136577, 455975],
  [136566, 455979],
  [136551, 455979],
  [136537, 455980],
  [136525, 455983],
  [136514, 455987],
  [136515, 455999],
  [136521, 456008],
  [136527, 456016],
  [136533, 456025],
  [136539, 456034],
  [136546, 456042],
  [136553, 456050],
  [136560, 456058],
  [136568, 456066],
  [136575, 456074],
  [136583, 456081],
  [136590, 456088],
  [136590, 456095],
  [136605, 456096],
  [136613, 456102],
  [136623, 456107],
  [136634, 456112],
  [136640, 456120],
  [136652, 456123],
  [136659, 456131],
  [136659, 456146],
  [136661, 456160],
  [136669, 456167],
  [136682, 456168],
  [136697, 456168],
  [136712, 456168],
  [136727, 456168],
  [136742, 456168],
  [136755, 456166],
  [136770, 456166],
  [136777, 456158],
  [136777, 456143],
];
export async function measure(pictures, advance, draw) {
  const way = new THREE.CatmullRomCurve3(
      WAY.map(([x, y]) => new THREE.Vector3(x - origin.x, 0, origin.y - y)),
      false,
      'centripetal',
    ),
    p = new THREE.Vector3(),
    q = new THREE.Vector3(),
    frames = [],
    go = t => {
      way.getPointAt(Math.min(1, t), p);
      way.getPointAt(Math.min(1, t + 0.012), q);
      focus.x = p.x;
      focus.z = p.z;
      const y = floor(p.x, p.z).h + 1.7;
      camera.position.set(p.x, y, p.z);
      camera.lookAt(t < 0.985 ? q.x : p.x + 9, y - 0.05, q.z);
    };
  game.mode = 'ride';
  const wanted = new URLSearchParams(location.search).get('level');
  if (wanted) setLevel(wanted);
  go(0);
  setClock(15 * 3600);
  relight();
  const ready = async () => {
    for (;;) {
      stream();
      const near = [...tiles.values()].filter(
        t =>
          Math.abs((t.tx + 0.5) * 200 - focus.x - origin.x) < 300 &&
          Math.abs((t.ty + 0.5) * 200 + focus.z - origin.y) < 300,
      );
      if (near.length > 3 && near.every(t => t.state == 'ok' || t.state == 'error')) return;
      await new Promise(r => setTimeout(r, 100));
    }
  };
  await ready();
  await skyReady();
  relight();
  const next = () => new Promise(requestAnimationFrame);
  let last = await next(),
    t = 0;
  for (let i = 0; pictures ? i < pictures : t < 60; i++) {
    const now = await next(),
      ms = now - last;
    last = now;
    t = pictures ? (i / pictures) * 60 : t + Math.min(0.25, ms / 1000);
    go(t / 60);
    if (pictures) await ready();
    advance(now, pictures ? 1 / 30 : Math.min(0.05, ms / 1000), p.clone());
    go(t / 60);
    draw(i > 2 ? 1 / 30 : Infinity);
    if (i > 2) frames.push([ms, cost.calls, cost.triangles]);
  }
  return { level: level.now, ...summary(frames) };
}
