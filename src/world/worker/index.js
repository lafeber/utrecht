import { setBagBases } from './api.js';
import { build } from './build.js';

onmessage = async e => {
  setBagBases(e.data.bases);
  try {
    const r = await build(e.data);
    postMessage(
      r,
      Object.values(r)
        .filter(v => v?.buffer)
        .map(v => v.buffer),
    );
  } catch (err) {
    postMessage({ tx: e.data.tx, ty: e.data.ty, error: String(err.message || err) });
  }
};
