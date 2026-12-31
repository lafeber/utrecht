/** State that more than one module reads or changes. */
export const game = {
  mode: 'title', // title -> land -> play; shot = fixed test view
  landT: 0,
  pendingSpot: false, // waits until the tile under the player has loaded
  lookAt: null,
  tod: 0,
};
/** World origin in RD metres; x runs east, z south. */
export const origin = { x: 136800, y: 455860 };
/** Tiles and passers-by exist around this point. */
export const focus = { x: 0, z: 0 };
export const toRD = (x, z) => [x + origin.x, origin.y - z];
