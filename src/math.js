import { MathUtils } from 'three';
export const { clamp, lerp } = MathUtils;
export const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
