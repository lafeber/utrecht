// Your own omafiets: how it rides, where it stands, and how to get it back out of the canal.
import { clamp, lerp } from '../math.js';
import { origin, toRD } from '../state.js';
import { DEPTH } from '../config.js';
import { rattle, squeal } from '../audio.js';
import { thingsNear } from '../props/scatter.js';
import { railNear } from '../life/traffic.js';
import { cls, floor } from '../world/tiles.js';
import { level } from '../water/index.js';
import { splash } from '../water/splash.js';
import { toast } from '../ui/toast.js';

/** Where it is, in metres RD, so it stays put when the world shifts. state: 'street', 'sunk' or 'rising'. */
export const own = {
  at: null,
  a: 0,
  state: 'street',
  t: 0,
  spin: 0,
  pedal: 0,
  tilt: 0,
  brake: 0,
  shake: 0,
  kick: 0,
  fall: 0,
};
try {
  const was = JSON.parse(localStorage.utrechtBike ?? 'null');
  if (was) Object.assign(own, was);
} catch {}
const keep = () => {
  try {
    localStorage.utrechtBike = JSON.stringify({ at: own.at, a: own.a, state: own.state == 'sunk' ? 'sunk' : 'street' });
  } catch {}
};
export const spot = () => (own.at ? { x: own.at[0] - origin.x, z: origin.y - own.at[1] } : null);
export const away = P => {
  const s = spot();
  return s ? Math.hypot(s.x - P.x, s.z - P.z) : Infinity;
};
export function park(P, sunk = false) {
  // beside you, not under you
  const s = sunk ? 0 : 0.55;
  own.at = toRD(P.x - Math.cos(P.yaw) * s, P.z + Math.sin(P.yaw) * s);
  own.a = P.yaw;
  own.state = sunk ? 'sunk' : 'street';
  own.t = 0;
  keep();
}
/** The speed after dt seconds. go: 1 pedals, -1 pushes back on the pedals, which is how an omafiets brakes. */
export function pace(v, go, hard, dt) {
  const top = hard ? 8.6 : 5.6;
  if (go > 0)
    return v < top ? Math.min(top, v + (1.9 * (1 - v / (top * 1.15)) + 0.25) * dt) : Math.max(top, v - 0.5 * dt);
  if (go < 0) return v > 0.15 ? Math.max(0, v - 3.9 * dt) : Math.max(-0.9, v - 0.8 * dt);
  // it rolls on for a long time
  const r = (0.07 + 0.011 * v * v) * dt;
  return Math.abs(v) < r ? 0 : v - Math.sign(v) * r;
}
let was = -1,
  check = 0,
  turned = 0;
/** Everything but the steering: speed, pedals, leaning and shaking. Returns why one falls, or null. */
export function rideOn(P, f, hard, dt) {
  const v0 = P.v;
  P.v = pace(P.v, f, hard, dt);
  own.brake = f < 0 && v0 > 0.5 ? Math.min(1, own.brake + dt * 5) : Math.max(0, own.brake - dt * 6);
  if (own.brake > 0.9 && v0 > 3.5) squeal(v0);
  own.spin -= (P.v * dt) / 0.345;
  if (f > 0) own.pedal += Math.max(1.5, P.v * 0.45 * (1 / 0.345)) * dt;
  let d = P.yaw - turned;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  turned = P.yaw;
  own.tilt = lerp(own.tilt, clamp(Math.atan((P.v * (d / Math.max(dt, 1e-3))) / 9.8), -0.42, 0.42), Math.min(1, dt * 5));
  // stones, asphalt, kerbs
  const c = cls(P.x, P.z),
    speed = Math.abs(P.v),
    rough = c == 6 ? 0.25 : c == 2 || c == 3 ? 1.6 : c == 8 ? 2 : 1;
  if (was >= 0 && c != was && (c == 4 || was == 4 || c == 2 || was == 2) && speed > 1) {
    own.kick -= Math.min(1, speed * 0.16);
    rattle(0.5 + speed * 0.08);
    P.v *= 0.94;
  }
  was = c;
  if (c == 2 || c == 3) P.v *= Math.exp(-0.45 * dt);
  own.kick += (-own.shake * 420 - own.kick * 17) * dt;
  own.shake = clamp(own.shake + own.kick * dt, -0.08, 0.08);
  own.hum = rough * Math.min(speed, 8) * 0.00105;
  rattle(rough * speed * 0.0011, true);
  if ((check -= dt) > 0) return null;
  check = 0.045;
  if (speed > 1.6 && thingsNear('post', P.x, P.z, 0.42).length)
    return ['Bollard', 'Those red and white posts do not give way.'];
  if (speed > 2.4) {
    const r = railNear(P.x, P.z);
    if (r && Math.abs(Math.abs(r.d) - 0.7525) < 0.055) {
      const along = Math.abs(-Math.sin(P.yaw) * r.ux + Math.cos(P.yaw) * r.uy);
      if (along > 0.955) return ['Wheel in the tram rail', 'Cross them at an angle.'];
    }
  }
  return null;
}
/** The offer to get it out of the water, from the quay or while swimming. */
export function fishing(P) {
  if (own.state != 'sunk' || away(P) > 7.5) return null;
  return {
    text: 'fish up your bike',
    run() {
      own.state = 'rising';
      own.t = 0;
      own.to = P.swim ? null : { x: P.x + Math.cos(P.yaw) * 0.8, z: P.z - Math.sin(P.yaw) * 0.8 };
    },
  };
}
/** Height and place of the bike while nobody rides it. */
export function rest(dt) {
  const s = spot();
  if (!s) return null;
  if (own.state == 'rising') {
    own.t += dt / 1.9;
    const bed = (level ?? 0) - DEPTH;
    if (own.t >= 0.5 && own.t - dt / 1.9 < 0.5) splash(s.x, s.z, 3);
    const to = own.to ?? s,
      y1 = own.to ? floor(to.x, to.z).h : level - 0.4,
      k = clamp(own.t, 0, 1),
      q = clamp((k - 0.55) / 0.45, 0, 1);
    if (k == 1) {
      if (own.to) {
        own.at = toRD(to.x, to.z);
        own.state = 'street';
        toast('Your bike is back', 'With only a little duckweed on it.', 4000);
      } else own.state = 'sunk';
      keep();
    }
    return {
      x: s.x + (to.x - s.x) * q,
      z: s.z + (to.z - s.z) * q,
      y: lerp(bed, y1 + (own.to ? 0.7 * Math.sin(k * Math.PI) : 0), Math.min(1, k * 1.25)),
      tilt: 0.5 * (1 - k),
      a: own.a,
    };
  }
  if (own.state == 'sunk') return { ...s, y: (level ?? 0) - DEPTH + 0.12, tilt: 1.35, a: own.a };
  const g = floor(s.x, s.z);
  return { ...s, y: g.h, tilt: 0.1, a: own.a };
}
let asked = -99;
/** Getting on. Far from your own bike a second press gets you a rented one, that takes its place. */
export function fetchBike(P, now) {
  const d = away(P);
  if (d < 3.2 && own.state == 'street') return true;
  if (!own.at || now - asked < 4) return true;
  asked = now;
  toast(
    own.state == 'sunk'
      ? 'Your bike lies in the canal'
      : `Your bike stands ${d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`} from here`,
    own.state == 'sunk'
      ? 'Go there to fish it up, or press B again for a rented one.'
      : 'It is on the map. Or press B again for a rented one.',
    4200,
  );
  return false;
}
