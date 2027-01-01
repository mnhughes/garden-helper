// Which plant pictures to show for a bed. Pure (no DOM), so the map, the lists and the tests can share it.

import { resolvePlant } from './data/plants.js';

const MOST_OF_ONE = 40; // a row of 200 carrots would only be noise

/** True when she wants a picture for every single plant (3 tomato plants → 3 tomatoes). This is the default. */
export function showsEachPlant(state) {
  return state.settings?.iconPerPlant !== false;
}

/** Her plants in a bed that are still there (not finished for the year). */
function entriesInBed(state, bedId) {
  return state.myPlants.filter((p) => p.bedId === bedId && p.status !== 'done');
}

/** One of each kind of plant in a bed. */
export function plantsInBed(state, bedId) {
  const ids = entriesInBed(state, bedId).map((p) => p.plantId);
  return [...new Set(ids)].map((id) => resolvePlant(id, state.customPlants)).filter(Boolean);
}

/**
 * The pictures for a bed: one for every plant ("How many" on each of her plants), kinds kept together,
 * or one of each kind if she has switched that off in Settings.
 */
export function eachPlantInBed(state, bedId) {
  if (!showsEachPlant(state)) return plantsInBed(state, bedId);
  const counts = new Map();
  for (const entry of entriesInBed(state, bedId)) {
    const qty = Math.max(1, Math.min(MOST_OF_ONE, Math.round(Number(entry.qty) || 1)));
    counts.set(entry.plantId, Math.min(MOST_OF_ONE, (counts.get(entry.plantId) || 0) + qty));
  }
  const out = [];
  for (const [id, n] of counts) {
    const plant = resolvePlant(id, state.customPlants);
    if (plant) for (let i = 0; i < n; i += 1) out.push(plant);
  }
  return out;
}

/**
 * Fit n pictures into a w × h box as a tidy grid.
 * Returns { size, spots: [{ cx, cy }] }; when they cannot all fit at the smallest size, only as many as fit.
 */
export function gridIn(n, w, h, { min = 6, max = 30 } = {}) {
  if (n <= 0 || w <= 0 || h <= 0) return { size: 0, spots: [] };
  let size = Math.min(Math.min(w, h) * 0.92, max);
  let cols = 1;
  let rows = 1;
  for (;;) {
    cols = Math.max(1, Math.floor(w / size));
    rows = Math.max(1, Math.floor(h / size));
    if (cols * rows >= n || size <= min) break;
    size = Math.max(min, size * 0.92);
  }
  const shown = Math.min(n, cols * rows);
  const usedRows = Math.ceil(shown / cols);
  const perRow = Math.ceil(shown / usedRows);
  const spots = [];
  for (let i = 0; i < shown; i += 1) {
    const r = Math.floor(i / perRow);
    const inRow = r === usedRows - 1 ? shown - perRow * (usedRows - 1) : perRow;
    spots.push({ cx: (w * ((i % perRow) + 0.5)) / inRow, cy: (h * (r + 0.5)) / usedRows });
  }
  return { size: Math.min(size, w / perRow, h / usedRows), spots };
}
