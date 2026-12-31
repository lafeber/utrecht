import { $ } from '../dom.js';
import { game } from '../state.js';
import { setTime } from '../render/sky.js';
import { geocode, PLACES } from '../places.js';
import { begin, goTo, P, setBike } from '../player/player.js';
import { keys } from '../player/input.js';
import { dist, fmt } from './distance.js';
import { toast } from './toast.js';
export function panel(on) {
  $('panel').hidden = !on;
  if (!on) {
    $('c').focus();
    return;
  }
  keys.clear();
  $('msg').textContent = 'Or choose one of the twelve:';
  $('list').replaceChildren(
    ...PLACES.map(p => {
      const li = document.createElement('li'),
        b = document.createElement('button'),
        a = document.createElement('span'),
        c = document.createElement('span');
      a.textContent = p.name;
      if (p.done) a.className = 'done';
      c.textContent = p.done ? 'found' : fmt(dist(p));
      b.append(a, c);
      b.onclick = () => {
        panel(false);
        travel(p);
      };
      li.append(b);
      return li;
    }),
  );
}
function travel(p) {
  goTo(p.x, p.y);
  game.lookAt = p;
}
$('find').onsubmit = async e => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (!q) return;
  $('msg').textContent = 'Looking it up…';
  try {
    const r = await geocode(/utrecht|,/i.test(q) ? q : q + ', Utrecht');
    if (!r) {
      $('msg').textContent = 'No address found. Try street, number and town.';
      return;
    }
    panel(false);
    travel(r);
    toast(r.name, 'Building the streets around it.', 4000);
  } catch {
    $('msg').textContent = 'Address search is not answering right now.';
  }
};
$('bPlaces').onclick = () => panel(true);
$('bClose').onclick = () => panel(false);
$('bBike').onclick = () => {
  if (!P.swim) setBike(!P.bike);
  $('c').focus();
};
$('bTime').onclick = () => {
  setTime((game.tod + 1) % 3);
  $('c').focus();
};
$('bWalk').onclick = () => begin(false);
$('bRide').onclick = () => begin(true);
