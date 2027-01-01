// Where the sun stands over Utrecht. Without the scene, so it can be tested.
const LAT = 52.09,
  LON = 5.12,
  R = Math.PI / 180;
/** Day of the year on which each season is shown: 0 summer, 1 autumn, 2 winter, 3 spring. */
export const DAYS = [225, 291, 10, 112];
/** Clock time in hours, with summer time where that holds. Returns degrees: height, and direction clockwise from north. */
export function sunAt(hours, day) {
  const B = (360 / 365) * (day - 81) * R,
    off = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), // minutes the sun is early or late
    zone = day > 86 && day < 300 ? 2 : 1,
    solar = hours - zone + LON / 15 + off / 60,
    d = 23.45 * Math.sin(B) * R,
    h = 15 * (solar - 12) * R,
    lat = LAT * R,
    el = Math.asin(Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * Math.cos(h)),
    az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(lat) - Math.tan(d) * Math.cos(lat));
  return { el: el / R, az: (az / R + 540) % 360 };
}
const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/**
 * How much of each photo of the sky to show, in the order of materials.json: day, evening, night, sunrise, dusk, overcast,
 * mist. Adds up to 1.
 */
export function skies(el, morning, cloud = 0, mist = 0) {
  const night = 1 - ease(-9, -5.5, el),
    day = ease(13, 24, el),
    low = (1 - night) * (1 - day),
    dusk = morning ? 0 : low * (1 - ease(-2.5, 2.5, el)),
    w = [day, morning ? 0 : low - dusk, night, morning ? low : 0, dusk, 0, 0],
    grey = cloud * (1 - night * 0.75),
    fog = mist * (1 - grey) * (1 - night) * 0.85;
  return w.map((v, i) => (i == 5 ? grey : i == 6 ? fog : v * (1 - grey - fog)));
}
/** How dark it is: 0 by day, 1 at night. */
export const darkness = el => Math.max(0, Math.min(1, (14 - el) / 20)) ** 1.15;
/** Strength and colour of the light: the sun, and after dark the moon. */
export function light(el) {
  const k = ease(-3, 9, el),
    warm = 1 - ease(4, 34, el),
    mix = (a, b) => a + (b - a) * warm;
  if (el > -4.5) return { moon: false, I: 3.6 * k, c: [1, mix(0.89, 0.38), mix(0.72, 0.1)] };
  return { moon: true, I: 0.7 * ease(4.5, 9, -el), c: [0.35, 0.48, 1] };
}
