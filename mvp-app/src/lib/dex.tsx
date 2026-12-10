export const DEX_TOTAL = 1025;

export const REGIONS = [
  { name: 'KANTO', start: 1, end: 151 },
  { name: 'JOHTO', start: 152, end: 251 },
  { name: 'HOENN', start: 252, end: 386 },
  { name: 'SINNOH', start: 387, end: 493 },
  { name: 'UNOVA', start: 494, end: 649 },
  { name: 'KALOS', start: 650, end: 721 },
  { name: 'ALOLA', start: 722, end: 809 },
  { name: 'GALAR', start: 810, end: 898 },
  { name: 'HISUI', start: 899, end: 905 },
  { name: 'PALDEA', start: 906, end: 1025 },
];

export const regionFor = (dex: number) =>
  REGIONS.find((r) => dex >= r.start && dex <= r.end) ?? REGIONS[0];

export const dexLabel = (dex: number) => `#${String(dex).padStart(4, '0')}`;