// Up the Domtoren: 70 metres of stairs, in the time it takes to blink.
import { $ } from '../dom.js';
import { game, origin } from '../state.js';
import { DOM } from '../world/landmarks.js';
import { floor } from '../world/tiles.js';
import { land, P, setBike } from './player.js';

const at = (a, b) => {
  const c = Math.cos(DOM.turn),
    s = Math.sin(DOM.turn);
  return [DOM.x + a * c - b * s - origin.x, origin.y - (DOM.y + a * s + b * c)];
};
let where = null,
  busy = false;
const button = $('climb');
/** Offers the stairs when the player stands near them, at the bottom or on top. */
export function stairs() {
  const [x, z] = at(0, 0),
    d = Math.hypot(P.x - x, P.z - z),
    up = P.y > 40,
    now =
      game.mode == 'play' && !P.swim && (up || d < 17) && floor(...at(0, -6.6)).h > 40 ? (up ? 'down' : 'up') : null;
  if (now == where) return;
  where = now;
  button.hidden = !now;
  button.textContent = now == 'up' ? 'E: climb the Domtoren' : 'E: back down';
}
export function takeStairs() {
  if (!where || busy) return;
  busy = true;
  const up = where == 'up',
    fade = $('fade');
  fade.classList.add('on');
  setTimeout(() => {
    setBike(false);
    if (up) {
      const [x, z] = at(0, -6.7);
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
button.onclick = () => {
  takeStairs();
  $('c').focus();
};
