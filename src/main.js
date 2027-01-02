import { shotName } from './seed.js';
import '@fontsource/overpass/400.css';
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/800.css';
import './style.css';
import { $ } from './dom.js';
import { lerp } from './math.js';
import { focus, game, toRD } from './state.js';
import { camera, renderer, scene } from './render/engine.js';
import { U } from './render/uniforms.js';
import { flow, runTo, setClock, sky, updateSky } from './render/sky.js';
import { now as weather, setWeather } from './render/weather.js';
import { updateFall } from './render/fall.js';
import { updateLamps } from './render/lamps.js';
import { aimSun } from './render/sun.js';
import { loadScans } from './render/scans.js';
import { draw } from './render/post.js';
import { level, watch } from './render/quality.js';
import { choices, circle, glide, LENGTH, STARTS, takeOff } from './flight.js';
import { updateMill } from './props/mill.js';
import { updateFinds } from './props/finds.js';
import { count } from './ui/meter.js';
import { open, recall } from './ui/menu.js';
import { fly, photo } from './ui/photo.js';
import { readPad } from './player/pad.js';
import './ui/bigmap.js';
import { beyond } from './world/beyond.js';
import { far, loadFar, updateFar } from './world/far.js';
import { T } from './config.js';
import { cls, floor, free, lodTiles, radius, stream, tiles } from './world/tiles.js';
import { updateLitter } from './props/litter.js';
import { updateScatter } from './props/scatter.js';
import { glaze } from './world/windows.js';
import { updateTrees } from './props/trees.js';
import { people } from './life/people.js';
import { moveBirds } from './life/birds.js';
import { carry } from './player/ride.js';
import { bump, moveTraffic, rides } from './life/traffic.js';
import { listen } from './world/sound.js';
import { PLACES } from './places.js';
import { lookAround } from './player/actions.js';
import './player/body.js';
import { capsize, seen } from './player/player.js';
import { drawBoats, launch, my, sailing, swimmer } from './water/boats.js';
import { begin, eyePose, eQ, embark, goTo, land, move, P, view } from './player/player.js';
import { drawFloats, gather, stepFloats } from './water/float.js';
import { updateWater, waterHeight } from './water/index.js';
import { updateSpecks, updateSplash } from './water/splash.js';
import { boats } from './water/float.js';
import { own } from './player/bike.js';
import { keys } from './player/input.js';
import { hud, streetName } from './ui/hud.js';
import './ui/credits.js';

let prev = performance.now(),
  tS = 0,
  tH = 0,
  drawn = 0;
let tF = 0;
/** The haze hides where the city ends: far off once the light version is there, else just past the loaded tiles. */
function haze(near, end) {
  scene.fog.near = far.ready ? 1100 : near;
  scene.fog.far = far.ready ? 3200 : end;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - prev) / 1000,
    dt = Math.min(raw, 0.05);
  prev = now;
  readPad(dt);
  advance(now, dt);
  draw(drawn++ ? dt : Infinity);
  count(raw * 1000);
  if (game.mode == 'play' && !photo.on) watch(raw * 1000, dt);
}
/** Photo mode: nothing moves but the camera and the light. */
function still(dt) {
  people(0, P);
  updateTrees();
  updateScatter();
  glaze(camera.position);
  updateLitter();
  updateSky(dt, true);
  updateLamps(dt);
  updateFall(camera.position, false, weather.snow * (weather.cloud > 0.4 ? 1 : 0));
  sky.position.copy(camera.position);
  aimSun(level.far);
}
/** Everything that happens in dt seconds, except drawing it. */
function advance(now, dt) {
  if (!photo.on) U.time.value += dt;
  let sp = 0;
  if ((tS -= dt) < 0) {
    tS = 0.25;
    stream();
    updateFar();
    lodTiles(focus.x, focus.z);
  }
  if (game.pendingSpot && cls(P.x, P.z) >= 0) {
    const p = free(P.x, P.z);
    if (p) {
      land(...p);
      if (game.lookAt) {
        const [X, Y] = toRD(P.x, P.z);
        P.yaw = Math.atan2(-(game.lookAt.x - X), game.lookAt.y - Y);
        P.pitch = 0.1;
        game.lookAt = null;
      }
    }
    game.pendingSpot = false;
  }
  if (game.mode != 'play' && !game.pendingSpot) P.y = floor(P.x, P.z).h;
  if (photo.on) {
    fly(dt);
    focus.x = camera.position.x;
    focus.z = camera.position.z;
    haze(110, radius * T + 90);
  } else if (game.mode == 'title') {
    circle(now, far.ready);
    eyePose(0);
    haze(260, 640);
    [focus.x, focus.z] = [P.x, P.z];
  } else if (game.mode != 'ride') {
    if (game.mode == 'play' && !game.pendingSpot && !open()) sp = move(dt);
    eyePose(sp, dt);
    if (game.mode == 'land') {
      if (!game.landT) takeOff();
      // a key or a click: straight to the street
      game.landT = Math.min(1, game.landT + (dt / LENGTH) * (game.hurry ? 7 : 1));
      glide(game.landT);
      haze(lerp(260, 110, game.landT), lerp(640, radius * T + 90, game.landT));
      if (game.landT == 1) {
        game.mode = 'play';
        $('hud').hidden = false;
      }
    } else {
      camera.position.copy(seen);
      haze(110, radius * T + 90);
      camera.quaternion.copy(eQ);
    }
    focus.x = P.x;
    focus.z = P.z;
    if (game.mode == 'play') {
      if ((tH -= dt) < 0) {
        tH = 0.1;
        hud(sp);
        streetName();
        lookAround();
      }
    }
  }
  if (photo.on) return still(dt);
  moveTraffic(dt, P);
  if (P.ride) carry(dt);
  else if (game.mode == 'play' && !P.swim && bump(P)) P.v *= 0.9;
  people(dt, P);
  moveBirds(dt, P);
  updateMill(dt);
  updateTrees();
  updateScatter();
  glaze(camera.position);
  updateLitter();
  updateWater(dt, focus.x, focus.z, h => {
    stepFloats(h, P.swim ? P : null, my.boat);
    if (sailing(h)) capsize();
  });
  if ((tF -= dt) < 0) {
    tF = 1;
    gather(focus.x, focus.z);
    launch(focus.x, focus.z);
    swimmer(P.swim ? P : null);
  }
  listen(dt, P);
  updateSplash(dt);
  drawFloats();
  drawBoats();
  U.under.value =
    game.mode == 'play' && P.swim && camera.position.y < waterHeight(camera.position.x, camera.position.z) ? 1 : 0;
  const roof = floor(camera.position.x, camera.position.z),
    dry = U.under.value > 0 || (roof.c != 9 && roof.h > camera.position.y + 0.3);
  updateFall(camera.position, dry, weather.snow * (weather.cloud > 0.4 ? 1 : 0));
  updateLamps(dt);
  if (!dry && game.mode == 'play') U.wet.value = Math.max(U.wet.value, 0.34 * weather.rain);
  U.wet.value = U.under.value ? 0 : Math.max(0, U.wet.value - dt * (P.swim ? 0.12 : 0.25));
  updateSpecks(camera.position);
  updateSky(dt);
  aimSun(game.mode == 'title' || (game.mode == 'land' && game.landT < 0.7) ? 800 : level.far);
  updateFinds(dt, P);
  beyond.position.set(focus.x, -7, focus.z);
  sky.position.copy(camera.position);
}
if (!shotName) recall();
if (shotName) {
  const { takeShot } = await import('./shots.js');
  await takeShot(shotName).catch(e => (document.body.dataset.shot = `failed: ${e.message}`));
} else {
  const ride = new URLSearchParams(location.search).get('ride');
  choices(s => {
    goTo(s.x, s.y);
    game.lookAt = { x: s.at[0], y: s.at[1] };
  });
  stream();
  const ahead = loadFar();
  const scans = loadScans().catch(e => console.warn('No scans, plain colours instead.', e));
  if (ride != null) {
    $('start').hidden = true;
    await Promise.all([ahead, scans]);
    const { measure } = await import('./ride.js');
    const result = await measure(
      +ride,
      (now, dt) => advance(now, dt),
      dt => (draw(dt), count(0)),
    );
    $('meter').hidden = false;
    $('meter').textContent = JSON.stringify(result, null, 1);
    document.body.dataset.ride = JSON.stringify(result);
  } else {
    goTo(STARTS[0].x, STARTS[0].y);
    game.lookAt = { x: STARTS[0].at[0], y: STARTS[0].at[1] };
    requestAnimationFrame(frame);
  }
}
// for the console and the tests
window.__game = {
  rides,
  P,
  game,
  tiles,
  cls,
  floor,
  setClock,
  runTo,
  setWeather,
  flow,
  goTo,
  PLACES,
  renderer,
  free,
  begin,
  camera,
  my,
  boats,
  own,
  keys,
  embark,
  view,
  U,
  scene,
  drawOnce: () => draw(Infinity),
};
/** Lets time pass without drawing; the tests use it. */
window.__game.run = s => {
  for (let t = 0; t < s; t += 1 / 30) advance(performance.now(), 1 / 30);
};
