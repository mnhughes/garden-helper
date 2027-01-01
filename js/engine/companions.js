// Plants that should not share a bed ("bad partners"). Pure functions, no DOM, so Node can test them.
// A plant's `avoid` list is often one-sided, so every check looks both ways.

import { resolvePlant } from '../data/plants.js';

/** True if either plant lists the other under `avoid`. Takes plant objects (library or custom). */
export function avoids(a, b) {
  if (!a || !b || a.id === b.id) return false;
  const lists = (x, y) => Array.isArray(x.avoid) && x.avoid.includes(y.id);
  return lists(a, b) || lists(b, a);
}

/** The gardener's plants in a bed that are still there (not finished for the year), each with its plant. */
function inBed(bedId, state) {
  if (!bedId) return [];
  return state.myPlants
    .filter((entry) => entry.bedId === bedId && entry.status !== 'done')
    .map((entry) => ({ entry, plant: resolvePlant(entry.plantId, state.customPlants) }))
    .filter((row) => row.plant);
}

/**
 * Bad partners a plant would have in a bed.
 * clashesWith('tomato', 'bed-1', state) → [{ plantId: 'potato', name: 'Potato', uids: ['mp-…'] }]
 * One row per kind of plant. Pass `exceptUid` when moving a plant that is already in her list,
 * so it is not compared with itself.
 */
export function clashesWith(plantId, bedId, state, { exceptUid = null } = {}) {
  const plant = resolvePlant(plantId, state.customPlants);
  if (!plant) return [];
  const found = new Map();
  for (const row of inBed(bedId, state)) {
    if (row.entry.uid === exceptUid || !avoids(plant, row.plant)) continue;
    const name = row.entry.customName || row.plant.name;
    if (!found.has(row.plant.id)) found.set(row.plant.id, { plantId: row.plant.id, name, uids: [] });
    found.get(row.plant.id).uids.push(row.entry.uid);
  }
  return [...found.values()];
}

/**
 * Every pair of bad partners already sharing a bed.
 * clashPairs('bed-1', state) → [{ a: { plantId, name }, b: { plantId, name } }]
 */
export function clashPairs(bedId, state) {
  const kinds = new Map();
  for (const row of inBed(bedId, state)) {
    if (!kinds.has(row.plant.id)) kinds.set(row.plant.id, row);
  }
  const rows = [...kinds.values()];
  const pairs = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      if (avoids(rows[i].plant, rows[j].plant)) {
        pairs.push({
          a: { plantId: rows[i].plant.id, name: rows[i].entry.customName || rows[i].plant.name },
          b: { plantId: rows[j].plant.id, name: rows[j].entry.customName || rows[j].plant.name },
        });
      }
    }
  }
  return pairs;
}

/** "potato", "potato and fennel", "potato, fennel and dill" */
function listWords(names) {
  const words = names.map((n) => n.toLowerCase());
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * A plain sentence for a warning.
 * clashSentence('Tomato', [{ name: 'Potato' }]) → "Tomato and potato are not good neighbors. …"
 */
export function clashSentence(name, clashes) {
  if (!clashes.length) return '';
  return `${name} and ${listWords(clashes.map((c) => c.name))} are not good neighbors. Many gardeners keep them in separate beds, or at least a few feet apart.`;
}
