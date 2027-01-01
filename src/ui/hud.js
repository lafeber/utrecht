import { LOCATIESERVER } from '../config.js';
import { $ } from '../dom.js';
import { game, toRD } from '../state.js';
import { ding } from '../audio.js';
import { PLACES } from '../places.js';
import { P } from '../player/player.js';
import { dist, fmt } from './distance.js';
import { drawMap } from './map.js';
import { toast } from './toast.js';
import { tr } from './lang.js';
let target = null;
let lastS = [1e9, 0],
  street = 'Utrecht';
export async function streetName() {
  if (Math.hypot(P.x - lastS[0], P.z - lastS[1]) < 18) return;
  lastS = [P.x, P.z];
  const [X, Y] = toRD(P.x, P.z);
  try {
    const r = await fetch(
        `${LOCATIESERVER}reverse?X=${X.toFixed(0)}&Y=${Y.toFixed(0)}&rows=1&type=adres&fl=straatnaam,weergavenaam`,
      ),
      d = (await r.json()).response.docs[0];
    street = d?.straatnaam || d?.weergavenaam?.replace(/ \d.*/, '') || street;
    $('sign').textContent = street;
  } catch {}
}
export function hud(sp) {
  $('speed').innerHTML = `${Math.round(sp * 3.6)} <small>km/h</small>`;
  const left = PLACES.filter(p => !p.done);
  target = left.sort((a, b) => dist(a) - dist(b))[0] || null;
  if (target) {
    const [X, Y] = toRD(P.x, P.z),
      a = Math.atan2(target.x - X, target.y - Y) + P.yaw;
    $('goal').hidden = false;
    $('goal').firstElementChild.style.transform = `rotate(${a}rad)`;
    $('goal').lastElementChild.textContent = `${target.name} ${fmt(dist(target))} · ${12 - left.length}/12`;
    if (dist(target) < 48 && !game.pendingSpot) {
      target.done = true;
      toast(target.name, target.txt, 9000);
      ding(880, 0, 0.1);
      ding(1174, 0.15, 0.1);
      try {
        localStorage.utrecht = JSON.stringify(PLACES.filter(p => p.done).map(p => p.name));
      } catch {}
    }
  } else $('goal').lastElementChild.textContent = tr('All twelve found');
  drawMap(target);
}
