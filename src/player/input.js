import { $, touch } from '../dom.js';
import { clamp } from '../math.js';
import { game } from '../state.js';
import { bigMap } from '../ui/bigmap.js';
import { menu, mute, open } from '../ui/menu.js';
import { toggleMeter } from '../ui/meter.js';
import { photo, photoMode, turnPhoto } from '../ui/photo.js';
import { settings } from '../settings.js';
import { nextHour } from '../ui/clock.js';
import { bell } from '../audio.js';
import { panel } from '../ui/panel.js';
import { U } from '../render/uniforms.js';
import { my } from '../water/boats.js';
import { act, offer } from './actions.js';
import { fetchBike, fishing, park } from './bike.js';
import { boarding } from '../water/boats.js';
import { disembark, embark, jump, offIce, P, setBike, view } from './player.js';
import { boardOffer, rideOffer } from './ride.js';
import './tower.js';

/** On or off the bike. */
export function bike() {
  if (P.swim || P.ride || my.boat || game.mode != 'play') return;
  if (P.bike) {
    setBike(false);
    park(P);
  } else if (fetchBike(P, U.time.value)) setBike(true);
}
offer(rideOffer);
offer(boardOffer);
offer(() => my.boat && { text: 'step out', run: disembark });
offer(() => (P.bike ? null : fishing(P)));
offer(offIce);
offer(() => (P.bike || P.ride || P.climb || U.ice.value ? null : boarding(P, embark)));
export const keys = new Set(),
  joy = { x: 0, y: 0, up: 0 };
addEventListener('keydown', e => {
  if (e.target.tagName == 'INPUT') {
    if (e.code == 'Escape') panel(false);
    return;
  }
  if (game.mode == 'land') game.hurry = true;
  if (game.mode != 'play') return;
  keys.add(e.code);
  if (/Arrow|Space/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code == 'KeyB') bike();
  if (e.code == 'KeyF' || (e.code == 'KeyE' && !my.boat)) act();
  if (e.code == 'KeyV') view.third = !view.third;
  if (e.code == 'KeyT') nextHour();
  if (e.code == 'KeyP') {
    document.exitPointerLock?.();
    panel(true);
  }
  if (e.code == 'KeyM') bigMap($('bigmap').hidden);
  if (e.code == 'KeyN') mute();
  if (e.code == 'KeyO') photoMode(!photo.on);
  if (e.code == 'F3') {
    e.preventDefault();
    toggleMeter();
  }
  if (e.code == 'Escape') {
    if (photo.on) photoMode(false);
    else if (!$('bigmap').hidden) bigMap(false);
    else if (!$('panel').hidden) panel(false);
    else menu($('pause').hidden);
  }
  if (e.code == 'Space' && !open()) P.bike ? bell() : jump();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('pointerdown', () => game.mode == 'land' && game.landT > 0.05 && (game.hurry = true));
// Esc frees the mouse, and that is when one wants the menu
let locked = false;
document.addEventListener('pointerlockchange', () => {
  const now = !!document.pointerLockElement;
  if (locked && !now && game.mode == 'play' && !open()) menu(true);
  locked = now;
});
export const look = (dx, dy, k = 0.0022) => {
  if (photo.on) return turnPhoto(dx, dy);
  if (game.mode != 'play' || open()) return;
  k *= settings.mouse;
  if (settings.flip) dy = -dy;
  P.yaw -= dx * k;
  P.pitch = clamp(P.pitch - dy * k, -1.35, 1.35);
};
let drag = null;
const cv = $('c');
cv.addEventListener('pointerdown', e => {
  if (game.mode != 'play') return;
  if (e.pointerType == 'mouse') {
    if (!photo.on)
      try {
        cv.requestPointerLock?.()?.catch?.(() => {});
      } catch {}
  }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', e => {
  if (document.pointerLockElement == cv) look(e.movementX, e.movementY);
  else if (drag?.id == e.pointerId) {
    look(e.clientX - drag.x, e.clientY - drag.y, 0.005);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
});
addEventListener('pointerup', e => {
  if (drag?.id == e.pointerId) drag = null;
});
if (touch) {
  const j = $('bJump'),
    b = $('bBike');
  j.hidden = b.hidden = false;
  b.onclick = bike;
  j.onpointerdown = () => {
    joy.up = 1;
    P.bike ? bell() : jump();
  };
  j.onpointerup = j.onpointercancel = j.onpointerleave = () => (joy.up = 0);
  const s = $('stick');
  s.hidden = false;
  const mv = e => {
    const r = s.getBoundingClientRect();
    let x = ((e.clientX - r.x) / r.width) * 2 - 1,
      y = ((e.clientY - r.y) / r.height) * 2 - 1;
    const l = Math.max(1, Math.hypot(x, y));
    Object.assign(joy, { x: x / l, y: y / l });
    s.firstChild.style.transform = `translate(${joy.x * 38}px,${joy.y * 38}px)`;
  };
  s.onpointerdown = e => {
    s.setPointerCapture(e.pointerId);
    mv(e);
  };
  s.onpointermove = e => s.hasPointerCapture(e.pointerId) && mv(e);
  s.onpointerup = s.onpointercancel = () => {
    Object.assign(joy, { x: 0, y: 0 });
    s.firstChild.style.transform = '';
  };
}
