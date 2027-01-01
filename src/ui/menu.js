// The menu behind Esc: everything that does not belong in the picture itself.
import { $ } from '../dom.js';
import { game } from '../state.js';
import { keep, settings } from '../settings.js';
import { audio, levels, volume } from '../audio.js';
import { flow, runTo, setClock } from '../render/sky.js';
import { live, setWeather } from '../render/weather.js';
import { U } from '../render/uniforms.js';
import { choose, level } from '../render/quality.js';
import { restale } from '../props/trees.js';
import { all, score } from '../props/finds.js';
import { clockText } from './clock.js';
import { KEYS, lang, speak, tr } from './lang.js';
import { toast } from './toast.js';

const form = $('settings'),
  el = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text ?? '' }, more);
/** Whether something lies over the street, so that the player stands still. */
export const open = () => ['pause', 'panel', 'bigmap', 'photo'].some(i => !$(i).hidden) || $('credits').open;
function row(text, input) {
  const l = el('label');
  l.append(el('span', tr(text)), input);
  return l;
}
function select(text, value, options, change) {
  const s = el('select');
  for (const [v, name] of options) s.append(el('option', tr(name), { value: v, selected: String(v) == String(value) }));
  s.onchange = () => change(s.value);
  return row(text, s);
}
const range = (text, value, min, max, step, change) =>
  row(text, el('input', null, { type: 'range', min, max, step, value, oninput: e => change(+e.target.value) }));
const check = (text, on, change) =>
  row(text, el('input', null, { type: 'checkbox', checked: on, onchange: e => change(e.target.checked) }));
const save = (k, v) => {
  settings[k] = v;
  keep();
};
/** The weather of now, and the hour with it. */
async function liveWeather() {
  try {
    const q = await live();
    setWeather(q.weather);
    runTo(q.seconds);
    flow.rate = 1 / 60;
    toast('Now in Utrecht', q.text, 5000);
  } catch {
    toast('The weather service is not answering right now.', '', 4000);
  }
}
export function weatherTo(kind) {
  save('weather', kind);
  if (kind == 'live') return liveWeather();
  flow.rate = settings.flow;
  setWeather(kind);
  if (kind == 'snow') {
    seasonTo(2);
    toast('The canal is frozen', 'Jump down and skate. F gets you back onto the quay.', 7000);
  }
}
function seasonTo(n) {
  save('season', +n);
  U.season.value = +n;
  restale();
}
function fill() {
  const head = t => el('h3', tr(t)),
    v = settings.volume,
    vol = (k, t) =>
      range(t, v[k], 0, 1, 0.05, x => {
        v[k] = volume[k] = x;
        levels();
        keep();
      });
  form.replaceChildren(
    head('Time and weather'),
    range('Time of day', game.seconds / 3600, 0, 23.99, 0.05, h => setClock(h * 3600)),
    select(
      'How fast time goes',
      settings.flow,
      [
        [0, 'stands still'],
        [1 / 60, 'as in the real world'],
        [0.5, 'a day in 48 minutes'],
        [2, 'a day in 12 minutes'],
      ],
      x => {
        save('flow', +x);
        flow.rate = +x;
      },
    ),
    select(
      'Weather',
      settings.weather,
      [
        ['sunny', 'sunny'],
        ['cloudy', 'cloudy'],
        ['rain', 'rain'],
        ['mist', 'mist'],
        ['snow', 'snow and ice'],
        ['live', 'as it is now in Utrecht'],
      ],
      weatherTo,
    ),
    select(
      'Season',
      settings.season,
      [
        [0, 'summer'],
        [1, 'autumn'],
        [2, 'winter'],
        [3, 'spring'],
      ],
      seasonTo,
    ),
    head('Picture'),
    select(
      'Quality',
      level.chosen,
      [
        ['auto', 'automatic'],
        ['low', 'low'],
        ['medium', 'medium'],
        ['high', 'high'],
      ],
      x => {
        save('quality', x);
        choose(x);
      },
    ),
    check('Less camera movement', settings.calm, x => save('calm', x)),
    head('Mouse'),
    range('Mouse speed', settings.mouse, 0.3, 2.5, 0.05, x => save('mouse', x)),
    check('Turn up and down around', settings.flip, x => save('flip', x)),
    head('Sound'),
    vol('all', 'Everything together'),
    vol('steps', 'Steps, bike, boat'),
    vol('city', 'City and weather'),
    vol('water', 'Water'),
    vol('bells', 'Bells'),
    check('No sound', v.mute, x => mute(x)),
    head('Language'),
    select(
      'Language',
      lang.now,
      [
        ['en', 'English'],
        ['nl', 'Nederlands'],
      ],
      x => {
        save('language', x);
        speak(x);
      },
    ),
  );
  $('keys').replaceChildren(...KEYS[lang.now].flatMap(([k, t]) => [el('dt', k), el('dd', t)]));
  $('finds').textContent =
    `${clockText()} · ${['cat', 'canal'].map(k => `${score(k)}/${all.filter(f => f.kind == k).length} ${tr(k == 'cat' ? 'cats' : 'from the canal')}`).join(' · ')}`;
}
export function mute(on = !settings.volume.mute) {
  settings.volume.mute = volume.mute = on;
  levels();
  keep();
  if (game.mode == 'play' && $('pause').hidden) toast(tr('Sound'), tr(on ? 'No sound' : 'Everything together'), 1500);
}
form.onsubmit = e => e.preventDefault();
export function menu(on) {
  if (on) {
    document.exitPointerLock?.();
    fill();
  }
  $('pause').hidden = !on;
  if (!on) $('c').focus();
}
addEventListener('language', () => {
  fill();
  $('bLang').textContent = lang.now == 'nl' ? 'English' : 'Nederlands';
});
$('bLang').onclick = () => {
  save('language', lang.now == 'nl' ? 'en' : 'nl');
  speak(settings.language);
};
$('bMenu').onclick = () => menu(true);
$('bGo').onclick = () => {
  menu(false);
  audio();
  $('c')
    .requestPointerLock?.()
    ?.catch?.(() => {});
};
/** Puts everything back to what was chosen last time. */
export function recall() {
  Object.assign(volume, settings.volume);
  flow.rate = settings.flow;
  U.season.value = settings.season;
  choose(settings.quality);
  if (settings.weather == 'live') liveWeather();
  else setWeather(settings.weather, true);
  speak(settings.language);
}
