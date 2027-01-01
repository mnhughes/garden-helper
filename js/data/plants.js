// The whole plant library in one place, plus lookups.
// Works in the browser and in Node (the email scripts import it too).

import { PLANT_INDEX, CATEGORIES } from './plant-index.js';
import { VEGETABLES } from './plants/vegetables.js';
import { HERBS } from './plants/herbs.js';
import { FRUIT } from './plants/fruit.js';
import { ANNUALS } from './plants/annuals.js';
import { PERENNIALS } from './plants/perennials.js';
import { BULBS } from './plants/bulbs.js';
import { SHRUBS } from './plants/shrubs.js';
import { TREES } from './plants/trees.js';

const detailed = new Map(
  [...VEGETABLES, ...HERBS, ...FRUIT, ...ANNUALS, ...PERENNIALS, ...BULBS, ...SHRUBS, ...TREES].map((p) => [p.id, p]),
);

/** Every library plant, in index order. A plant whose details are missing still appears with its basics. */
export const PLANTS = PLANT_INDEX.map((entry) => ({ ...entry, ...(detailed.get(entry.id) || {}) }));

const byId = new Map(PLANTS.map((p) => [p.id, p]));

/** A library plant by id, or undefined. */
export function getPlant(id) {
  return byId.get(id);
}

/**
 * A plant by id, looking in the library first and then in the gardener's own custom plants.
 * Custom plants always have { id, name, category } plus custom: true, and may carry any of the library's
 * fields that the gardener has filled in (see "Saved data" in docs/ARCHITECTURE.md).
 */
export function resolvePlant(id, customPlants = []) {
  const found = byId.get(id);
  if (found) return found;
  const custom = customPlants.find((p) => p.id === id);
  return custom ? { ...custom, custom: true } : undefined;
}

export function plantsInCategory(categoryId) {
  return PLANTS.filter((p) => p.category === categoryId);
}

export { CATEGORIES, PLANT_INDEX };
