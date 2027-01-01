// Listens to the game: where the walls, the water, the trees and the people are, and what that should sound like.
import { game, origin } from '../state.js';
import { camera } from '../render/engine.js';
import { U } from '../render/uniforms.js';
import {
  chain,
  coo,
  ear,
  flutter,
  quack,
  ring,
  skate,
  step,
  strikeHour,
  strokeSound,
  surround,
  tramBell,
} from '../audio.js';
import { treesNear } from '../props/trees.js';
import { crowdNear } from '../life/people.js';
import { flockAt } from '../life/birds.js';
import { traffic } from '../life/traffic.js';
import { my } from '../water/boats.js';
import { ducks } from '../water/float.js';
import { own } from '../player/bike.js';
import { DOM } from './landmarks.js';
import { cls, floor } from './tiles.js';

const s = {
  under: false,
  wind: 0,
  rain: 0,
  shore: 0,
  trees: 0,
  walls: 0,
  wake: 0,
  engine: 0,
  night: 0,
  riding: false,
  talk: [],
};
let look = 0,
  lastStep = 0,
  lastPedal = 0,
  lastStroke = 0,
  hour = null,
  tAnimal = 3,
  tTram = 0;
export function listen(dt, P) {
  const { x, y, z } = camera.position;
  Object.assign(ear, { x, y, z, yaw: P.yaw });
  if ((look -= dt) < 0) {
    look = 0.35;
    // how closed in it is: walls around, and a roof
    let wall = 0,
      shore = 0;
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236;
      for (let d = 1; d < 9; d += 1.5) {
        const c = cls(x + Math.cos(a) * d, z + Math.sin(a) * d),
          g = floor(x + Math.cos(a) * d, z + Math.sin(a) * d, -1e3);
        if (g.c == 1 && Math.abs(g.h - y) < 4) shore = Math.max(shore, 1 - d / 9);
        if (c == 9 || g.h > y + 1) {
          wall += 1 / 12 / (1 + d * 0.12);
          break;
        }
      }
    }
    const top = floor(x, z);
    s.roof = top.c != 9 && top.h > y + 0.3;
    s.walls = s.roof ? 1 : Math.min(1, wall * 1.1);
    s.shore = shore;
    s.trees = Math.min(1, treesNear(x, z, 22).length / 6);
    s.talk = crowdNear(x, z, 18);
  }
  s.under = U.under.value > 0;
  s.wind = U.wind.value;
  s.rain = U.rain.value;
  s.night = U.night.value;
  s.winter = U.season.value == 2;
  s.riding = P.bike;
  s.speed = Math.hypot(P.vx, P.vz);
  s.wake = my.boat ? s.speed : P.swim ? s.speed * 0.5 : 0;
  s.engine = my.boat?.kind == 'sloop' ? Math.abs(my.go.push) * 0.05 : 0;
  if (P.ride) s.engine = 0.05 + 0.018 * P.ride.q.at.v;
  for (const t of traffic) {
    if (P.ride?.q.key == t.key) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < 45) s.engine = Math.max(s.engine, 0.2 * (1 - d / 45) ** 2 * (0.5 + t.v * 0.1));
    if (t.tram && d < 22 && game.mode == 'play' && (tTram -= dt) < 0) {
      tTram = 9;
      tramBell(t);
    }
  }
  surround(dt, s);
  if (game.mode != 'play') return;
  const on = !P.swim && !P.bike && !my.boat && !P.air && !P.ride;
  if (on && s.speed > 0.4) {
    const n = Math.floor((P.bob * 0.95) / Math.PI);
    if (n != lastStep) {
      const c = floor(P.x, P.z, P.y).c;
      if (c == 1) skate(s.speed);
      else step(c, s.speed, U.damp.value, U.snow.value);
    }
    lastStep = n;
  }
  if (P.bike) {
    const n = Math.floor(own.pedal / 6.2832);
    if (n != lastPedal) chain();
    lastPedal = n;
  }
  if (P.swim && s.speed > 0.4) {
    const n = Math.floor(P.bob / 6.2832);
    if (n != lastStroke) strokeSound();
    lastStroke = n;
  }
  if ((tAnimal -= dt) < 0) {
    tAnimal = 2.5 + Math.random() * 6;
    const d = ducks[Math.floor(Math.random() * ducks.length)],
      f = flockAt();
    if (d && Math.random() < 0.6) quack(d);
    else if (f && Math.random() < 0.7) f.up ? flutter(f) : coo(f);
    else {
      const q = crowdNear(x, z, 30, true);
      if (q.length) ring(q[0]);
    }
  }
  // the Dom strikes the hour, and the half hour once
  const h = Math.floor(game.seconds / 1800);
  if (hour != null && h != hour && (h - hour == 1 || (h == 0 && hour == 47)))
    strikeHour({ x: DOM.x - origin.x, z: origin.y - DOM.y }, h % 2 ? 1 : (h / 2) % 12 || 12, h % 2 == 1);
  hour = h;
}
