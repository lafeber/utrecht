// A game controller: left stick to move, right stick to look, and the buttons as on every other.
import { act } from './actions.js';
import { bike, joy, keys, look } from './input.js';
import { jump, P, view } from './player.js';
import { bell } from '../audio.js';
import { menu, open } from '../ui/menu.js';
import { nextHour } from '../ui/clock.js';

let was = [],
  used = false;
const dead = v => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
/** Keys that a button holds down. */
const HOLD = { 1: 'KeyC', 4: 'KeyQ', 5: 'KeyE', 7: 'ShiftLeft', 10: 'ShiftLeft' };
export function readPad(dt) {
  const pad = navigator.getGamepads?.().find(p => p?.connected && p.mapping == 'standard');
  if (!pad) return;
  const now = pad.buttons.map(b => b.pressed),
    hit = i => now[i] && !was[i],
    [x, y, u, v] = pad.axes.map(dead);
  if (x || y || u || v || now.some(Boolean)) used = true;
  if (!used) return;
  if (hit(9)) menu(!open());
  if (!open()) {
    Object.assign(joy, { x, y, up: now[0] ? 1 : 0 });
    look(u * dt * 1150, v * dt * 800);
    for (const [i, k] of Object.entries(HOLD)) now[i] ? keys.add(k) : was[i] && keys.delete(k);
    if (hit(0)) P.bike ? bell() : jump();
    if (hit(2)) act();
    if (hit(3)) bike();
    if (hit(8)) view.third = !view.third;
    if (hit(12)) nextHour();
  }
  was = now;
}
