/** A square of water in cells, with waves that run, bounce off the quays and die out. Knows nothing of the scene. */
export const DT = 1 / 60;
export class Field {
  constructor(n = 256, cell = 0.125, speed = 2.6) {
    Object.assign(this, { n, cell });
    this.h = new Float32Array(n * n); // height above the level, metres
    this.v = new Float32Array(n * n); // its change per step
    this.foam = new Float32Array(n * n);
    this.wet = new Uint8Array(n * n);
    this.k = ((speed * DT) / cell) ** 2; // stable below 0.5
    this.x = 0; // corner of the square, in metres
    this.z = 0;
    // waves that leave the square must not come back from its rim
    this.rim = new Float32Array(n);
    for (let i = 0; i < n; i++) this.rim[i] = 1 - 0.12 * Math.max(0, 1 - Math.min(i, n - 1 - i) / 18) ** 2;
    this.calm = true;
  }
  step() {
    if (this.calm) return;
    const { n, h, v, foam, wet, k, rim } = this;
    let most = 0;
    for (let j = 1; j < n - 1; j++) {
      const rj = rim[j];
      for (let i = 1, o = j * n + 1; i < n - 1; i++, o++) {
        if (!wet[o]) continue;
        const a = h[o],
          // a quay hands back what it gets: the wave is mirrored
          sum =
            (wet[o - 1] ? h[o - 1] : a) +
            (wet[o + 1] ? h[o + 1] : a) +
            (wet[o - n] ? h[o - n] : a) +
            (wet[o + n] ? h[o + n] : a) -
            4 * a;
        v[o] = (v[o] + sum * k) * 0.9965 * rj * rim[i];
        const steep = Math.abs(sum) * 9 - 0.35;
        foam[o] = Math.max(foam[o] * 0.988, steep > 1 ? 1 : steep);
      }
    }
    for (let o = 0; o < h.length; o++) {
      if (!wet[o]) continue;
      h[o] = (h[o] + v[o]) * 0.9994;
      const a = Math.abs(h[o]) + Math.abs(v[o]) * 8 + foam[o] * 0.01;
      if (a > most) most = a;
    }
    if (most < 4e-4) this.quiet();
  }
  quiet() {
    this.h.fill(0);
    this.v.fill(0);
    this.foam.fill(0);
    this.calm = true;
  }
  /** Runs fn(cell, d2) for the cells within `r` metres; d2 is the squared distance in units of r. */
  around(x, z, r, fn) {
    const { n, cell } = this,
      ci = (x - this.x) / cell - 0.5,
      cj = (z - this.z) / cell - 0.5,
      R = r / cell;
    for (let j = Math.max(1, Math.ceil(cj - R)); j <= Math.min(n - 2, cj + R); j++)
      for (let i = Math.max(1, Math.ceil(ci - R)); i <= Math.min(n - 2, ci + R); i++) {
        const o = j * n + i;
        if (this.wet[o]) fn(o, ((i - ci) ** 2 + (j - cj) ** 2) / (R * R));
      }
  }
  /** A splash: a pit of `deep` metres with a wall around it, so no water is made or lost. */
  drop(x, z, r, deep) {
    this.calm = false;
    this.around(x, z, r * 2.6, (o, d2) => {
      const q = d2 * 2.6 * 2.6;
      this.h[o] -= deep * (1 - q) * Math.exp(-q);
      this.foam[o] = Math.min(1, this.foam[o] + deep * 3 * Math.exp(-q * 0.6));
    });
  }
  /** Something that takes up room goes from a to b: water closes behind it and is pushed up in front. */
  push(ax, az, bx, bz, r, deep) {
    const g = (x, z, s) =>
      this.around(x, z, r * 2, (o, d2) => {
        this.h[o] += s * Math.exp(-d2 * 6);
      });
    if (Math.abs(deep) < 1e-5 || Math.hypot(ax - bx, az - bz) < 1e-4) return;
    this.calm = false;
    g(ax, az, deep);
    g(bx, bz, -deep);
  }
  /** Height at a point, between the cells. */
  at(x, z) {
    if (this.calm) return 0;
    const { n, cell, h } = this,
      u = (x - this.x) / cell - 0.5,
      w = (z - this.z) / cell - 0.5,
      i = Math.floor(u),
      j = Math.floor(w);
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return 0;
    const a = u - i,
      b = w - j,
      o = j * n + i;
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b;
  }
  /** Moves the square by whole cells and keeps the waves where they are in the world. */
  shift(di, dj) {
    const { n } = this;
    this.x += di * this.cell;
    this.z += dj * this.cell;
    if (this.calm) return;
    for (const k of ['h', 'v', 'foam']) {
      const from = this[k],
        to = new Float32Array(n * n);
      for (let j = Math.max(0, -dj); j < Math.min(n, n - dj); j++) {
        const i0 = Math.max(0, -di),
          i1 = Math.min(n, n - di);
        if (i1 > i0) to.set(from.subarray((j + dj) * n + i0 + di, (j + dj) * n + i1 + di), j * n + i0);
      }
      this[k] = to;
    }
  }
}
