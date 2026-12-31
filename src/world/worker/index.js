import { setBagBases } from './api.js';
import { build } from './build.js';
import { recall, store } from './cache.js';
import { adapt, finished } from './finished.js';

onmessage = async e => {
  const { tx, ty, bases, city } = e.data;
  setBagBases(bases);
  try {
    // a finished tile, else one built here before, else a new one
    let r = (await finished(city, tx, ty)) ?? (await recall(tx, ty));
    if (!r) {
      r = adapt(await build({ tx, ty }));
      if (!r.missing && !r.estimated) await store(tx, ty, r);
    }
    const buffers = new Set();
    for (const v of Object.values(r))
      for (const a of v?.buffer ? [v] : v && typeof v == 'object' ? Object.values(v) : [])
        if (a?.buffer) buffers.add(a.buffer);
    postMessage(r, [...buffers]);
  } catch (err) {
    postMessage({ tx, ty, error: String(err.message || err) });
  }
};
