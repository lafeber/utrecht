// Up the Domtoren: 70 metres of stairs, in the time it takes to blink.
import { $ } from '../dom.js';
import { origin } from '../state.js';
import { DOM } from '../world/landmarks.js';
import { floor } from '../world/tiles.js';
import { offer } from './actions.js';
import { land, P, setBike } from './player.js';

const at = (a, b) => {
  const c = Math.cos(DOM.turn),
    s = Math.sin(DOM.turn);
  return [DOM.x + a * c - b * s - origin.x, origin.y - (DOM.y + a * s + b * c)];
};
let busy = false;
/** Offers the stairs when the player stands near them, at the bottom or on top. */
offer(() => {
  if (P.swim || P.ride || busy) return null;
  const [x, z] = at(0, 0),
    up = P.y > 40;
  if (!up && (Math.hypot(P.x - x, P.z - z) > 17 || floor(...at(0, -7.5)).h < 40)) return null;
  return { text: up ? 'back down' : 'climb the Domtoren', run: () => takeStairs(!up) };
});
function takeStairs(up) {
  busy = true;
  const fade = $('fade');
  fade.classList.add('on');
  setTimeout(() => {
    setBike(false);
    if (up) {
      const [x, z] = at(0, -7.5);
      land(x, z);
      P.yaw = Math.PI + DOM.turn;
      P.pitch = -0.18;
    } else {
      const [x, z] = at(13.5, 0);
      land(x, z);
      P.yaw = DOM.turn + Math.PI / 2;
      P.pitch = 0.3;
    }
    P.vx = P.vz = 0;
    fade.classList.remove('on');
    busy = false;
  }, 450);
}
