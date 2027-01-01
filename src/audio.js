// All sound is made here, by the browser; there are no recordings. Everything goes through one of four faders, and sounds
// with a place of their own come from that direction. Under water it gets dull, under a bridge and in an alley it echoes.
import { happened } from './state.js';
import { U } from './render/uniforms.js';

let ac = null,
  bus = null;
/** How loud each kind is, 0 to 1; the settings change them. */
export const volume = { all: 0.8, steps: 1, city: 1, water: 1, bells: 1, mute: false };
export function audio() {
  try {
    ac ??= new AudioContext();
    ac.resume();
    bus ??= build();
  } catch {}
}
export const levels = () => {
  if (!bus) return;
  const set = (g, v) => g.gain.setTargetAtTime(v, ac.currentTime, 0.05);
  set(bus.master, volume.mute ? 0 : volume.all);
  for (const k of ['steps', 'city', 'water', 'bells']) set(bus[k], volume[k]);
};
const noise = len => {
  const b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};
function build() {
  const gain = (v, to) => {
      const g = ac.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    },
    master = gain(volume.all, ac.destination),
    deaf = ac.createBiquadFilter(), // shuts under water
    echo = ac.createConvolver(),
    room = gain(0);
  deaf.type = 'lowpass';
  deaf.frequency.value = 20000;
  deaf.connect(master);
  // an echo between walls of stone: noise that dies away in 1.3 s
  const n = ac.createBuffer(2, ac.sampleRate * 1.3, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = n.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / d.length) * 6);
  }
  echo.buffer = n;
  room.connect(echo).connect(deaf);
  const out = {};
  for (const k of ['steps', 'city', 'water', 'bells']) {
    out[k] = gain(volume[k], deaf);
    if (k != 'bells') out[k].connect(room);
  }
  const loops = {},
    hum = noise(3);
  /** Noise that goes on: through a filter, at a level that follows the game. */
  const loop = (name, to, type, f, q) => {
    const s = ac.createBufferSource(),
      b = ac.createBiquadFilter(),
      g = gain(0, out[to]);
    s.buffer = hum;
    s.loop = true;
    s.playbackRate.value = 0.85 + Math.random() * 0.3;
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    s.connect(b).connect(g);
    s.start(0, Math.random() * 3);
    loops[name] = { g, b };
  };
  loop('tyres', 'steps', 'bandpass', 210, 0.7);
  loop('wind', 'city', 'bandpass', 380, 0.5);
  loop('leaves', 'city', 'highpass', 3200, 0.3);
  loop('city', 'city', 'lowpass', 190, 0.4);
  loop('rain', 'city', 'highpass', 1700, 0.3);
  loop('lap', 'water', 'bandpass', 520, 1.1);
  loop('murk', 'water', 'lowpass', 170, 0.8);
  loop('wake', 'water', 'bandpass', 900, 0.6);
  loop('engine', 'city', 'lowpass', 95, 2);
  const voices = gain(0, out.city);
  return { master, deaf, room, loops, voices, ...out };
}
const now = () => ac.currentTime;
/** A spot in the world for a sound: pan and loudness by where it is. Returns a node to play into, or null out of earshot. */
export const ear = { x: 0, y: 0, z: 0, yaw: 0 };
function place(at, to, reach) {
  if (!at) return bus[to];
  const dx = at.x - ear.x,
    dz = at.z - ear.z,
    d = Math.hypot(dx, dz);
  if (d > reach) return null;
  const g = ac.createGain(),
    p = ac.createStereoPanner(),
    side = (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / Math.max(d, 1);
  g.gain.value = (1 - d / reach) ** 1.6 / (1 + d * 0.05);
  p.pan.value = side * Math.min(1, d / 3) * 0.85;
  g.connect(p).connect(bus[to]);
  return g;
}
/** A struck thing: [ratio, loudness] of its partials around f. */
function strike(f, t, vol, len, to, partials) {
  for (const [m, a, l = 1] of partials) {
    const o = ac.createOscillator(),
      g = ac.createGain(),
      b = now() + t;
    o.frequency.value = f * m;
    g.gain.setValueAtTime(0, b);
    g.gain.linearRampToValueAtTime(vol * a, b + 0.004);
    g.gain.exponentialRampToValueAtTime(1e-4, b + len * l);
    o.connect(g).connect(to);
    o.start(b);
    o.stop(b + len * l);
  }
}
const METAL = [
    [1, 1],
    [2.01, 0.5, 0.5],
    [2.99, 0.3, 0.35],
    [4.2, 0.15, 0.25],
  ],
  // the partials of a swinging church bell, with the minor third that makes it sad
  CHURCH = [
    [0.5, 0.8, 1],
    [1, 0.6, 0.6],
    [1.2, 0.55, 0.5],
    [1.5, 0.25, 0.35],
    [2, 0.9, 0.45],
    [2.52, 0.2, 0.2],
    [3, 0.3, 0.2],
    [4.1, 0.2, 0.12],
  ];
export function ding(f, t = 0, vol = 0.2, len = 1.2, at = null, to = 'steps') {
  const n = bus && place(at, to, 45);
  if (n) strike(f, t, vol, len, n, METAL);
}
/** A short burst of noise around a pitch. */
function hiss(f, q, vol, len, { to = 'steps', at = null, type = 'bandpass', fall = null, t = 0, reach = 40 } = {}) {
  const n = bus && place(at, to, reach);
  if (!n) return;
  const s = ac.createBufferSource(),
    b = ac.createBiquadFilter(),
    g = ac.createGain(),
    a = now() + t;
  s.buffer = noise(len);
  b.type = type;
  b.frequency.setValueAtTime(f, a);
  if (fall) b.frequency.exponentialRampToValueAtTime(fall, a + len);
  b.Q.value = q;
  g.gain.setValueAtTime(vol, a);
  g.gain.exponentialRampToValueAtTime(1e-4, a + len);
  s.connect(b).connect(g).connect(n);
  s.start(a);
}
/** A voice of an animal: a tone that glides, with a tremble. */
function call(at, reach, vol, notes, type = 'sine', form = null) {
  const n = bus && place(at, 'city', reach);
  if (!n) return;
  for (const [t, len, f0, f1, shake = 0] of notes) {
    const o = ac.createOscillator(),
      g = ac.createGain(),
      a = now() + t;
    o.type = type;
    o.frequency.setValueAtTime(f0, a);
    o.frequency.exponentialRampToValueAtTime(f1, a + len);
    g.gain.setValueAtTime(0, a);
    g.gain.linearRampToValueAtTime(vol, a + len * 0.2);
    g.gain.linearRampToValueAtTime(0, a + len);
    if (shake) {
      const l = ac.createOscillator(),
        k = ac.createGain();
      l.frequency.value = shake;
      k.gain.value = vol * 0.5;
      l.connect(k).connect(g.gain);
      l.start(a);
      l.stop(a + len);
    }
    if (form) {
      const b = ac.createBiquadFilter();
      b.type = 'bandpass';
      b.frequency.value = form;
      b.Q.value = 2.5;
      o.connect(b).connect(g);
    } else o.connect(g);
    g.connect(n);
    o.start(a);
    o.stop(a + len);
  }
}
export const quack = at =>
  call(
    at,
    32,
    0.16,
    Array.from({ length: 1 + Math.floor(Math.random() * 4) }, (_, i) => [i * 0.19, 0.14, 250, 190]),
    'sawtooth',
    1150,
  );
export const coo = at =>
  call(at, 22, 0.07, [
    [0, 0.3, 330, 410, 22],
    [0.38, 0.65, 430, 350, 22],
    [1.15, 0.3, 340, 320, 22],
  ]);
export const meow = at =>
  call(
    at,
    26,
    0.09,
    [
      [0, 0.55, 520, 760],
      [0.5, 0.4, 740, 430],
    ],
    'sawtooth',
    1300,
  );
export const bark = at =>
  call(
    at,
    50,
    0.2,
    [
      [0, 0.1, 420, 260],
      [0.24, 0.12, 440, 240],
    ],
    'sawtooth',
    800,
  );
const chirp = () => {
  const f = 2600 + Math.random() * 2200,
    at = { x: ear.x + (Math.random() - 0.5) * 50, z: ear.z + (Math.random() - 0.5) * 50 };
  call(
    at,
    60,
    0.035,
    Array.from({ length: 2 + Math.floor(Math.random() * 6) }, (_, i) => [
      i * 0.11,
      0.08,
      f * (1 + 0.15 * Math.sin(i * 2)),
      f * (0.85 + 0.3 * Math.random()),
    ]),
  );
};
export const flutter = at => {
  for (let i = 0; i < 7; i++)
    hiss(900 + Math.random() * 500, 0.8, 0.13, 0.07, {
      t: i * 0.075 + Math.random() * 0.02,
      at,
      to: 'city',
      reach: 30,
    });
};
export function bell() {
  audio();
  happened.bell = U.time.value;
  for (const t of [0, 0.14]) ding(2100, t, 0.1, 0.8);
}
/** The bell of somebody else. */
export const ring = at => [0, 0.13].forEach(t => ding(1850 + ((at.x * 37) % 500), t, 0.07, 0.6, at, 'city'));
export const tramBell = at => [0, 0.22, 0.44].forEach(t => ding(880, t, 0.2, 0.7, at, 'city'));
/** A foot on the ground; c: what lies there. */
export function step(c, fast, damp, snow) {
  if (!bus) return;
  const v = 0.05 + fast * 0.012;
  if (snow > 0.5) return hiss(1500, 0.7, v * 1.6, 0.16, { fall: 500 });
  if (c == 2 || c == 3) hiss(700, 0.5, v * 0.9, 0.14, { fall: 300 });
  else {
    hiss(260, 1.2, v * 1.9, 0.07);
    hiss(2300, 0.8, v * 0.45, 0.05);
  }
  if (damp > 0.35) hiss(2600, 0.7, v * damp * 0.9, 0.13, { fall: 900, t: 0.01 });
}
/** A skate on the ice. */
export const skate = v => hiss(2900, 1.6, 0.03 + v * 0.006, 0.34, { fall: 1700 });
/** A body hits the water: noise that sinks in pitch, with a low thud under it. */
export function plunge(speed, at = null) {
  if (!bus) return;
  hiss(900 + speed * 500, 0.5, Math.min(0.5, 0.06 + speed * 0.05), 0.5 + speed * 0.09, {
    type: 'lowpass',
    fall: 260,
    to: 'water',
    at,
  });
  if (speed > 1) ding(62, 0, Math.min(0.3, speed * 0.03), 0.5, at, 'water');
}
export const strokeSound = () => hiss(800, 0.6, 0.09, 0.45, { fall: 350, to: 'water' });
/** Wood against stone. */
export function knock(speed, pitch = 1) {
  const v = Math.min(0.35, 0.06 + speed * 0.16);
  ding(92 * pitch, 0, v, 0.28);
  ding(171 * pitch, 0.01, v * 0.5, 0.16);
}
/** Mudguards, chain case and crate on the stones. A knock, or (`on`) the rumble that goes on while riding. */
let tyres = 0;
export function rattle(k, on = false) {
  if (!bus) return;
  if (on) return (tyres = Math.min(0.13, k * 7));
  hiss(420, 1.2, Math.min(0.3, 0.1 + k * 0.12), 0.14);
  ding(1250, 0.01, 0.025 * k, 0.12);
}
let tSqueal = 0;
export function squeal(v) {
  if (!bus || now() < tSqueal) return;
  tSqueal = now() + 0.5;
  hiss(1900 + v * 60, 14, 0.07, 0.45);
}
/** The chain that touches its case, once per turn of the pedals. */
export const chain = () => hiss(1400, 5, 0.025, 0.05);
export function crash(v) {
  for (let i = 0; i < 5; i++) ding(300 + Math.random() * 900, i * 0.07, 0.05 + v * 0.008, 0.5);
  hiss(240, 0.6, 0.3, 0.35);
}
/** The Dom strikes: n times on the hour, and at the half hour once on a lighter bell, as far as the edge of the old city. */
export function strikeHour(at, n, half) {
  if (!bus) return;
  const d = Math.hypot(at.x - ear.x, at.z - ear.z),
    v = 0.3 / (1 + (d / 260) ** 1.5);
  if (d > 3200) return;
  const p = ac.createStereoPanner(),
    far = ac.createBiquadFilter();
  p.pan.value = (((at.x - ear.x) * Math.cos(ear.yaw) - (at.z - ear.z) * Math.sin(ear.yaw)) / Math.max(d, 30)) * 0.7;
  far.type = 'lowpass';
  far.frequency.value = Math.max(700, 7000 - d * 4);
  far.connect(p).connect(bus.bells);
  const late = Math.min(3, d / 340); // sound needs its time
  // a little tune before the hour
  if (!half)
    [7, 4, 5, 0, 0, 5, 7, 4].forEach((s, i) => strike(392 * 2 ** (s / 12), late + i * 0.4, v * 0.28, 2.6, far, CHURCH));
  for (let i = 0; i < n; i++) strike(half ? 247 : 165, late + (half ? 0 : 4.2) + i * 2.1, v, half ? 5 : 8, far, CHURCH);
}
let tChirp = 2,
  tVoice = 0;
/** What one hears all the time. s: { under, wind, rain, shore, trees, crowd, walls, wake, engine, night, riding, boat }. */
export function surround(dt, s) {
  if (!bus) return;
  const L = bus.loops,
    to = (n, v, k = 0.25) => L[n].g.gain.setTargetAtTime(v, now(), k),
    up = s.under ? 0 : 1,
    t = now();
  bus.deaf.frequency.setTargetAtTime(s.under ? 420 : 20000, t, 0.06);
  bus.room.gain.setTargetAtTime(s.under ? 0.5 : s.walls * 0.55, t, 0.3);
  to('tyres', s.riding ? tyres : 0, 0.08);
  to(
    'wind',
    up * (0.012 + s.wind * 0.03 + (s.speed ?? 0) * 0.004) * (0.7 + 0.3 * Math.sin(t * 0.37) * Math.sin(t * 0.23)),
  );
  to('leaves', up * s.trees * s.wind * 0.016 * (0.6 + 0.4 * Math.sin(t * 0.37)));
  to('city', up * 0.05 * (1 - s.night * 0.6));
  to('rain', up * s.rain * (s.roof ? 0.035 : 0.075));
  to('lap', up * s.shore * (0.02 + 0.03 * Math.max(0, Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1))), 0.12);
  to('murk', s.under ? 0.32 : 0, 0.1);
  to('wake', up * Math.min(0.09, s.wake * 0.035));
  to('engine', up * s.engine);
  L.engine.b.frequency.setTargetAtTime(85 + s.engine * 260, t, 0.2);
  if (s.under) return;
  if ((tChirp -= dt) < 0) {
    tChirp = 1 + Math.random() * (s.trees > 0.3 ? 4 : 14);
    if (s.night < 0.5 && s.rain < 0.3 && !s.winter) chirp();
  }
  // people who talk: a few vowels, from where somebody sits or stands
  if (s.talk?.length && (tVoice -= dt) < 0) {
    tVoice = 0.14 + Math.random() * 0.5;
    const q = s.talk[Math.floor(Math.random() * s.talk.length)],
      f = q.fem ? 185 + Math.random() * 60 : 100 + Math.random() * 40;
    call(
      q,
      20,
      0.07,
      Array.from({ length: 1 + Math.floor(Math.random() * 4) }, (_, i) => [
        i * 0.17,
        0.15,
        f * (1 + 0.2 * Math.random()),
        f * (0.85 + 0.2 * Math.random()),
      ]),
      'sawtooth',
      450 + Math.random() * 900,
    );
  }
}
