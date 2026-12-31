import { toRD } from './state.js';
import { PLACES } from './places.js';
import { P } from './player/player.js';
let ac;
export function audio() {
  try {
    ac ??= new AudioContext();
    ac.resume();
  } catch {}
}
export function ding(f, t = 0, vol = 0.2, len = 1.2) {
  if (!ac) return;
  for (const [m, a] of [
    [1, 1],
    [2.01, 0.5],
    [2.99, 0.3],
    [4.2, 0.15],
  ]) {
    const o = ac.createOscillator(),
      g = ac.createGain();
    o.frequency.value = f * m;
    g.gain.setValueAtTime(vol * a, ac.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + len / m);
    o.connect(g).connect(ac.destination);
    o.start(ac.currentTime + t);
    o.stop(ac.currentTime + t + len);
  }
}
export function bell() {
  audio();
  ding(2100, 0, 0.12, 0.7);
  ding(2100, 0.14, 0.12, 0.9);
}
let carT = 6;
export function carillon(dt) {
  carT -= dt;
  if (carT > 0 || !ac) return;
  carT = 45;
  const [X, Y] = toRD(P.x, P.z),
    d = Math.hypot(X - PLACES[0].x, Y - PLACES[0].y);
  if (d > 320) return;
  const v = 0.07 * (1 - d / 320);
  [0, 4, 7, 12, 9, 7, 4, 2, 7, 0].forEach((n, i) => ding(392 * 2 ** (n / 12), i * 0.42, v, 3));
}
