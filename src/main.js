import { shotName } from './seed.js';
import '@fontsource/overpass/400.css';
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/800.css';
import './style.css';
import { $ } from './dom.js';
import { lerp } from './math.js';
import { focus, game, toRD } from './state.js';
import { camera, renderer, scene, size } from './render/engine.js';
import { U } from './render/uniforms.js';
import { setTime, sky } from './render/sky.js';
import { aimSun } from './render/sun.js';
import { loadScans } from './render/scans.js';
import { draw, simplify } from './render/post.js';
import { beyond } from './world/beyond.js';
import { far, loadFar, updateFar } from './world/far.js';
import { T } from './config.js';
import { cls, floor, free, radius, stream, tiles } from './world/tiles.js';
import { updateLitter } from './props/litter.js';
import { updateScatter } from './props/scatter.js';
import { updateTrees } from './props/trees.js';
import { people } from './life/people.js';
import { moveBirds } from './life/birds.js';
import { bump, moveTraffic } from './life/traffic.js';
import { carillon } from './audio.js';
import { PLACES } from './places.js';
import { lookAround } from './player/actions.js';
import './player/body.js';
import { capsize, seen } from './player/player.js';
import { drawBoats, launch, my, sailing, swimmer } from './water/boats.js';
import { begin, eye, eyePose, eQ, embark, from, fromQ, goTo, land, move, P, view } from './player/player.js';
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
  slow = 0,
  frames = 0,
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
  advance(now, dt, raw);
  draw(drawn++ ? dt : Infinity);
}
/** Everything that happens in dt seconds, except drawing it. */
function advance(now, dt, raw = dt) {
  U.time.value += dt;
  let sp = 0;
  if ((tS -= dt) < 0) {
    tS = 0.25;
    stream();
    updateFar();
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
  if (game.mode == 'title') {
    const a = now * 0.00005 + 2.4;
    const wide = far.ready ? 1.5 : 1;
    camera.position.set(Math.cos(a) * 250 * wide, 125 * wide, Math.sin(a) * 250 * wide);
    camera.lookAt(0, innerHeight > 560 ? -14 : 10, 0);
    haze(260, 640);
  } else {
    if (game.mode == 'play' && !game.pendingSpot && $('panel').hidden) sp = move(dt);
    eyePose(sp, dt);
    if (game.mode == 'land') {
      game.landT = Math.min(1, game.landT + dt / 2.6);
      const s = game.landT * game.landT * (3 - 2 * game.landT);
      camera.position.lerpVectors(from, eye, s);
      camera.position.y = lerp(from.y, eye.y, 1 - (1 - s) ** 1.5);
      camera.quaternion.slerpQuaternions(fromQ, eQ, s);
      haze(lerp(260, 110, s), lerp(640, radius * T + 90, s));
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
      carillon(dt);
      if ((tH -= dt) < 0) {
        tH = 0.1;
        hud(sp);
        streetName();
        lookAround();
      }
    }
    // slow machine: first fewer pixels, then no ambient occlusion and bloom, then fewer pixels again
    if (game.mode == 'play' && ++frames > 60 && raw < 0.5) {
      slow = lerp(slow, raw, 0.03);
      if (slow > 0.034 && (renderer.getPixelRatio() > 1 || !simplify()) && renderer.getPixelRatio() > 0.75) {
        renderer.setPixelRatio(renderer.getPixelRatio() * 0.82);
        size();
        slow = 0.016;
        frames = -60;
      }
    }
  }
  game.seconds += dt;
  moveTraffic(dt, P);
  if (game.mode == 'play' && !P.swim && bump(P)) P.v *= 0.9;
  people(dt, P);
  moveBirds(dt, P);
  updateTrees();
  updateScatter();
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
  updateSplash(dt);
  drawFloats();
  drawBoats();
  U.under.value =
    game.mode == 'play' && P.swim && camera.position.y < waterHeight(camera.position.x, camera.position.z) ? 1 : 0;
  U.wet.value = U.under.value ? 0 : Math.max(0, U.wet.value - dt * (P.swim ? 0.12 : 0.25));
  updateSpecks(camera.position);
  aimSun(game.mode == 'title' ? 800 : 300);
  beyond.position.set(focus.x, -7, focus.z);
  sky.position.copy(camera.position);
}
setTime(0);
if (shotName) {
  const { takeShot } = await import('./shots.js');
  await takeShot(shotName).catch(e => (document.body.dataset.shot = `failed: ${e.message}`));
} else {
  stream();
  loadFar();
  loadScans().catch(e => console.warn('No scans, plain colours instead.', e));
  requestAnimationFrame(frame);
}
// for the console and the tests
window.__game = {
  P,
  game,
  tiles,
  cls,
  floor,
  setTime,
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
};
/** Lets time pass without drawing; the tests use it. */
window.__game.run = s => {
  for (let t = 0; t < s; t += 1 / 30) advance(performance.now(), 1 / 30, 1);
};
