// Windows and doors as a joiner makes them: reveals, frames, sashes, glazing bars, sills, panelled doors, shop fronts.
// One model fits every size. Each corner has an anchor, -1, 0 or 1 times half the width and height of the opening, and a
// place from there in metres, so a wide window gets a wide pane and not a thick frame.
import { BufferAttribute, BufferGeometry } from 'three';
import { DEEP } from '../render/materials/facade.js';

/** What a part is made of, for render/materials/window.js. */
export const PART = { frame: 0, sash: 1, sill: 2, reveal: 3, glass: 4, leaf: 5, brass: 6, surround: 7 };
const P = PART;

class Kit {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.anc = [];
    this.part = [];
  }
  /** Four corners [[anchor x, x], [anchor y, y], z], counterclockwise as seen from where n points. */
  quad(c, n, part) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [[ax, x], [ay, y], z] = c[i];
      this.pos.push(x, y, z);
      this.anc.push(ax, ay);
      this.nor.push(...n);
      this.part.push(part);
    }
  }
  /** A beam from x0 to x1, y0 to y1, standing out from z0 to z1, with its front edges planed off by b. */
  beam(x0, x1, y0, y1, z0, z1, part, b = 0.006) {
    const s = ([a, v], d) => [a, v + d],
      z = z1 - b,
      q = Math.SQRT1_2,
      [X0, X1, Y0, Y1] = [s(x0, b), s(x1, -b), s(y0, b), s(y1, -b)];
    this.quad([[X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1]], [0, 0, 1], part); // prettier-ignore
    if (b) {
      this.quad([[x0, y0, z], [X0, Y0, z1], [X0, Y1, z1], [x0, y1, z]], [-q, 0, q], part); // prettier-ignore
      this.quad([[X1, Y0, z1], [x1, y0, z], [x1, y1, z], [X1, Y1, z1]], [q, 0, q], part); // prettier-ignore
      this.quad([[x0, y0, z], [x1, y0, z], [X1, Y0, z1], [X0, Y0, z1]], [0, -q, q], part); // prettier-ignore
      this.quad([[X0, Y1, z1], [X1, Y1, z1], [x1, y1, z], [x0, y1, z]], [0, q, q], part); // prettier-ignore
    }
    this.quad([[x0, y0, z0], [x0, y0, z], [x0, y1, z], [x0, y1, z0]], [-1, 0, 0], part); // prettier-ignore
    this.quad([[x1, y0, z], [x1, y0, z0], [x1, y1, z0], [x1, y1, z]], [1, 0, 0], part); // prettier-ignore
    this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z], [x0, y0, z]], [0, -1, 0], part); // prettier-ignore
    this.quad([[x0, y1, z], [x1, y1, z], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], part); // prettier-ignore
  }
  /** Four beams of width w round an opening. */
  ring(x0, x1, y0, y1, w, z0, z1, part, b) {
    const s = ([a, v], d) => [a, v + d];
    this.beam(x0, s(x0, w), y0, y1, z0, z1, part, b);
    this.beam(s(x1, -w), x1, y0, y1, z0, z1, part, b);
    this.beam(s(x0, w), s(x1, -w), y0, s(y0, w), z0, z1, part, b);
    this.beam(s(x0, w), s(x1, -w), s(y1, -w), y1, z0, z1, part, b);
  }
  pane(x0, x1, y0, y1, z) {
    this.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 1], P.glass); // prettier-ignore
  }
  /** The sides of the hole in the wall. */
  reveal(back) {
    const [l, r, b, t] = [[-1, 0], [1, 0], [-1, 0], [1, 0]]; // prettier-ignore
    this.quad([[l, b, 0], [l, b, back], [l, t, back], [l, t, 0]], [1, 0, 0], P.reveal); // prettier-ignore
    this.quad([[r, b, back], [r, b, 0], [r, t, 0], [r, t, back]], [-1, 0, 0], P.reveal); // prettier-ignore
    this.quad([[l, t, back], [r, t, back], [r, t, 0], [l, t, 0]], [0, -1, 0], P.reveal); // prettier-ignore
    this.quad([[l, b, 0], [r, b, 0], [r, b, back], [l, b, back]], [0, 1, 0], P.sill); // prettier-ignore
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('aAnc', new BufferAttribute(new Float32Array(this.anc), 2));
    g.setAttribute('aPart', new BufferAttribute(new Float32Array(this.part), 1));
    return g;
  }
}
const L = [-1, 0],
  R = [1, 0],
  B = [-1, 0],
  T = [1, 0],
  at = (a, v = 0) => [a, v];

/** The stone under a window, a little slanted so that rain runs off, and a white surround on plastered walls. */
function dressing(k, back) {
  const [x0, x1] = [at(-1, -0.06), at(1, 0.06)];
  k.beam(x0, x1, at(-1, -0.09), at(-1, 0.012), back, 0.045, P.sill, 0.008);
  const w = 0.11;
  k.beam(at(-1, -w), L, B, at(1, w), 0, 0.022, P.surround, 0.01);
  k.beam(R, at(1, w), B, at(1, w), 0, 0.022, P.surround, 0.01);
  k.beam(L, R, T, at(1, w), 0, 0.022, P.surround, 0.01);
  k.beam(at(-1, -w - 0.04), at(1, w + 0.04), at(1, w), at(1, w + 0.05), 0, 0.06, P.surround, 0.015);
}

/** kind: age 0 to 2, and how the glass is divided, 0 to 2. */
function windowOf(age, bars) {
  const k = new Kit(),
    D = -DEEP[age],
    f = [0.07, 0.065, 0.055][age],
    s = [0.045, 0.05, 0.055][age],
    x0 = at(-1, f),
    x1 = at(1, -f),
    y0 = at(-1, f),
    y1 = at(1, -f),
    g = D - 0.05;
  k.reveal(D - 0.02);
  dressing(k, D - 0.02);
  k.ring(L, R, B, T, f, D - 0.1, D, P.frame);
  const bar = (v, a, b, z = D - 0.028, w = 0.024) =>
      k.beam(at(v, -w / 2), at(v, w / 2), a, b, g - 0.01, z, P.sash, 0.007),
    rail = (v, a, b, z = D - 0.028, w = 0.024) => k.beam(a, b, at(v, -w / 2), at(v, w / 2), g - 0.01, z, P.sash, 0.007);
  if (age == 0) {
    // a sliding window: the upper sash in front, the lower one behind it
    const m = 0.28;
    k.ring(x0, x1, at(m, -0.02), y1, s, g - 0.01, D - 0.015, P.sash);
    k.ring(x0, x1, y0, at(m, 0.02), s, g - 0.04, D - 0.04, P.sash);
    k.pane(x0, x1, at(m), y1, g);
    k.pane(x0, x1, y0, at(m), g - 0.025);
    if (bars == 0) {
      bar(0, at(m, 0.02), y1);
      bar(0, y0, at(m, -0.02), D - 0.05);
    } else if (bars == 2) {
      for (const v of [-0.33, 0.33]) {
        bar(v, at(m, 0.02), y1);
        bar(v, y0, at(m, -0.02), D - 0.05);
      }
      for (const v of [-0.16, -0.58]) rail(v, x0, x1, D - 0.05);
    }
  } else if (age == 1) {
    // a fixed light above, casements below
    const m = 0.42;
    k.beam(x0, x1, at(m, -0.035), at(m, 0.035), g - 0.03, D, P.frame);
    k.pane(x0, x1, y0, y1, g);
    k.ring(x0, x1, at(m, 0.035), y1, 0.035, g - 0.01, D - 0.02, P.sash);
    if (bars == 0) {
      for (const v of [-0.5, 0, 0.5]) bar(v, at(m, 0.05), y1);
      k.beam(at(0, -0.03), at(0, 0.03), y0, at(m, -0.035), g - 0.03, D, P.frame);
      k.ring(x0, at(0, -0.03), y0, at(m, -0.035), s, g - 0.01, D - 0.012, P.sash);
      k.ring(at(0, 0.03), x1, y0, at(m, -0.035), s, g - 0.01, D - 0.012, P.sash);
    } else {
      const posts = bars == 1 ? [-0.36, 0.36] : [0.3];
      let from = x0;
      for (const v of [...posts, null]) {
        const to = v == null ? x1 : at(v, -0.03);
        if (v != null) k.beam(at(v, -0.03), at(v, 0.03), y0, bars == 1 ? y1 : at(m, -0.035), g - 0.03, D, P.frame);
        k.ring(from, to, y0, at(m, -0.035), s, g - 0.01, D - 0.012, P.sash);
        from = at(v, 0.03);
      }
    }
  } else {
    k.pane(x0, x1, y0, y1, g);
    const v = bars == 0 ? 0.3 : 0;
    if (bars == 1) k.ring(x0, x1, y0, y1, 0.02, g - 0.01, D - 0.03, P.frame);
    else {
      k.beam(at(v, -0.03), at(v, 0.03), y0, y1, g - 0.03, D, P.frame);
      k.ring(at(v, 0.03), x1, y0, y1, s, g - 0.01, D + 0.012, P.sash);
      k.ring(x0, at(v, -0.03), y0, y1, 0.02, g - 0.01, D - 0.03, P.frame);
    }
  }
  // a handle on windows that turn
  if (age && !(age == 2 && bars == 1)) {
    const v = age == 2 && bars == 0 ? 0.3 : 0;
    k.beam(at(v, 0.045), at(v, 0.065), at(0, -0.06), at(0, 0.06), D - 0.02, D + 0.03, P.brass, 0.004);
  }
  return k.geometry();
}

/** wide: with a post in the middle. */
function shopOf(wide) {
  const k = new Kit(),
    D = -DEEP[3],
    f = 0.07,
    g = D - 0.05,
    [x0, x1, y1] = [at(-1, f), at(1, -f), at(1, -f)],
    low = at(-1, 0.45),
    up = at(0.6);
  k.reveal(D - 0.02);
  k.beam(at(-1, -0.03), at(1, 0.03), at(-1, -0.03), at(-1, 0.06), D, 0.03, P.sill, 0.008);
  k.ring(L, R, B, T, f, D - 0.1, D + 0.01, P.frame, 0.012);
  // the board below the glass, with raised panels
  k.beam(x0, x1, B, low, g - 0.03, D - 0.01, P.leaf);
  const n = wide ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const a = at(-1 + (2 * i) / n, 0.1),
      b = at(-1 + (2 * i + 2) / n, -0.1);
    k.ring(a, b, at(-1, 0.13), at(-1, 0.38), 0.025, D - 0.02, D + 0.006, P.leaf, 0.01);
  }
  k.beam(at(-1, 0.02), at(1, -0.02), low, at(-1, 0.52), g, D + 0.045, P.frame, 0.012);
  k.beam(x0, x1, [up[0], -0.03], [up[0], 0.03], g - 0.02, D + 0.005, P.frame, 0.01);
  k.pane(x0, x1, at(-1, 0.52), y1, g);
  if (wide) k.beam(at(0, -0.03), at(0, 0.03), at(-1, 0.52), y1, g - 0.02, D + 0.005, P.frame, 0.01);
  for (const v of wide ? [-0.5, 0.5] : [0])
    k.beam(at(v, -0.014), at(v, 0.014), [up[0], 0.03], y1, g - 0.01, D - 0.02, P.frame);
  return k.geometry();
}

/** kind 0: old, with six panels; 1: with glass in the upper half; 2: flat, with a narrow pane. */
function doorOf(kind) {
  const k = new Kit(),
    D = -DEEP[4],
    f = 0.08,
    g = D - 0.05,
    [x0, x1, y1] = [at(-1, f), at(1, -f), at(1, -f)],
    light = [1, -0.42]; // the bottom of the light above the door
  k.reveal(D - 0.02);
  // a stone threshold; white surround as on windows
  k.beam(at(-1, -0.02), at(1, 0.02), at(-1, -0.06), at(-1, 0.025), D - 0.1, 0.05, P.sill, 0.01);
  const w = 0.13;
  k.beam(at(-1, -w), L, B, at(1, w), 0, 0.03, P.surround, 0.012);
  k.beam(R, at(1, w), B, at(1, w), 0, 0.03, P.surround, 0.012);
  k.beam(L, R, T, at(1, w), 0, 0.03, P.surround, 0.012);
  k.beam(at(-1, -w - 0.07), at(1, w + 0.07), at(1, w), at(1, w + 0.08), 0, 0.12, P.surround, 0.02);
  k.beam(L, at(-1, f), B, T, D - 0.1, D, P.frame, 0.01);
  k.beam(at(1, -f), R, B, T, D - 0.1, D, P.frame, 0.01);
  k.beam(x0, x1, at(1, -f), T, D - 0.1, D, P.frame, 0.01);
  k.beam(x0, x1, [1, -0.45], light, D - 0.1, D + 0.01, P.frame, 0.01);
  k.pane(x0, x1, light, y1, g);
  if (kind == 0)
    for (const v of [-0.3, 0.3]) k.beam(at(v, -0.012), at(v, 0.012), light, y1, g - 0.01, D - 0.025, P.sash);
  // the leaf: a sheet, stiles and rails on it, and raised fields between them
  const top = [1, -0.455],
    bot = at(-1, 0.03),
    z = D - 0.045;
  const glass = kind == 1 ? [0.02, 0] : null;
  k.beam(x0, x1, bot, glass ?? top, z - 0.03, z, P.leaf, 0);
  if (kind < 2) {
    const s = 0.1,
      up = z + 0.022,
      field = (a, b, c, d) =>
        k.beam(
          [a[0], a[1] + 0.035],
          [b[0], b[1] - 0.035],
          [c[0], c[1] + 0.035],
          [d[0], d[1] - 0.035],
          z,
          z + 0.018,
          P.leaf,
          0.014,
        );
    k.beam(x0, at(-1, f + s), bot, top, z, up, P.leaf);
    k.beam(at(1, -f - s), x1, bot, top, z, up, P.leaf);
    const [a, b] = [at(-1, f + s), at(1, -f - s)];
    k.beam(a, b, bot, at(-1, 0.25), z, up, P.leaf);
    k.beam(a, b, [1, -0.455 - s], top, z, up, P.leaf);
    k.beam(a, b, at(-0.22, -0.06), at(-0.22, 0.06), z, up, P.leaf);
    if (glass) {
      k.pane(a, b, at(-0.22, 0.06), [1, -0.455 - s], z - 0.005);
      k.beam(at(0, -0.045), at(0, 0.045), at(-1, 0.25), at(-0.22, -0.06), z, up, P.leaf);
      for (const [c, d] of [[a, at(0, -0.045)], [at(0, 0.045), b]]) field(c, d, at(-1, 0.25), at(-0.22, -0.06)); // prettier-ignore
    } else {
      k.beam(at(0, -0.045), at(0, 0.045), at(-1, 0.25), [1, -0.455 - s], z, up, P.leaf);
      k.beam(a, b, at(0.42, -0.05), at(0.42, 0.05), z, up, P.leaf);
      for (const [c, d] of [
        [a, at(0, -0.045)],
        [at(0, 0.045), b],
      ]) {
        // prettier-ignore
        field(c, d, at(-1, 0.25), at(-0.22, -0.06));
        field(c, d, at(-0.22, 0.06), at(0.42, -0.05));
        if (!glass) field(c, d, at(0.42, 0.05), [1, -0.455 - s]);
      }
    }
  } else {
    k.pane(at(0.25, 0), at(0.25, 0.14), at(-0.3), at(0.45), z + 0.004);
    for (const v of [-0.6, -0.2, 0.2, 0.55])
      k.beam(at(-1, f + 0.02), at(1, -f - 0.02), at(v, -0.006), at(v, 0.006), z, z + 0.004, P.leaf, 0);
  }
  // knob or handle, and the letter box
  const u = z + 0.022;
  if (kind == 0) k.beam(at(1, -f - 0.085), at(1, -f - 0.03), at(-1, 1.02), at(-1, 1.075), u, u + 0.06, P.brass, 0.018);
  else k.beam(at(1, -f - 0.16), at(1, -f - 0.03), at(-1, 1.04), at(-1, 1.06), u, u + 0.055, P.brass, 0.006);
  k.beam(at(0, -0.15), at(0, 0.15), at(-0.22, -0.03), at(-0.22, 0.03), u - 0.01, u + 0.008, P.brass, 0.004);
  return k.geometry();
}

/** All models. Which one a window gets: see pick(). */
export const models = () => [
  ...[0, 1, 2].flatMap(age => [0, 1, 2].map(bars => windowOf(age, bars))),
  shopOf(false),
  shopOf(true),
  ...[0, 1, 2].map(doorOf),
];
/** o: an opening, as openings() in world/layout.js gives it; f: its front. */
export function pick(o, f) {
  if (o.what == 'shop') return o.hx > 0.95 ? 10 : 9;
  if (o.what == 'door')
    return 11 + (f.style == 0 ? ((f.seed * 29.3) % 1 > 0.7 || f.use % 3 > 0 ? 1 : 0) : f.style == 1 ? 1 : 2);
  return f.style * 3 + Math.min(2, f.look % 4);
}
