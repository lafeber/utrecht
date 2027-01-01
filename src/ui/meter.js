// F3: how long a picture takes and what is in it. And a ride that is always the same, to measure with: /?ride
import { $ } from '../dom.js';
import { renderer } from '../render/engine.js';
import { level } from '../render/quality.js';

renderer.info.autoReset = false;
const box = $('meter');
let on = false,
  n = 0;
const last = [];
export const toggleMeter = () => (box.hidden = !(on = !on));
/** What the last picture took: the whole of it, mirror and shadows included. */
export const cost = { calls: 0, triangles: 0 };
export function count(ms) {
  cost.calls = renderer.info.render.calls;
  cost.triangles = renderer.info.render.triangles;
  renderer.info.reset();
  last.push(ms);
  if (last.length > 90) last.shift();
  if (!on || n++ % 15) return;
  const s = [...last].sort((a, b) => a - b),
    mid = s[s.length >> 1],
    m = renderer.info.memory,
    heap = performance.memory ? `\n${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB script` : '';
  box.textContent = `${(1000 / mid).toFixed(0)} fps  ${mid.toFixed(1)} ms  worst ${s.at(-1).toFixed(0)} ms\n${cost.calls} draw calls\n${(cost.triangles / 1e6).toFixed(2)} M triangles\n${m.geometries} shapes, ${m.textures} textures${heap}\n${renderer.domElement.width} × ${renderer.domElement.height}, ${level.now}`;
}
/** Middle and worst of a list of frames [ms, calls, triangles]. */
export function summary(frames) {
  const col = i => frames.map(f => f[i]).sort((a, b) => a - b),
    at = (l, q) => l[Math.min(l.length - 1, Math.floor(l.length * q))],
    [t, c, v] = [0, 1, 2].map(col);
  return {
    frames: frames.length,
    ms: at(t, 0.5),
    ms95: at(t, 0.95),
    calls: at(c, 0.5),
    callsMax: c.at(-1),
    triangles: at(v, 0.5),
    trianglesMax: v.at(-1),
  };
}
