/* ground kinds: 0 brick 1 asphalt 2 red cycleway 3 paving slabs 4 grass 5 planting 6 yard 7 parking 8 ballast 9 steps 10 concrete brick 11 sand
   raster codes: 0 none 1 water 2 green 3 planting 4 footpath 5 road 6 cycleway 7 yard 8 rail 9 building 10 bridge */
export function roadKind(p) {
  const f = p.functie || '',
    v = p.fysiek_voorkomen || '',
    x = p.plus_fysiek_voorkomen || '';
  const paved = x.includes('klinker')
    ? 0
    : x.includes('betonstraat')
      ? 10
      : v.startsWith('open')
        ? 0
        : v.includes('onverhard') || v.includes('half')
          ? 11
          : 1;
  if (/spoor|overweg/.test(f)) return [8, 8];
  if (f.includes('fietspad')) return [2, 6];
  if (f.includes('trap')) return [9, 4];
  if (f.includes('voetgangersgebied')) return [paved == 1 ? 3 : paved, 4];
  if (f.startsWith('voetpad') || f == 'ruiterpad') return [x.includes('klinker') ? 0 : 3, 4];
  if (f == 'parkeervlak') return [7, 5];
  return [paved, 5];
}
export const greenKind = p => {
  const s = (p.fysiek_voorkomen || '') + ' ' + (p.plus_fysiek_voorkomen || '');
  return /struik|heester|bos|heide|plant(?!soen)/.test(s) && !/gras/.test(s) ? [5, 3] : [4, 2];
};
export const bareKind = p => {
  const s = p.fysiek_voorkomen || '';
  return s.includes('zand') ? [11, 7] : /open verharding|gesloten/.test(s) ? [3, 4] : [6, 7];
};
export const vergeKind = p => (/groen/.test(p.fysiek_voorkomen || '') ? [4, 2] : [3, 4]);
