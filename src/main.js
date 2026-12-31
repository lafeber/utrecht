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
import { T } from './config.js';
import { cls, free, radius, stream, tiles } from './world/tiles.js';
import { people } from './people.js';
import { carillon } from './audio.js';
import { PLACES } from './places.js';
import { cockpit } from './player/cockpit.js';
import { begin, eye, eyePose, eQ, from, fromQ, goTo, move, P } from './player/player.js';
import { hud, streetName } from './ui/hud.js';
import './ui/credits.js';

let prev = performance.now(),
  tS = 0,
  tH = 0,
  slow = 0,
  frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - prev) / 1000,
    dt = Math.min(raw, 0.05);
  prev = now;
  U.time.value += dt;
  let sp = 0;
  if ((tS -= dt) < 0) {
    tS = 0.25;
    stream();
  }
  if (game.pendingSpot && cls(P.x, P.z) >= 0) {
    const p = free(P.x, P.z);
    if (p) {
      [P.x, P.z] = p;
      if (game.lookAt) {
        const [X, Y] = toRD(P.x, P.z);
        P.yaw = Math.atan2(-(game.lookAt.x - X), game.lookAt.y - Y);
        P.pitch = 0.1;
        game.lookAt = null;
      }
    }
    game.pendingSpot = false;
  }
  if (game.mode == 'title') {
    const a = now * 0.00005 + 2.4;
    camera.position.set(Math.cos(a) * 250, 125, Math.sin(a) * 250);
    camera.lookAt(0, innerHeight > 560 ? -14 : 10, 0);
    scene.fog.near = 260;
    scene.fog.far = 640;
  } else {
    if (game.mode == 'play' && !game.pendingSpot && $('panel').hidden) sp = move(dt);
    eyePose(sp);
    if (game.mode == 'land') {
      game.landT = Math.min(1, game.landT + dt / 2.6);
      const s = game.landT * game.landT * (3 - 2 * game.landT);
      camera.position.lerpVectors(from, eye, s);
      camera.position.y = lerp(from.y, eye.y, 1 - (1 - s) ** 1.5);
      camera.quaternion.slerpQuaternions(fromQ, eQ, s);
      scene.fog.near = lerp(260, 110, s);
      scene.fog.far = lerp(640, radius * T + 90, s);
      if (game.landT == 1) {
        game.mode = 'play';
        $('hud').hidden = false;
        cockpit.visible = P.bike;
      }
    } else {
      camera.position.copy(eye);
      camera.quaternion.copy(eQ);
    }
    focus.x = P.x;
    focus.z = P.z;
    if (P.bike) {
      cockpit.position.set(P.x - Math.sin(P.yaw) * 0.74, eye.y - 0.43, P.z - Math.cos(P.yaw) * 0.74);
      cockpit.rotation.set(0, P.yaw + P.steer * 0.22, P.steer * 0.06, 'YXZ');
    }
    if (game.mode == 'play') {
      carillon(dt);
      if ((tH -= dt) < 0) {
        tH = 0.1;
        hud(sp);
        streetName();
      }
    }
    // drop the resolution on slow machines
    if (game.mode == 'play' && ++frames > 60 && raw < 0.5) {
      slow = lerp(slow, raw, 0.03);
      if (slow > 0.034 && renderer.getPixelRatio() > 0.75) {
        renderer.setPixelRatio(renderer.getPixelRatio() * 0.82);
        size();
        slow = 0.016;
        frames = -60;
      }
    }
  }
  people(dt);
  // the sun's shadows follow the player in steps, looking ahead, so their edges do not crawl
  const step = v => Math.round(v / 4) * 4;
  if (game.mode == 'title') aimSun(step(focus.x), step(focus.z), 230);
  else aimSun(step(focus.x - Math.sin(P.yaw) * 35), step(focus.z - Math.cos(P.yaw) * 35), 75);
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
}
setTime(0);
if (shotName) {
  const { takeShot } = await import('./shots.js');
  await takeShot(shotName).catch(e => (document.body.dataset.shot = `failed: ${e.message}`));
} else {
  stream();
  requestAnimationFrame(frame);
}
// for the console and the tests
window.__game = { P, game, tiles, cls, setTime, goTo, PLACES, renderer, free, begin, camera };
