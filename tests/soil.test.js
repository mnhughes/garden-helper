import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS } from '../js/data/plants.js';
import {
  cleanPh, cleanTest, effectiveSoil, hasResults, phFit, plantSoilNote, soilAdvice, soilSummary, testToSave,
} from '../js/engine/soil.js';

const plant = (id) => PLANTS.find((p) => p.id === id);
const ids = (t, opts) => soilAdvice(t, opts).map((a) => a.id);
const ground = { kind: 'in-ground', soil: 'unknown', drainage: 'average' };

test('blank and broken tests count as nothing', () => {
  for (const t of [null, undefined, {}, { ph: null }, { ph: 'abc', texture: 'mud' }, { notes: 'hello', testedOn: '2026-05-01' }]) {
    assert.equal(hasResults(t), false);
    assert.deepEqual(soilAdvice(t), []);
    assert.equal(soilSummary(t), null);
    assert.equal(plantSoilNote(plant('blueberry'), t), null);
  }
  assert.equal(testToSave(cleanTest(null)), null);
  assert.equal(testToSave({ notes: 'hello' }).notes, 'hello');
  assert.deepEqual([cleanPh('7.24'), cleanPh(''), cleanPh(3), cleanPh(45), cleanPh(null)], [7.2, null, null, null, null]);
});

test('a bed uses its own results first, then the yard’s, field by field', () => {
  const state = { soilTest: { ph: 7.4, texture: 'clay', drainageTest: 'slow' } };
  assert.deepEqual(effectiveSoil(ground, {}), { test: null, soil: 'unknown', drainage: 'average', note: null });
  const fromYard = effectiveSoil(ground, state);
  assert.deepEqual([fromYard.test.ph, fromYard.soil, fromYard.drainage], [7.4, 'clay', 'wet']);
  const mixed = effectiveSoil({ ...ground, soilTest: { ph: 5.2, texture: 'sandy-loam' } }, state);
  assert.deepEqual([mixed.test.ph, mixed.test.texture, mixed.test.drainageTest, mixed.soil], [5.2, 'sandy-loam', 'slow', 'sandy']);
  const told = effectiveSoil({ ...ground, soil: 'loam' }, state);
  assert.deepEqual([told.soil, told.drainage], ['loam', 'average'], 'what she chose stands');
  assert.equal(effectiveSoil(null, state).test.ph, 7.4, 'the yard in general');
});

test('the yard’s test is left out of bagged mix, and says so', () => {
  const state = { soilTest: { ph: 7.4, texture: 'clay' } };
  for (const bed of [{ kind: 'container', soil: 'unknown' }, { kind: 'raised', soil: 'raised-mix' }]) {
    const r = effectiveSoil(bed, state);
    assert.equal(r.test, null);
    assert.match(r.note, /does not apply/);
    const own = effectiveSoil({ ...bed, soilTest: { ph: 6 } }, state);
    assert.deepEqual([own.test.ph, own.test.texture], [6, null]);
  }
  assert.equal(effectiveSoil({ kind: 'raised', soil: 'clay' }, state).test.ph, 7.4, 'a raised bed of yard soil');
});

test('pH fit allows a little either way', () => {
  const p = { soil: { ph: [6, 7] } };
  assert.deepEqual([5.6, 5.7, 6.5, 7.3, 7.4].map((ph) => phFit(p, ph)), ['low', 'good', 'good', 'good', 'high']);
  assert.equal(phFit(p, null), 'unknown');
  assert.equal(phFit({}, 7), 'unknown');
  assert.equal(phFit({ soil: { likes: 'Anything' } }, 7), 'unknown');
});

test('plant notes', () => {
  assert.equal(plantSoilNote(plant('blueberry'), { ph: 7.2 }),
    'Blueberries need acidic soil, pH 4.5 to 5.5. Yours tested 7.2, so grow them in a large pot of acidic mix or a bed you have acidified well ahead.');
  assert.equal(plantSoilNote(plant('blueberry'), { ph: 5 }), null);
  assert.match(plantSoilNote(plant('river-birch'), { ph: 7.8 }), /leaves may turn yellow/);
  assert.match(plantSoilNote(plant('spinach'), { ph: 5.2 }), /ask your soil lab whether to add lime/);
  assert.match(plantSoilNote(plant('lavender'), { drainageTest: 'slow' }), /raised bed or on a low mound/);
  for (const p of [...PLANTS, { id: 'custom-1', name: 'Vine', soil: { ph: [6, 7] } }]) {
    for (const ph of [4, 5, 6, 7, 8, 9]) {
      const note = plantSoilNote(p, { ph, drainageTest: 'slow' });
      if (note) assert.doesNotMatch(note, /undefined|null|NaN|!/);
    }
  }
});

test('pH advice: lime only for acidic soil, and no invented amounts', () => {
  assert.deepEqual([5, 5.8, 6, 6.5, 7, 7.2, 8].map((ph) => ids({ ph })[0]),
    ['ph-low', 'ph-low', 'ph-good', 'ph-good', 'ph-good', 'ph-high', 'ph-high']);
  const text = (t) => soilAdvice(t).map((a) => a.detail).join(' ');
  assert.match(text({ ph: 5.2 }), /Lime raises the pH\. Use the amount on your lab report or the product label/);
  assert.match(text({ ph: 6.5 }), /do not need lime/);
  assert.match(text({ ph: 7.8 }), /Do not add lime/);
  assert.match(text({ ph: 7.8 }), /takes months/);
  assert.match(text({ ph: 7.8, source: 'home' }), /have a lab check/);
  for (const a of soilAdvice({ ph: 5, phosphorus: 'low', potassium: 'low' })) assert.doesNotMatch(a.detail, /pound|ounce|cup/);
});

test('high phosphorus means no advice to add compost', () => {
  for (const texture of ['clay', 'clay-loam', 'sandy-loam', 'sand']) {
    const all = soilAdvice({ texture, organic: 'low', phosphorus: 'high' });
    assert.ok(all.some((a) => a.id === 'phosphorus-high' && /low or zero middle number/.test(a.detail)));
    for (const a of all) assert.doesNotMatch(a.detail, /(Mix in|Add [^.]*) compost/, a.id);
  }
  assert.match(soilAdvice({ organic: 'low' })[0].detail, /2 to 3 inches of compost/);
});

test('clay, drainage and pots', () => {
  assert.match(soilAdvice({ texture: 'clay' })[0].detail, /never sand/);
  assert.deepEqual(ids({ drainageTest: 'slow', texture: 'clay' }), ['drainage-slow', 'texture-clay']);
  assert.deepEqual(ids({ ph: 6.5, texture: 'clay', drainageTest: 'slow' }, { bed: { kind: 'container' } }), ['bagged', 'ph-good']);
});

test('old tests say how old they are', () => {
  const on = (testedOn) => soilAdvice({ ph: 6.5, testedOn }, { today: new Date(2027, 4, 10) }).find((a) => a.id === 'retest');
  assert.equal(on('2024-05-11'), undefined);
  assert.match(on('2024-05-10').detail, /3 years old/);
  assert.match(on('2020-01-01').detail, /7 years old/);
  assert.equal(on(null), undefined);
});

test('the summary line', () => {
  assert.equal(soilSummary({ ph: 7.2, texture: 'clay', drainageTest: 'slow', testedOn: '2027-05-03' }), 'pH 7.2, clay, drains slowly. Tested May 2027.');
  assert.equal(soilSummary({ texture: 'sandy-loam' }), 'Sandy loam.');
});
