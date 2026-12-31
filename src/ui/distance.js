import { toRD } from '../state.js';
import { P } from '../player/player.js';
export const dist = p => {
    const [X, Y] = toRD(P.x, P.z);
    return Math.hypot(p.x - X, p.y - Y);
  },
  fmt = d => (d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m');
