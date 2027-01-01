/** The Domtoren: its number in the BAG, middle in RD metres, direction of its south side, height and half width of the gallery. */
export const DOM = {
  pand: '0344100000039864',
  x: 136777.45,
  y: 455854.95,
  turn: Math.atan2(6.1, 18.4),
  gallery: 68.1,
  half: 8.65,
};
/** Buildings whose walls we know; anything else is guessed from its age. wall: colour, linear. */
export const LOOKS = [{ name: 'De Inktpot', x: 136347, y: 455482, reach: 45, wall: [0.3, 0.14, 0.1] }];
/** The windmill Rijn en Zon; its model is src/props/mill.js, and the block that 3DBAG has for it is left out. */
export const MILL = { x: 136384, y: 456823, reach: 9 };
