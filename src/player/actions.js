// What can be done here and now, with F or with one button: climb a tower, step into a boat, fish up a bike.
import { $ } from '../dom.js';
import { game } from '../state.js';
import { open } from '../ui/menu.js';
import { tr } from '../ui/lang.js';

const offers = [];
let now = null;
/** offer() returns { text, run } or null. The first one that has something to say gets the button. */
export const offer = fn => offers.push(fn);
const button = $('climb');
export function lookAround() {
  now = null;
  if (game.mode == 'play' && !open()) for (const f of offers) if ((now = f())) break;
  button.hidden = !now;
  const text = now ? `F  ${tr(now.text)}` : '';
  if (button.textContent != text) button.textContent = text;
}
export function act() {
  now?.run();
  lookAround();
}
button.onclick = () => {
  act();
  $('c').focus();
};
