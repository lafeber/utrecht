// Imported before anything else. In a test view chance is replaced by a fixed series, so people always stand in the same place.
export const shotName = new URLSearchParams(location.search).get('shot');
let s = 1;
export const random = { reset: () => (s = 1) };
if (shotName)
  Math.random = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
