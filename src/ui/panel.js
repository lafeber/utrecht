import { $ } from '../dom.js';
import { game } from '../state.js';
import { own } from '../player/bike.js';
import { my } from '../water/boats.js';
import { menu } from './menu.js';
import { tr } from './lang.js';
import { geocode, PLACES } from '../places.js';
import { begin, goTo, P, setBike } from '../player/player.js';
import { keys } from '../player/input.js';
import { dist, fmt } from './distance.js';
import { hail } from '../player/ride.js';
import { toast } from './toast.js';
export function panel(on) {
  $('panel').hidden = !on;
  if (!on) {
    $('c').focus();
    return;
  }
  keys.clear();
  $('msg').textContent = tr('Or choose one of the twelve:');
  $('along').replaceChildren(
    ...[
      ['Bus', 3],
      ['Tram', 0],
      ['Train', 2],
    ].map(([name, type]) => {
      const b = document.createElement('button');
      b.textContent = tr(name);
      b.onclick = () => {
        panel(false);
        if (!hail(type)) toast('None of those is under way right now', 'Try another time of the day.', 4000);
      };
      return b;
    }),
  );
  $('list').replaceChildren(
    ...PLACES.map(p => {
      const li = document.createElement('li'),
        b = document.createElement('button'),
        a = document.createElement('span'),
        c = document.createElement('span');
      a.textContent = p.name;
      if (p.done) a.className = 'done';
      c.textContent = p.done ? tr('found') : fmt(dist(p));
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
  $('msg').textContent = tr('Looking it up…');
  try {
    const r = await geocode(/utrecht|,/i.test(q) ? q : q + ', Utrecht');
    if (!r) {
      $('msg').textContent = tr('No address found. Try street, number and town.');
      return;
    }
    panel(false);
    travel(r);
    toast(r.name, 'Building the streets around it.', 4000);
  } catch {
    $('msg').textContent = tr('Address search is not answering right now.');
  }
};
$('bPlaces').onclick = () => {
  menu(false);
  panel(true);
};
$('bClose').onclick = () => panel(false);
$('bFetch').onclick = () => {
  own.at = null;
  menu(false);
  if (!P.swim && !my.boat) setBike(true);
};
$('bWalk').onclick = () => begin(false);
$('bRide').onclick = () => begin(true);
