// The weather: what it is, and how it changes into something else. And the weather of this moment in Utrecht.
import { U } from './uniforms.js';

/** cloud, rain, mist, snow (on the ground and in the air), ice on the canals: 0 to 1. */
export const KINDS = {
  sunny: { cloud: 0, rain: 0, mist: 0, wind: 0.5, snow: 0, ice: 0 },
  cloudy: { cloud: 0.92, rain: 0, mist: 0.05, wind: 0.8, snow: 0, ice: 0 },
  rain: { cloud: 1, rain: 1, mist: 0.16, wind: 1.1, snow: 0, ice: 0 },
  mist: { cloud: 0.1, rain: 0, mist: 1, wind: 0.12, snow: 0, ice: 0 },
  snow: { cloud: 0.55, rain: 0, mist: 0.18, wind: 0.35, snow: 1, ice: 1 },
};
/** The weather as it is now; `damp` is how wet the streets still are. */
export const now = { ...KINDS.sunny, damp: 0, kind: 'sunny' };
let goal = KINDS.sunny;
export function setWeather(kind, at_once = false) {
  goal = typeof kind == 'string' ? KINDS[kind] : kind;
  now.kind = typeof kind == 'string' ? kind : 'live';
  if (at_once) {
    Object.assign(now, goal, { damp: goal.rain });
    apply();
  }
}
function apply() {
  U.rain.value = now.rain;
  U.damp.value = now.damp;
  U.mist.value = now.mist;
  U.wind.value = now.wind;
  U.snow.value = now.snow;
  U.ice.value = now.ice > 0.5 ? 1 : 0;
}
/** Returns whether the sky has changed enough to draw it again. */
let drawn = [-1, -1];
export function updateWeather(dt) {
  const k = Math.min(1, dt / 4);
  for (const q of ['cloud', 'rain', 'mist', 'wind', 'snow', 'ice']) {
    now[q] += (goal[q] - now[q]) * k;
    if (Math.abs(goal[q] - now[q]) < 0.004) now[q] = goal[q];
  }
  // streets get wet fast and dry slowly
  now.damp +=
    now.rain > now.damp ? (now.rain - now.damp) * Math.min(1, dt / 6) : (now.rain - now.damp) * Math.min(1, dt / 70);
  apply();
  if (Math.abs(drawn[0] - now.cloud) + Math.abs(drawn[1] - now.mist) < 0.03) return false;
  drawn = [now.cloud, now.mist];
  return true;
}
/** What it is like in Utrecht right now, from open-meteo.com. Returns { weather, seconds, text }. */
export async function live() {
  const r = await fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=52.0907&longitude=5.1214&current=temperature_2m,precipitation,snowfall,cloud_cover,visibility,wind_speed_10m&timezone=Europe%2FAmsterdam',
  );
  if (!r.ok) throw new Error(`open-meteo: ${r.status}`);
  const c = (await r.json()).current;
  return { ...read(c), seconds: clock() };
}
/** Seconds since midnight in Utrecht. */
export function clock(date = new Date()) {
  const [h, m, s] = new Intl.DateTimeFormat('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(date)
    .split(':')
    .map(Number);
  return (h % 24) * 3600 + m * 60 + s;
}
/** From measurements to what the game can show. */
export function read(c) {
  const snow = c.snowfall > 0 ? 1 : 0,
    rain = snow ? 0 : Math.min(1, c.precipitation / 1.2),
    mist = c.visibility == null ? 0 : Math.max(0, Math.min(1, 1 - (c.visibility - 300) / 4000)),
    cloud = Math.max(rain > 0.05 ? 0.85 : 0, c.cloud_cover / 100);
  return {
    weather: { cloud, rain, mist, wind: Math.min(1.4, 0.1 + c.wind_speed_10m / 28), snow, ice: 0 },
    text: `${Math.round(c.temperature_2m)} °C, ${snow ? 'snow' : rain > 0.05 ? 'rain' : mist > 0.5 ? 'mist' : cloud > 0.75 ? 'overcast' : cloud > 0.3 ? 'some clouds' : 'clear'}`,
  };
}
