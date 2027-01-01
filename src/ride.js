// A ride that is always the same, to measure with. /?ride takes 60 seconds; /?ride=40 draws 40 pictures of it.
import * as THREE from 'three';
import { focus, game, origin } from './state.js';
import { camera } from './render/engine.js';
import { level, setLevel } from './render/quality.js';
import { floor, stream, tiles } from './world/tiles.js';
import { cost, summary } from './ui/meter.js';

const WAY = [
  [136830, 455880],
  [136790, 455905],
  [136700, 455885],
  [136655, 455950],
  [136560, 455985],
  [136500, 456075],
  [136560, 456120],
  [136640, 456140],
  [136800, 456130],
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
  const ready = async () => {
    for (;;) {
      stream();
      if ([...tiles.values()].every(t => t.state == 'ok' || t.state == 'error')) return;
      await new Promise(r => setTimeout(r, 100));
    }
  };
  await ready();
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
    draw();
    if (i > 2) frames.push([ms, cost.calls, cost.triangles]);
  }
  return { level: level.now, ...summary(frames) };
}
