import { game } from '../state.js';
import { runTo } from '../render/sky.js';
/** Morning, afternoon, evening, night: the next of the four, after the hour it is now. */
export const HOURS = [7.6, 14.5, 19.9, 23];
export function nextHour() {
  const h = game.seconds / 3600;
  runTo((HOURS.find(q => q > h + 0.4) ?? HOURS[0]) * 3600);
}
export const clockText = () =>
  `${String(Math.floor(game.seconds / 3600) % 24).padStart(2, '0')}:${String(Math.floor((game.seconds / 60) % 60)).padStart(2, '0')}`;
