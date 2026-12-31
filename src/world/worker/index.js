import { setBagBases } from './api.js';
import { build } from './build.js';
import { recall, store } from './cache.js';

onmessage = async e => {
  const { tx, ty, bases } = e.data;
  setBagBases(bases);
  try {
    let r = await recall(tx, ty);
    if (!r) {
      r = await build({ tx, ty });
      if (!r.missing && !r.estimated) await store(tx, ty, r);
    }
    const buffers = Object.values(r).filter(v => v?.buffer);
    postMessage(
      r,
      buffers.map(v => v.buffer),
    );
  } catch (err) {
    postMessage({ tx, ty, error: String(err.message || err) });
  }
};
