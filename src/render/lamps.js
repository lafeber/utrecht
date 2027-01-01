// The eight street lamps that matter most get to shine for real.
import { kind, thingsNear } from '../props/scatter.js';
import { camera } from './engine.js';
import { U } from './uniforms.js';

kind('light', [], { far: 60 });
let t = 0;
const chosen = [];
export function updateLamps(dt, force = false) {
  if (U.night.value < 0.3) return;
  if ((t -= dt) < 0 || force) {
    t = 0.25;
    const { x, z } = camera.position,
      e = camera.matrixWorld.elements,
      all = thingsNear('light', x, z, 46).map(l => {
        const dx = l.x - x,
          dz = l.z - z,
          d = Math.hypot(dx, dz);
        // those behind the eye count as further away
        return { ...l, d, far: d + (dx * e[8] + dz * e[10] > 4 ? 18 : 0) };
      });
    all.sort((a, b) => a.far - b.far);
    chosen.length = 0;
    chosen.push(...all.slice(0, 8));
  }
  U.lamps.value.forEach((v, i) => {
    const l = chosen[i];
    if (!l) return v.set(0, -1e3, 0, 0);
    const d = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    v.set(l.x, l.y + 4.35, l.z, Math.max(0, Math.min(1, (46 - d) / 12)));
  });
}
