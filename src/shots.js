// Fixed test views: /?shot=domplein shows one spot, the same way every time, so changes can be compared.
import shots from './shots.json';
import { focus, game, origin } from './state.js';
import { random } from './seed.js';
import { camera, renderer, scene, size } from './render/engine.js';
import { setTime, sky } from './render/sky.js';
import { aimSun } from './render/sun.js';
import { mats } from './render/materials/index.js';
import { draw, quality } from './render/post.js';
import { beyond } from './world/beyond.js';
import { setRadius, stream, tiles } from './world/tiles.js';
import { people } from './people.js';

export async function takeShot(name) {
  const shot = shots.find(s => s.name == name);
  if (!shot) throw new Error(`Unknown test view "${name}"`);
  game.mode = 'shot';
  document.body.classList.add('shot');
  const at = ([x, y, h]) => [x - origin.x, h, origin.y - y];
  camera.position.set(...at(shot.from));
  camera.lookAt(...at(shot.to));
  const radius = shot.radius ?? 2;
  setRadius(radius);
  [focus.x, , focus.z] = at(radius > 2 ? shot.to : shot.from);
  renderer.setPixelRatio(1);
  size();
  setTime(shot.time ?? 0);

  let failed;
  for (;;) {
    stream();
    const all = [...tiles.values()];
    failed = all.filter(t => t.state == 'error' || t.missing);
    if (all.every(t => (t.state == 'ok' && !(t.retry < Infinity)) || t.state == 'error')) break;
    await new Promise(r => setTimeout(r, 200));
  }
  random.reset();
  for (let i = 0; i < (shot.off == 'people' ? 0 : 240); i++) people(1 / 30);
  scene.fog.near = radius > 2 ? 300 : 110;
  scene.fog.far = radius * 200 + (radius > 2 ? 250 : 90);
  sky.position.copy(camera.position);
  beyond.position.set(focus.x, -3.2, focus.z);
  aimSun(radius > 2 ? 800 : 300);
  if (shot.off == 'pool') mats.pool.visible = false;
  if (shot.off == 'beyond') beyond.visible = false;
  if (shot.off == 'day') setTime(0);
  if (shot.off == 'ao' || shot.off == 'bloom') quality[shot.off] = false;
  draw();
  document.body.dataset.shot = failed.length ? `failed: ${failed.length} tiles` : 'ready';
}
