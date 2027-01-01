/** The Domtoren: its number in the BAG, middle in RD metres, direction of its south side, height and half width of the gallery. */
export const DOM = {
  pand: '0344100000039864',
  x: 136777.45,
  y: 455854.95,
  turn: Math.atan2(6.1, 18.4),
  gallery: 68.1,
  half: 8.65,
};
/**
 * Buildings whose walls we know, from photos; anything else is guessed from its age. wall: colour, linear; piers: how far
 * brick piers between the windows stick out.
 */
export const LOOKS = [
  { name: 'De Inktpot', x: 136347, y: 455482, reach: 45, wall: [0.22, 0.13, 0.1], piers: 0.55 },
  { name: 'Domkerk', x: 136854, y: 455876, reach: 25, wall: [0.44, 0.37, 0.285] },
  { name: 'Nicolaïkerk', x: 137045, y: 455022, reach: 25, wall: [0.42, 0.37, 0.27] },
];
/** The windmill Rijn en Zon; its model is src/props/mill.js, and the block that 3DBAG has for it is left out. */
export const MILL = { x: 136384, y: 456823, reach: 9 };
