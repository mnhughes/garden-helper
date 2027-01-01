// Checks every plant in the library against the schema in docs/ARCHITECTURE.md ("Plant details").
// Each test collects all of its problems first, so one run shows everything that needs fixing.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PLANTS, PLANT_INDEX, CATEGORIES } from '../js/data/plants.js';
import { VEGETABLES } from '../js/data/plants/vegetables.js';
import { HERBS } from '../js/data/plants/herbs.js';
import { FRUIT } from '../js/data/plants/fruit.js';
import { ANNUALS } from '../js/data/plants/annuals.js';
import { PERENNIALS } from '../js/data/plants/perennials.js';
import { BULBS } from '../js/data/plants/bulbs.js';
import { SHRUBS } from '../js/data/plants/shrubs.js';
import { TREES } from '../js/data/plants/trees.js';

const FILES = {
  vegetable: VEGETABLES, herb: HERBS, fruit: FRUIT, annual: ANNUALS,
  perennial: PERENNIALS, bulb: BULBS, shrub: SHRUBS, tree: TREES,
};
const DETAILS = Object.values(FILES).flat();
const INDEX = new Map(PLANT_INDEX.map((p) => [p.id, p]));

const LIFECYCLES = ['annual', 'biennial', 'perennial'];
const SUN = ['full', 'part', 'shade'];
const WATER = ['low', 'medium', 'high'];
const DRAINAGE = ['well', 'average', 'wet-ok'];
const FROST = ['tender', 'half-hardy', 'hardy'];
const FAMILIES = ['nightshade', 'cucurbit', 'brassica', 'legume', 'allium', 'root', 'leafy', 'corn', null];
const CARE_TYPES = ['water', 'feed', 'prune', 'support', 'protect', 'harvest', 'pest', 'divide', 'cleanup', 'soil', 'mulch'];
const EVERY = ['once', 'week', '2weeks', 'month'];
const WINDOWS = ['startIndoors', 'directSow', 'transplant', 'fallSow', 'fallPlant'];
const TIMING_KEYS = [...WINDOWS, 'daysToHarvest', 'bloomMonths'];
const FLAGS = ['container', 'deerResistant', 'rabbitResistant', 'pollinators', 'native'];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const isRange = (v) => Array.isArray(v) && v.length === 2 && v.every(isNumber) && v[0] <= v[1];
const isTextList = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(isText);
const isMonths = (v) => Array.isArray(v) && v.length > 0 && new Set(v).size === v.length
  && v.every((m) => Number.isInteger(m) && m >= 1 && m <= 12);
const sameKeys = (obj, keys) => Object.keys(obj).sort().join() === [...keys].sort().join();

/** Why a `when` object is invalid, or null if it is one of the three allowed forms. */
function whenProblem(when) {
  if (!when || typeof when !== 'object') return 'is missing';
  if ('rel' in when) {
    if (!sameKeys(when, ['rel', 'weeks'])) return 'must have exactly { rel, weeks }';
    if (!['lastFrost', 'firstFrost'].includes(when.rel)) return `has unknown rel "${when.rel}"`;
    return isRange(when.weeks) ? null : 'weeks must be [a, b] with a <= b';
  }
  if (!sameKeys(when, ['months', 'every'])) return 'must have exactly { months, every }';
  if (!isMonths(when.months)) return 'months must be unique whole numbers from 1 to 12';
  return EVERY.includes(when.every) ? null : `has unknown every "${when.every}"`;
}

/** Runs a check on every detailed plant and fails with the full list of problems. */
function checkAll(check) {
  const problems = [];
  for (const plant of DETAILS) {
    check(plant, (ok, message) => { if (!ok) problems.push(`${plant.id}: ${message}`); });
  }
  assert.equal(problems.length, 0, `${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
}

for (const category of CATEGORIES) {
  test(`every ${category.id} in the index has details`, () => {
    const have = new Set(FILES[category.id].map((p) => p.id));
    const missing = PLANT_INDEX.filter((p) => p.category === category.id && !have.has(p.id)).map((p) => p.id);
    assert.equal(missing.length, 0, `js/data/plants/${category.file} has no details for: ${missing.join(', ')}`);
  });
}

test('each plant appears once, in the right file, with the id, name and category from the index', () => {
  const problems = [];
  const seen = new Set();
  for (const [category, plants] of Object.entries(FILES)) {
    for (const p of plants) {
      const entry = INDEX.get(p.id);
      if (seen.has(p.id)) problems.push(`${p.id}: listed more than once`);
      seen.add(p.id);
      if (!entry) { problems.push(`${p.id}: not in plant-index.js`); continue; }
      if (p.name !== entry.name) problems.push(`${p.id}: name "${p.name}" should be "${entry.name}"`);
      if (p.category !== entry.category) problems.push(`${p.id}: category "${p.category}" should be "${entry.category}"`);
      if (entry.category !== category) problems.push(`${p.id}: is in the ${category} file but belongs in ${entry.category}`);
    }
  }
  assert.equal(problems.length, 0, `\n  ${problems.join('\n  ')}`);
});

test('PLANTS lists every index entry in order', () => {
  assert.deepEqual(PLANTS.map((p) => p.id), PLANT_INDEX.map((p) => p.id));
});

test('basic fields are present with allowed values', () => {
  checkAll((p, expect) => {
    expect(isText(p.blurb), 'blurb must be text');
    if ('plural' in p) expect(isText(p.plural), 'plural must be text when it is given');
    expect(LIFECYCLES.includes(p.lifecycle), `lifecycle "${p.lifecycle}" is not allowed`);
    expect(Array.isArray(p.sun) && p.sun.length > 0 && new Set(p.sun).size === p.sun.length
      && p.sun.every((s) => SUN.includes(s)), 'sun must list full, part or shade');
    expect(WATER.includes(p.water), `water "${p.water}" is not allowed`);
    expect(DRAINAGE.includes(p.drainage), `drainage "${p.drainage}" is not allowed`);
    expect(FROST.includes(p.frost), `frost "${p.frost}" is not allowed`);
    expect(isRange(p.zones) && p.zones[0] >= 1 && p.zones[1] <= 13, 'zones must be [low, high] within 1 to 13');
    expect(isNumber(p.spacingIn) && p.spacingIn > 0, 'spacingIn must be a positive number');
    expect(isRange(p.heightIn) && p.heightIn[0] > 0, 'heightIn must be [low, high]');
    expect(FAMILIES.includes(p.family), `family "${p.family}" is not allowed (use null if none)`);
    for (const flag of FLAGS) expect(typeof p[flag] === 'boolean', `${flag} must be true or false`);
    expect(isTextList(p.tips, 1, 5), 'tips must be a short list of text');
  });
});

test('soil advice is complete', () => {
  checkAll((p, expect) => {
    const soil = p.soil || {};
    expect(isRange(soil.ph) && soil.ph[0] >= 3.5 && soil.ph[1] <= 9, 'soil.ph must be a [low, high] pH range');
    expect(isText(soil.likes), 'soil.likes must be text');
    expect(isTextList(soil.prep, 2, 5), 'soil.prep must have 2 to 5 steps');
  });
});

test('timing windows are valid', () => {
  checkAll((p, expect) => {
    const timing = p.timing;
    if (!timing || typeof timing !== 'object') { expect(false, 'timing is missing'); return; }
    for (const key of Object.keys(timing)) expect(TIMING_KEYS.includes(key), `timing.${key} is not a known key`);
    for (const key of WINDOWS) {
      if (timing[key] == null) continue;
      expect(isRange(timing[key]), `timing.${key} must be [a, b] with a <= b`);
      expect(timing[key].every((w) => Math.abs(w) <= 26), `timing.${key} is more than half a year from the frost date`);
    }
    expect(WINDOWS.some((key) => timing[key] != null), 'timing needs at least one sowing or planting window');
    if (timing.daysToHarvest != null) {
      expect(isRange(timing.daysToHarvest) && timing.daysToHarvest[0] > 0, 'timing.daysToHarvest must be [low, high]');
    }
    if (timing.bloomMonths != null) expect(isMonths(timing.bloomMonths), 'timing.bloomMonths must be months 1 to 12');
  });
});

test('care jobs are complete, with unique ids and a valid when', () => {
  checkAll((p, expect) => {
    if (!Array.isArray(p.care)) { expect(false, 'care must be a list'); return; }
    expect(p.care.length >= 3 && p.care.length <= 7, `care has ${p.care.length} jobs, expected 3 to 7`);
    expect(new Set(p.care.map((c) => c.id)).size === p.care.length, 'care ids must be unique within the plant');
    for (const job of p.care) {
      expect(isText(job.id) && /^[a-z0-9-]+$/.test(job.id), `care id "${job.id}" must be lowercase words and hyphens`);
      expect(isText(job.title), `care "${job.id}" needs a title`);
      expect(isText(job.detail), `care "${job.id}" needs a detail`);
      expect(CARE_TYPES.includes(job.type), `care "${job.id}" has unknown type "${job.type}"`);
      const problem = whenProblem(job.when);
      expect(!problem, `care "${job.id}" when ${problem}`);
    }
  });
});

test('pests are complete', () => {
  checkAll((p, expect) => {
    if (!Array.isArray(p.pests)) { expect(false, 'pests must be a list'); return; }
    expect(p.pests.length <= 4, `pests has ${p.pests.length} entries, expected 4 at most`);
    for (const pest of p.pests) {
      for (const key of ['name', 'signs', 'action']) expect(isText(pest[key]), `pest "${pest.name}" needs ${key}`);
      expect(isMonths(pest.months), `pest "${pest.name}" months must be unique and within 1 to 12`);
    }
  });
});

test('companions and avoid use real plant ids and do not contradict each other', () => {
  checkAll((p, expect) => {
    for (const key of ['companions', 'avoid']) {
      if (!Array.isArray(p[key])) { expect(false, `${key} must be a list`); continue; }
      expect(new Set(p[key]).size === p[key].length, `${key} has duplicates`);
      for (const id of p[key]) {
        expect(INDEX.has(id), `${key} id "${id}" is not in plant-index.js`);
        expect(id !== p.id, `${key} lists the plant itself`);
      }
    }
    const both = (p.companions || []).filter((id) => (p.avoid || []).includes(id));
    expect(both.length === 0, `listed as both companion and avoid: ${both.join(', ')}`);
  });
});
