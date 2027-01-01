import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DAYS, darkness, light, skies, sunAt } from '../src/render/solar.js';
import { clock, read } from '../src/render/weather.js';

test('the sun stands where it should over Utrecht', () => {
  const noon = sunAt(13.66, 172); // the longest day: 90 - 52.1 + 23.4 degrees at the highest point
  assert.ok(Math.abs(noon.el - 61.3) < 0.6 && Math.abs(noon.az - 180) < 3, JSON.stringify(noon));
  const winter = sunAt(12.66, 355);
  assert.ok(Math.abs(winter.el - 14.5) < 0.6, JSON.stringify(winter));
  assert.ok(sunAt(8, 172).az < 110 && sunAt(20, 172).az > 250);
});
test('the photos of the sky always add up to one whole sky', () => {
  for (const day of DAYS)
    for (let h = 0; h < 24; h += 0.25)
      for (const [cloud, mist] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0.6, 0.5],
      ]) {
        const { el } = sunAt(h, day),
          w = skies(el, h < 13, cloud, mist);
        assert.ok(Math.abs(w.reduce((a, b) => a + b) - 1) < 1e-6 && w.every(v => v >= -1e-9), `${day} ${h}`);
        assert.ok(darkness(el) >= 0 && darkness(el) <= 1 && light(el).I >= 0);
      }
});
test('measurements become weather', () => {
  const rain = read({
    temperature_2m: 8.4,
    precipitation: 1.4,
    snowfall: 0,
    cloud_cover: 60,
    visibility: 9000,
    wind_speed_10m: 22,
  });
  assert.equal(rain.weather.rain, 1);
  assert.ok(rain.weather.cloud >= 0.85 && rain.text == '8 °C, rain');
  assert.equal(
    read({ temperature_2m: 2, precipitation: 0, snowfall: 0, cloud_cover: 10, visibility: 300, wind_speed_10m: 3 })
      .text,
    '2 °C, mist',
  );
  assert.equal(clock(new Date('2027-01-01T11:30:00Z')), 12.5 * 3600);
});
test('every sentence the game says can be said in Dutch', () => {
  const code = readFileSync(new URL('../src/ui/lang.js', import.meta.url), 'utf8'),
    html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    known = t => code.includes(JSON.stringify(t).slice(1, -1).replace(/'/g, "\\'")) || code.includes(t);
  for (const [, t] of html.matchAll(/data-t\s*>([^<]+)</g)) {
    const s = t.trim().replace(/\s+/g, ' ');
    if (s != 'Menu') assert.ok(known(s), s);
  }
});
test('the finds lie apart from each other', () => {
  const f = JSON.parse(readFileSync(new URL('../src/finds.json', import.meta.url)));
  assert.equal(f.cat.length + f.canal.length, 60);
  for (const l of Object.values(f))
    l.forEach((a, i) => l.slice(i + 1).forEach(b => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 60)));
  assert.ok(existsSync(new URL('../src/assets/map.webp', import.meta.url)));
});
