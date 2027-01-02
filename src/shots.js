// Fixed test views: /?shot=domplein shows one spot, the same way every time, so changes can be compared.
import shots from './shots.json';
import { focus, game, origin } from './state.js';
import { random } from './seed.js';
import { camera, renderer, scene, size } from './render/engine.js';
import { relight, setClock, sky, skyReady } from './render/sky.js';
import { now as weather, setWeather } from './render/weather.js';
import { updateFall } from './render/fall.js';
import { updateLamps } from './render/lamps.js';
import { aimSun } from './render/sun.js';
import { loadScans } from './render/scans.js';
import { draw } from './render/post.js';
import { far, loadFar } from './world/far.js';
import { beyond } from './world/beyond.js';
import { floor, lodTiles, setRadius, stream, tiles } from './world/tiles.js';
import { drawFloats, gather, stepFloats } from './water/float.js';
import { drawBoats, launch, sailing } from './water/boats.js';
import { updateWater } from './water/index.js';
import { splash, updateSplash } from './water/splash.js';
import { U } from './render/uniforms.js';
import { updateLitter } from './props/litter.js';
import { updateMill } from './props/mill.js';
import { updateScatter } from './props/scatter.js';
import { glaze } from './world/windows.js';
import { updateTrees } from './props/trees.js';
import { people } from './life/people.js';
import { moveBirds } from './life/birds.js';
import { moveTraffic, park } from './life/traffic.js';

const HOURS = [15, 19.7, 23.2];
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
  U.season.value = shot.season ?? 0;
  setClock(HOURS[shot.time ?? 0] * 3600);
  setWeather(shot.weather ?? 'sunny', true);
  relight();

  const scans = loadScans();
  let failed;
  for (;;) {
    stream();
    const all = [...tiles.values()];
    failed = all.filter(t => t.state == 'error' || t.missing);
    if (all.every(t => (t.state == 'ok' && !(t.retry < Infinity)) || t.state == 'error')) break;
    await new Promise(r => setTimeout(r, 200));
  }
  // heights are above the ground at the spot, except in views from the air
  if (shot.from[2] < 10) {
    const y = floor(camera.position.x, camera.position.z, shot.floor ?? 1e3).h;
    camera.position.y += y;
    camera.lookAt(...at([shot.to[0], shot.to[1], shot.to[2] + y]));
  }
  lodTiles(focus.x, focus.z);
  updateTrees(true);
  updateScatter(true);
  glaze(camera.position);
  updateLitter(true);
  random.reset();
  const still = { x: 1e9, y: 0, z: 0, vx: 0, vz: 0, yaw: 0 };
  for (const v of shot.parked ?? []) park(...v);
  for (let i = 0; i < 240; i++) {
    U.time.value += 1 / 30;
    moveTraffic(1 / 30, still);
    people(1 / 30, still);
    moveBirds(1 / 30, still);
  }
  U.time.value = 0;
  // the water: let it settle, and throw something in if the view asks for it
  const step = h => {
      stepFloats(h, null);
      sailing(h);
    },
    { x, z } = camera.position;
  updateWater(1 / 60, x, z, step);
  gather(x, z);
  launch(x, z);
  for (let i = 0; i < 60; i++) updateWater(1 / 60, x, z, step);
  if (shot.splash) {
    const [a, , b] = at([...shot.splash, 0]);
    splash(a, b, 8.5);
    for (let i = 0; i < 60 * (shot.after ?? 1); i++) {
      updateWater(1 / 60, x, z, step);
      updateSplash(1 / 60);
    }
  }
  updateMill(1);
  drawFloats();
  drawBoats();
  U.under.value = shot.under ? 1 : 0;
  await Promise.all([loadFar(), scans, skyReady()]);
  relight();
  updateFall(camera.position, false, weather.snow);
  updateLamps(0, true);
  if (weather.rain && shot.from[2] < 10) U.wet.value = 0.34;
  scene.fog.near = far.ready ? 1100 : radius > 2 ? 300 : 110;
  scene.fog.far = far.ready ? 3200 : radius * 200 + (radius > 2 ? 250 : 90);
  sky.position.copy(camera.position);
  beyond.position.set(focus.x, -7, focus.z);
  aimSun(radius > 2 ? 800 : 300);
  draw();
  document.body.dataset.shot = failed.length ? `failed: ${failed.length} tiles` : 'ready';
}
