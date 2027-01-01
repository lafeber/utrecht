// What the player has chosen, kept in the browser.
export const DEFAULTS = {
  language: (navigator.language ?? 'en').startsWith('nl') ? 'nl' : 'en',
  quality: 'auto',
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  mouse: 1,
  flip: false,
  flow: 0.5,
  weather: 'sunny',
  season: 0,
  volume: { all: 0.8, steps: 1, city: 1, water: 1, bells: 1, mute: false },
};
export const settings = structuredClone(DEFAULTS);
try {
  const was = JSON.parse(localStorage.utrechtSettings ?? '{}');
  for (const k of Object.keys(DEFAULTS))
    if (typeof was[k] == typeof DEFAULTS[k])
      settings[k] = k == 'volume' ? { ...settings.volume, ...was.volume } : was[k];
} catch {}
export const keep = () => {
  try {
    localStorage.utrechtSettings = JSON.stringify(settings);
  } catch {}
};
