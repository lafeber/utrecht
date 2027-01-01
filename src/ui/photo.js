// Photo mode: time stands still, the camera flies, and the lens can do what lenses do.
import * as THREE from 'three';
import { $ } from '../dom.js';
import { clamp } from '../math.js';
import { game } from '../state.js';
import { camera, renderer, size } from '../render/engine.js';
import { draw, lens } from '../render/post.js';
import { setClock } from '../render/sky.js';
import { keys } from '../player/input.js';
import { eE, view } from '../player/player.js';
import { floor } from '../world/tiles.js';
import { clockText } from './clock.js';

const box = $('photo'),
  out = id => $(id).parentElement.querySelector('output'),
  ray = new THREE.Vector3();
export const photo = { on: false, yaw: 0, pitch: 0, mm: 28, focus: 8 };
const show = () => {
  // 24 mm high film
  camera.fov = (2 * Math.atan(12 / photo.mm) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  dispatchEvent(new Event('sized'));
  const stop = +$('fStop').value,
    n = 16 / 1.32 ** stop;
  lens.open = stop ? ((photo.mm / 1000) ** 2 / n) * 26 : 0;
  lens.focus = photo.focus;
  $('fLens').value = photo.mm;
  out('fLens').textContent = `${Math.round(photo.mm)} mm`;
  out('fStop').textContent = stop ? `f/${n.toFixed(1)}` : '–';
  out('fFocus').textContent = `${photo.focus < 10 ? photo.focus.toFixed(1) : Math.round(photo.focus)} m`;
  out('fTime').textContent = clockText();
};
export function photoMode(on) {
  if (on == photo.on) return;
  photo.on = on;
  box.hidden = !on;
  $('hud').hidden = on;
  $('pause').hidden = true;
  if (on) {
    document.exitPointerLock?.();
    eE.setFromQuaternion(camera.quaternion, 'YXZ');
    Object.assign(photo, { yaw: eE.y, pitch: eE.x, third: view.third });
    view.third = true; // you are in the picture yourself
    $('fTime').value = game.seconds / 3600;
    show();
  } else {
    view.third = photo.third;
    lens.open = 0;
    size();
    $('c').focus();
  }
}
/** Flies the camera; once per frame. */
export function fly(dt) {
  const k = (...c) => (c.some(q => keys.has(q)) ? 1 : 0),
    f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'),
    s = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
    u = k('Space') - k('KeyC', 'ControlLeft'),
    v = (k('ShiftLeft', 'ShiftRight') ? 16 : 4) * dt;
  camera.rotation.set(photo.pitch, photo.yaw, 0, 'YXZ');
  camera.getWorldDirection(ray);
  camera.position.addScaledVector(ray, f * v);
  camera.position.x += Math.cos(photo.yaw) * s * v;
  camera.position.z -= Math.sin(photo.yaw) * s * v;
  const p = camera.position;
  p.y = clamp(p.y + u * v, floor(p.x, p.z, p.y).h + 0.15, 260);
}
export function turnPhoto(dx, dy) {
  const k = (0.0024 * 28) / photo.mm;
  photo.yaw += dx * k;
  photo.pitch = clamp(photo.pitch + dy * k, -1.5, 1.5);
}
const c = $('c');
c.addEventListener('wheel', e => {
  if (!photo.on) return;
  photo.mm = clamp(photo.mm * Math.exp(-e.deltaY * 0.001), 12, 200);
  show();
});
let down = null;
c.addEventListener('pointerdown', e => photo.on && (down = [e.clientX, e.clientY]));
c.addEventListener('pointerup', e => {
  if (!photo.on || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  // walk along the line of sight until something is in the way
  ray
    .set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize();
  const p = camera.position.clone();
  let d = 0.5;
  for (; d < 300; d += 0.1 + d * 0.01) {
    p.copy(camera.position).addScaledVector(ray, d);
    const g = floor(p.x, p.z, p.y);
    if (p.y < g.h + 0.02 || g.c == 9) break;
  }
  photo.focus = d;
  $('fFocus').value = (Math.log(d / 0.5) / Math.log(600)) * 100;
  show();
});
$('fLens').oninput = e => ((photo.mm = +e.target.value), show());
$('fStop').oninput = show;
$('fFocus').oninput = e => ((photo.focus = 0.5 * 600 ** (e.target.value / 100)), show());
$('fTime').oninput = e => {
  setClock((+e.target.value % 24) * 3600);
  show();
};
$('bSnap').onclick = () => {
  // at twice the size, when the machine can
  const was = renderer.getPixelRatio();
  renderer.setPixelRatio(Math.min(3, (3840 / innerWidth) * 1));
  renderer.setSize(innerWidth, innerHeight, false);
  dispatchEvent(new Event('sized'));
  for (let i = 0; i < 3; i++) draw(Infinity);
  $('c').toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `utrecht-${clockText().replace(':', '')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  renderer.setPixelRatio(was);
  renderer.setSize(innerWidth, innerHeight, false);
  dispatchEvent(new Event('sized'));
};
$('bPhoto').onclick = () => photoMode(true);
$('bPhotoClose').onclick = () => photoMode(false);
