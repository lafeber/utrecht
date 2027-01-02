// Three levels of beauty. In the first seconds the game measures itself and picks one; the player can overrule it.
import { touch } from '../dom.js';
import { crowd } from '../life/people.js';
import { figures } from '../life/figure.js';
import { lawn } from '../props/litter.js';
import { reach, rescatter } from '../props/scatter.js';
import { near, restale } from '../props/trees.js';
import { fine, setRadius } from '../world/tiles.js';
import { joiner } from '../world/windows.js';
import { renderer, size } from './engine.js';
import { effects } from './post.js';
import { sun } from './sun.js';

export const LEVELS = {
  low: {
    pixels: 0.8,
    mirror: false,
    ao: false,
    bloom: false,
    shadow: 1024,
    far: 150,
    things: 0.55,
    trees: 22,
    grass: 0,
    people: 0.45,
    detail: 5,
    tiles: 1,
    trim: 45,
    shade: 0,
    windows: 0,
  },
  medium: {
    pixels: 1,
    mirror: true,
    ao: false,
    bloom: true,
    shadow: 1024,
    far: 220,
    things: 0.8,
    trees: 38,
    grass: 11,
    people: 0.75,
    detail: 9,
    tiles: 2,
    trim: 90,
    shade: 12,
    windows: 28,
  },
  high: {
    pixels: 1.75,
    mirror: true,
    ao: true,
    bloom: true,
    shadow: 2048,
    far: 300,
    things: 1,
    trees: 55,
    grass: 17,
    people: 1,
    detail: 14,
    tiles: 2,
    trim: 140,
    shade: 22,
    windows: 48,
  },
};
export const level = { now: null, chosen: 'auto', far: 300 };
export function setLevel(name) {
  const q = LEVELS[name];
  level.now = name;
  level.far = q.far;
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? Math.min(1.3, q.pixels) : q.pixels));
  Object.assign(effects, { mirror: q.mirror, ao: q.ao, bloom: q.bloom, water: true });
  for (const l of sun.lights) {
    if (l.shadow.mapSize.x == q.shadow) continue;
    l.shadow.mapSize.set(q.shadow, q.shadow);
    l.shadow.map?.dispose();
    l.shadow.map = null;
  }
  reach.k = q.things;
  near.trees = q.trees;
  lawn.reach = q.grass;
  crowd.k = q.people;
  figures.detail = q.detail;
  setRadius(q.tiles);
  Object.assign(fine, { far: q.trim, shadow: q.shade });
  joiner.reach = q.windows;
  rescatter();
  restale();
  size();
}
/** From frame times in ms, the level that will stay above 60 (or on a phone 30) pictures per second. */
export function judge(times, now, goal = touch ? 33 : 16.7) {
  const t = [...times].sort((a, b) => a - b)[Math.floor(times.length * 0.6)],
    order = ['low', 'medium', 'high'],
    i = order.indexOf(now);
  // a screen shows no more than 60: at 17 ms there may be room to spare, so the start is high
  if (t <= goal * 1.25) return now;
  return order[Math.max(0, i - (t > goal * 2.4 ? 2 : 1))];
}
const times = [];
let wait = 1.5,
  rounds = 0;
/** Once per frame while playing. */
export function watch(ms, dt) {
  if (level.chosen != 'auto' || rounds > 3) return;
  if ((wait -= dt) > 0 || ms > 400) return;
  times.push(ms);
  if (times.length < 90) return;
  const next = judge(times, level.now);
  times.length = 0;
  wait = 2;
  rounds++;
  if (next != level.now) setLevel(next);
  else if (rounds > 1) rounds = 9;
}
export function choose(name) {
  level.chosen = name;
  rounds = 0;
  times.length = 0;
  wait = 1.5;
  setLevel(name == 'auto' ? (touch ? 'low' : 'high') : name);
}
