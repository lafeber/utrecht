// Keeps finished tiles in the browser for two weeks, so a place you have been to is there at once.
// Every build of the game starts with an empty cache, because its tiles may look different.
/* global __BUILD__ */
const MAX_AGE = 14 * 864e5,
  MAX_TILES = 250;
const done = q =>
  new Promise((ok, no) => {
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
let db;
const open = () =>
  (db ??= (async () => {
    if (import.meta.env.DEV) return null;
    const q = indexedDB.open('utrecht-tiles-2', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('tiles');
    const d = await done(q),
      s = d.transaction('tiles', 'readwrite').objectStore('tiles'),
      keys = await done(s.getAllKeys());
    if (keys.length > MAX_TILES || keys.some(k => !k.startsWith(__BUILD__))) await done(s.clear());
    return d;
  })().catch(() => null));
const key = (tx, ty) => `${__BUILD__}:${tx},${ty}`;

export async function recall(tx, ty) {
  try {
    const d = await open(),
      hit = d && (await done(d.transaction('tiles').objectStore('tiles').get(key(tx, ty))));
    return hit && Date.now() - hit.at < MAX_AGE ? hit.tile : null;
  } catch {
    return null;
  }
}
export async function store(tx, ty, tile) {
  try {
    const d = await open();
    if (d)
      await done(d.transaction('tiles', 'readwrite').objectStore('tiles').put({ at: Date.now(), tile }, key(tx, ty)));
  } catch {}
}
