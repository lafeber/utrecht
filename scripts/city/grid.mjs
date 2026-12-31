// Fields on a half-metre grid around one tile: 200 m plus a margin on every side, so neighbouring tiles agree.
import { T } from '../../src/config.js';

export const M = 40, // margin in metres
  N = (T + 2 * M) * 2, // cells per side
  EDGE = T / 2 + M;
export const HOLE = -9999;
/** Cell of a point; x runs east and n north from the middle of the tile. */
export const cell = (x, n) => {
  const c = Math.floor((x + EDGE) * 2),
    r = Math.floor((EDGE - n) * 2);
  return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c;
};
export const field = (v = HOLE) => new Float32Array(N * N).fill(v);

/** Calls fn for every cell whose middle lies in the polygon. */
export function scan(rings, fn) {
  let lo = 1e9,
    hi = -1e9;
  for (const p of rings[0]) {
    lo = Math.min(lo, p[1]);
    hi = Math.max(hi, p[1]);
  }
  const r0 = Math.max(0, Math.floor((EDGE - hi) * 2)),
    r1 = Math.min(N - 1, Math.floor((EDGE - lo) * 2));
  for (let r = r0; r <= r1; r++) {
    const y = EDGE - (r + 0.5) / 2,
      xs = [];
    for (const g of rings)
      for (let i = 0, j = g.length - 1; i < g.length; j = i++)
        if (g[j][1] > y != g[i][1] > y) xs.push(g[j][0] + ((y - g[j][1]) / (g[i][1] - g[j][1])) * (g[i][0] - g[j][0]));
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = Math.max(0, Math.ceil((xs[i] + EDGE) * 2 - 0.5)),
        b = Math.min(N - 1, Math.floor((xs[i + 1] + EDGE) * 2 - 0.5));
      for (let c = a; c <= b; c++) fn(r * N + c);
    }
  }
}

/** Fills the holes of a field smoothly: averages at coarser and coarser scale, then back down. */
export function fillHoles(f) {
  const down = (src, n) => {
    const m = Math.ceil(n / 2),
      out = new Float32Array(m * m).fill(HOLE);
    for (let r = 0; r < m; r++)
      for (let c = 0; c < m; c++) {
        let s = 0,
          k = 0;
        for (const [a, b] of [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ]) {
          const y = r * 2 + a,
            x = c * 2 + b;
          if (y < n && x < n && src[y * n + x] != HOLE) {
            s += src[y * n + x];
            k++;
          }
        }
        if (k) out[r * m + c] = s / k;
      }
    return [out, m];
  };
  const levels = [[f, N]];
  while (levels.at(-1)[1] > 1) levels.push(down(...levels.at(-1)));
  if (levels.at(-1)[0][0] == HOLE) return f.fill(0);
  for (let l = levels.length - 2; l >= 0; l--) {
    const [a, n] = levels[l],
      [b, m] = levels[l + 1];
    const holes = [];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (a[r * n + c] == HOLE) {
          const y = Math.max(0, Math.min(m - 1.001, r / 2 - 0.25)),
            x = Math.max(0, Math.min(m - 1.001, c / 2 - 0.25)),
            y0 = y | 0,
            x0 = x | 0,
            y1 = Math.min(m - 1, y0 + 1),
            x1 = Math.min(m - 1, x0 + 1),
            u = x - x0,
            v = y - y0;
          a[r * n + c] =
            (b[y0 * m + x0] * (1 - u) + b[y0 * m + x1] * u) * (1 - v) +
            (b[y1 * m + x0] * (1 - u) + b[y1 * m + x1] * u) * v;
          holes.push(r * n + c);
        }
    // take the blocks out of the filled part
    for (let k = 0; k < 6; k++)
      for (const i of holes) {
        const c = i % n,
          r = (i / n) | 0;
        a[i] =
          (a[r * n + Math.max(0, c - 1)] +
            a[r * n + Math.min(n - 1, c + 1)] +
            a[Math.max(0, r - 1) * n + c] +
            a[Math.min(n - 1, r + 1) * n + c]) /
          4;
      }
  }
  return f;
}

/** Height of a field at a point, between the four nearest cells. */
export function sample(f, x, n) {
  const c = Math.max(0, Math.min(N - 1.001, (x + EDGE) * 2 - 0.5)),
    r = Math.max(0, Math.min(N - 1.001, (EDGE - n) * 2 - 0.5)),
    c0 = c | 0,
    r0 = r | 0,
    u = c - c0,
    v = r - r0,
    i = r0 * N + c0;
  return (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + N] * (1 - u) + f[i + N + 1] * u) * v;
}

/** Distance in metres from every cell to the nearest cell where `is` is true. */
export function distance(is) {
  const d = new Float32Array(N * N).fill(1e6);
  for (let i = 0; i < d.length; i++) if (is(i)) d[i] = 0;
  const at = (i, j, w) => {
    if (d[j] + w < d[i]) d[i] = d[j] + w;
  };
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const i = r * N + c;
      if (c) at(i, i - 1, 0.5);
      if (r) at(i, i - N, 0.5);
      if (r && c) at(i, i - N - 1, 0.7071);
      if (r && c < N - 1) at(i, i - N + 1, 0.7071);
    }
  for (let r = N - 1; r >= 0; r--)
    for (let c = N - 1; c >= 0; c--) {
      const i = r * N + c;
      if (c < N - 1) at(i, i + 1, 0.5);
      if (r < N - 1) at(i, i + N, 0.5);
      if (r < N - 1 && c < N - 1) at(i, i + N + 1, 0.7071);
      if (r < N - 1 && c) at(i, i + N - 1, 0.7071);
    }
  return d;
}
