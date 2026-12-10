import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export const GRID_SIZES = [3, 4, 5, 6] as const;
export type GridSize = (typeof GRID_SIZES)[number];

const KEY = 'binder-grid-size';

// The page size, remembered on this phone between app launches
export function useGridSize() {
  const [size, setSize] = useState<GridSize>(3);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((value) => {
        const n = Number(value);
        if ((GRID_SIZES as readonly number[]).includes(n)) setSize(n as GridSize);
      })
      .catch(() => {});
  }, []);

  function choose(n: GridSize) {
    setSize(n);
    AsyncStorage.setItem(KEY, String(n)).catch(() => {});
  }

  return [size, choose] as const;
}

// Pocket sizes, gaps and text sizes for each grid
export function gridLayout(n: number) {
  const gapPct = n <= 3 ? 2.75 : n === 4 ? 2.4 : 2;
  return {
    perPage: n * n,
    slotWidth: `${(100 - gapPct * (n - 1)) / n}%` as `${number}%`,
    rowGap: n <= 3 ? 8 : n === 4 ? 6 : 4,
    numberSize: n <= 3 ? 22 : n === 4 ? 18 : n === 5 ? 15 : 13,
    border: n <= 4 ? 3 : 2,
    showTags: n <= 4,
  };
}