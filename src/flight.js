// The opening: high above the city, down past the Domtoren, and onto the street in one movement.
import * as THREE from 'three';
import { $ } from './dom.js';
import { origin } from './state.js';
import { clamp } from './math.js';
import { camera } from './render/engine.js';
import { eQ, eye } from './player/player.js';
import { DOM } from './world/landmarks.js';
import { floor } from './world/tiles.js';
import { tr } from './ui/lang.js';

/** Where one can begin, in metres RD, and what to look at. */
export const STARTS = [
  { name: 'Domplein', x: 136822, y: 455876, at: [136778, 455855] },
  { name: 'The wharf', x: 136526, y: 455978.5, at: [136600, 455986] },
  { name: 'The station', x: 136068, y: 455868, at: [136190, 455990] },
  { name: 'The singel', x: 137235, y: 455822, at: [137215, 455760] },
];
export function choices(pick) {
  const draw = () => {
    for (const l of $('spots').querySelectorAll('label')) l.remove();
    STARTS.forEach((s, i) => {
      const l = document.createElement('label'),
        r = Object.assign(document.createElement('input'), { type: 'radio', name: 'spot', checked: i == chosen });
      r.onchange = () => pick(STARTS[(chosen = i)]);
      l.append(r, tr(s.name));
      $('spots').append(l);
    });
  };
  let chosen = 0;
  draw();
  addEventListener('language', draw);
}
const look = new THREE.Matrix4(),
  q0 = new THREE.Quaternion(),
  q1 = new THREE.Quaternion(),
  up = new THREE.Vector3(0, 1, 0),
  aim = new THREE.Vector3(),
  dom = () => new THREE.Vector3(DOM.x - origin.x, 60, origin.y - DOM.y);
let t0 = null;
/** Round the tower, far below the clouds; it comes down from higher while the city loads. */
export function circle(now, far) {
  t0 ??= now;
  const t = (now - t0) / 1000,
    a = t * 0.035 + 2.3,
    k = Math.exp(-t / 7),
    r = (far ? 560 : 260) + 700 * k * far,
    d = dom();
  camera.position.set(d.x + Math.cos(a) * r, (far ? 235 : 130) + 700 * k * far, d.z + Math.sin(a) * r);
  camera.lookAt(d.x, innerHeight > 560 ? -40 : 20, d.z);
}
let path = null,
  from = null;
export const LENGTH = 10.5; // seconds
export function takeOff() {
  const d = dom(),
    end = eye.clone(),
    ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(eQ).setY(0).normalize(),
    here = camera.position.clone(),
    side = new THREE.Vector3(here.x - d.x, 0, here.z - d.z).normalize(),
    // past the tower at the height of its lantern, on the side we come from, turning towards the end
    turn = side.clone().applyAxisAngle(up, side.x * (end.z - d.z) - side.z * (end.x - d.x) > 0 ? -0.9 : 0.9),
    roof = (x, z) => Math.max(0, floor(x, z).h),
    b = end.clone().addScaledVector(ahead, -38),
    c = end.clone().addScaledVector(ahead, -9);
  b.y = Math.max(end.y + 17, roof(b.x, b.z) + 7);
  c.y = Math.max(end.y + 3.2, roof(c.x, c.z) + 1.5);
  path = new THREE.CatmullRomCurve3(
    [here, d.clone().addScaledVector(side, 150).setY(135), d.clone().addScaledVector(turn, 62).setY(84), b, c, end],
    false,
    'centripetal',
  );
  from = camera.quaternion.clone();
}
/** Where the camera is at t, 0 to 1. Returns the height above the street at the end. */
export function glide(t) {
  // quick in the middle, soft at both ends
  const s = t < 0.5 ? 2 * t * t : 1 - (1 - t) ** 2 * 2,
    k = clamp(0.35 * t + 0.65 * s, 0, 1);
  path.points.at(-1).copy(eye);
  path.updateArcLengths();
  path.getPointAt(k, camera.position);
  const d = dom(),
    w = THREE.MathUtils.smoothstep(t, 0.42, 0.72);
  // first the tower, then the way we go, then what the walker sees
  path.getPointAt(Math.min(1, k + 0.07), aim);
  q0.setFromRotationMatrix(look.lookAt(camera.position, d, up));
  if (aim.distanceTo(camera.position) > 0.5) q1.setFromRotationMatrix(look.lookAt(camera.position, aim, up));
  else q1.copy(eQ);
  q0.slerp(q1, w).slerp(eQ, THREE.MathUtils.smoothstep(t, 0.78, 1));
  camera.quaternion.slerpQuaternions(from, q0, THREE.MathUtils.smoothstep(t, 0, 0.2));
}
