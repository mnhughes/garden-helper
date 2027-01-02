// Jobs of the same kind (watering, picking) shown as one, so a summer week stays a short list. No DOM in here.

import { resolvePlant } from '../../data/plants.js';
import { joinWords, plural } from './words.js';

const GROUPS = {
  water: { title: 'Water your garden', inBed: 'Water this bed', plants: (n) => `${n} ${n === 1 ? 'plant needs' : 'plants need'} it` },
  harvest: { title: 'Pick what is ready', inBed: 'Pick what is ready', plants: (n) => `${n} ${n === 1 ? 'plant' : 'plants'} to check` },
};

/** Three or more of a kind become one row. */
const GROUP_FROM = 3;

/**
 * Turn open jobs, [{ task, late, doBy }], into rows. A row is one of those, or a group:
 * { group: true, key, type, title, plantsText, members: task[], late }. Late jobs are never mixed with the rest.
 * @param {{ inBed?: boolean }} [opts]  for a bed's own card
 */
export function groupJobs(items, state, { inBed = false } = {}) {
  const keyOf = (item) => (GROUPS[item.task.type] ? `${item.task.type}${item.late ? ':late' : ''}` : null);
  const sets = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (key) sets.set(key, [...(sets.get(key) || []), item]);
  }
  const rows = [];
  const used = new Set();
  for (const item of items) {
    const key = keyOf(item);
    const set = sets.get(key);
    if (!set || set.length < GROUP_FROM) { rows.push(item); continue; }
    if (used.has(key)) continue;
    used.add(key);
    const kind = GROUPS[item.task.type];
    const members = set.map((i) => i.task);
    const uids = new Set(members.map((t) => t.plantUid).filter(Boolean));
    rows.push({
      group: true,
      key: `group:${key}`,
      type: item.task.type,
      title: inBed ? kind.inBed : kind.title,
      plantsText: uids.size ? kind.plants(uids.size) : `${members.length} jobs`,
      detail: names(members, state),
      members,
      late: Math.max(0, ...set.map((i) => i.late || 0)),
      doBy: null,
    });
  }
  return rows;
}

/** "Lettuce, cabbage and carrots" */
function names(members, state) {
  const list = [];
  for (const task of members) {
    const plant = task.plantId && resolvePlant(task.plantId, state.customPlants);
    const name = plant && plural(plant);
    if (name && !list.includes(name)) list.push(name);
  }
  const text = joinWords(list);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
