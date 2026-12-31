/** Tile size in metres, and raster cells per tile side. */
export const T = 200,
  RES = 400;
/** Water level relative to the street. */
export const WATER_Y = -2.8;
/** Metres of water in canals. There is no open source for it; a guess, a little deeper than the old canals are. */
export const DEPTH = 2.4;
export const LOCATIESERVER = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/';
/** World height 0 lies this many metres above NAP, about the streets of the old city. */
export const BASE = 4.5;
