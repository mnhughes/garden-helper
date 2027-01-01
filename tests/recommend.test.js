import test from 'node:test';
import assert from 'node:assert/strict';
import {
  YARD, guessSun, scorePlantForBed, suggestPlantsForBed, suggestBedsForPlant,
} from '../js/engine/recommend.js';
import { MIN_SIZE, findSpot, guessArea, hitsBuilding, moveRect, resizeRect } from '../js/views/yard/geometry.js';

const plant = (id, category, sun, drainage, extra = {}) => ({
  id, name: id.charAt(0).toUpperCase() + id.slice(1), category, sun, drainage, water: 'medium', spacingIn: 18,
  container: true, companions: [], avoid: [], family: null, ...extra,
});
const tomato = plant('tomato', 'vegetable', ['full'], 'well', { family: 'nightshade', companions: ['basil'], avoid: ['potato'] });
const potato = plant('potato', 'vegetable', ['full'], 'well', { family: 'nightshade' });
const basil = plant('basil', 'herb', ['full', 'part'], 'well');
const hosta = plant('hosta', 'perennial', ['shade', 'part'], 'average');
const lavender = plant('lavender', 'perennial', ['full'], 'well');
const carrot = plant('carrot', 'vegetable', ['full', 'part'], 'well', { family: 'root' });
const pumpkin = plant('pumpkin', 'vegetable', ['full'], 'well', { container: false, family: 'cucurbit', spacingIn: 60 });
const fern = plant('fern', 'perennial', ['shade', 'part'], 'wet-ok');
const blueberry = plant('blueberry', 'fruit', ['full'], 'well');
const coneflower = plant('coneflower', 'perennial', ['full', 'part'], 'average');
const all = [tomato, potato, basil, hosta, lavender, carrot, pumpkin, fern, blueberry, coneflower];

const bed = (extra = {}) => ({
  id: 'bed-1', name: 'Test bed', area: 'back', kind: 'in-ground', x: 200, y: 205, w: 40, h: 20,
  sun: 'full', drainage: 'average', soil: 'loam', notes: '', ...extra,
});
const score = (p, b, c) => scorePlantForBed(p, b, c).score;
const state = (extra = {}) => ({ myPlants: [], customPlants: [], beds: [], ...extra });

test('tomato: high in a sunny loam bed, low in shade', () => {
  const sunny = scorePlantForBed(tomato, bed(), {});
  assert.ok(sunny.score >= 80, `got ${sunny.score}`);
  assert.ok(sunny.reasons.includes('Gets the full sun tomatoes need.'));
  assert.deepEqual(sunny.warnings, []);
  const shady = scorePlantForBed(tomato, bed({ sun: 'shade' }), {});
  assert.ok(shady.score < 25);
  assert.match(shady.warnings[0], /Tomatoes need full sun, and this bed is in shade/);
});

test('hosta: high in shade, low in full sun', () => {
  assert.ok(score(hosta, bed({ sun: 'shade' })) >= 70);
  assert.ok(score(hosta, bed({ sun: 'full' })) < 45);
});

test('light: first choice beats second choice beats unlisted', () => {
  const inPart = bed({ sun: 'part' });
  assert.ok(score(hosta, bed({ sun: 'shade' })) > score(hosta, inPart));
  assert.ok(score(hosta, inPart) > score(hosta, bed()));
});

test('lavender in wet clay: low, with a drainage warning', () => {
  const r = scorePlantForBed(lavender, bed({ soil: 'clay', drainage: 'wet' }), {});
  assert.ok(r.score < 30);
  assert.ok(r.warnings.some((w) => /Lavender needs soil that drains well/.test(w)));
});

test('clay counts against root crops in the ground but not in a raised bed', () => {
  const ground = scorePlantForBed(carrot, bed({ soil: 'clay' }), {});
  const raised = scorePlantForBed(carrot, bed({ soil: 'clay', kind: 'raised' }), {});
  assert.ok(ground.score <= raised.score - 15);
  assert.ok(ground.warnings.some((w) => /clay/.test(w)));
});

test('soggy soil suits plants that tolerate it', () => {
  const wet = bed({ sun: 'shade', drainage: 'wet' });
  assert.ok(score(fern, wet) > score(fern, bed({ sun: 'shade' })));
  assert.ok(score(fern, wet) > score(hosta, wet));
});

test('pumpkin in a pot is a poor match', () => {
  const r = scorePlantForBed(pumpkin, bed({ kind: 'container', soil: 'raised-mix' }), {});
  assert.ok(r.score < 50);
  assert.ok(r.warnings.some((w) => /too big for a pot/.test(w)));
  assert.ok(score(tomato, bed({ kind: 'container' })) > score(pumpkin, bed({ kind: 'container' })) + 30);
});

test('a bed too small for even one plant is marked down', () => {
  assert.ok(score(pumpkin, bed({ w: 4, h: 4 })) < score(pumpkin, bed()));
});

test('front yard nudges ornamentals up and vegetables down, slightly', () => {
  const front = bed({ area: 'front' });
  const flowers = score(coneflower, front) - score(coneflower, bed());
  const veg = score(tomato, bed()) - score(tomato, front);
  assert.ok(flowers > 0 && flowers <= 6);
  assert.ok(veg > 0 && veg <= 6);
});

test('companions help, plants to avoid hurt, in both directions', () => {
  const alone = score(tomato, bed({ area: 'front' }));
  const withBasil = scorePlantForBed(tomato, bed({ area: 'front' }), { bedPlants: [basil] });
  assert.ok(withBasil.score > alone);
  assert.match(withBasil.reasons[0], /beside the basil/);
  const withPotato = scorePlantForBed(tomato, bed(), { bedPlants: [potato] });
  assert.ok(withPotato.score < score(tomato, bed()));
  assert.ok(withPotato.score >= score(tomato, bed()) - 10, 'a gentle nudge');
  assert.ok(withPotato.warnings.some((w) => /apart from the potatoes/.test(w)));
  const reverse = scorePlantForBed(potato, bed(), { bedPlants: [tomato] });
  assert.ok(reverse.warnings.some((w) => /apart from the tomatoes/.test(w)));
});

test('plants with opposite watering needs are marked down together', () => {
  const thirsty = { ...tomato, water: 'high' };
  const dry = { ...lavender, water: 'low' };
  const r = scorePlantForBed(dry, bed(), { bedPlants: [thirsty] });
  assert.ok(r.score < score(dry, bed()));
  assert.ok(r.warnings.some((w) => /drier soil than the tomatoes/.test(w)));
});

test('mint is steered towards pots', () => {
  const mint = plant('mint', 'herb', ['part', 'full'], 'wet-ok');
  assert.ok(score(mint, bed({ kind: 'container' })) > score(mint, bed()));
  assert.ok(scorePlantForBed(mint, bed(), {}).warnings.some((w) => /spreads/.test(w)));
});

test('null details are neutral, as in the real plant files', () => {
  const nulls = plant('mystery', 'herb', ['full'], 'well', { family: null, companions: null, avoid: null, spacingIn: null, water: null, soil: null, timing: null });
  const r = scorePlantForBed(nulls, bed(), { bedPlants: [tomato], lastYearFamilies: ['nightshade'] });
  assert.ok(r.score >= 65);
  assert.deepEqual(r.warnings, []);
});

test('rosemary does best in a pot here', () => {
  const rosemary = plant('rosemary', 'herb', ['full'], 'well');
  assert.ok(score(rosemary, bed({ kind: 'container', soil: 'raised-mix' })) >= 80);
  assert.ok(scorePlantForBed(rosemary, bed(), {}).warnings.some((w) => /winter/.test(w)));
});

test('crop rotation warning', () => {
  const r = scorePlantForBed(tomato, bed(), { lastYearFamilies: ['nightshade'] });
  assert.ok(r.score < score(tomato, bed()));
  assert.ok(r.warnings.includes('Tomatoes or their relatives grew here last year. Move them if you can to avoid disease.'));
  assert.deepEqual(scorePlantForBed(basil, bed(), { lastYearFamilies: ['nightshade'] }).warnings, []);
});

test('acid lovers get a warning, not a penalty', () => {
  const plain = { ...blueberry, id: 'not-in-library' };
  const r = scorePlantForBed(blueberry, bed(), {});
  assert.equal(r.score, score(plain, bed()));
  assert.ok(r.warnings.some((w) => /acid soil/.test(w)));
});

test('missing details never crash and always give a whole number from 0 to 100', () => {
  const sparse = [{ id: 'mystery', name: 'Mystery', category: 'vegetable' }, { id: 'custom-1', name: 'Aunt May’s beans' }, { id: 'tomato', name: 'Tomato' }];
  const beds = [bed(), { id: 'b' }, bed({ kind: 'container', soil: 'unknown' }), bed({ drainage: 'wet', soil: 'clay', sun: 'shade' })];
  for (const p of [...sparse, ...all]) {
    for (const b of beds) {
      for (const c of [undefined, {}, { bedPlants: all, lastYearFamilies: ['root', 'nightshade'] }]) {
        const r = scorePlantForBed(p, b, c);
        assert.ok(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100);
        for (const line of [...r.reasons, ...r.warnings]) assert.doesNotMatch(line, /undefined|null|NaN/);
      }
    }
  }
});

test('suggestions are sorted, filtered and limited', () => {
  const opts = { plants: all };
  const list = suggestPlantsForBed(bed(), state(), opts);
  assert.ok(list.length > 3);
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].score >= list[i].score);
  assert.ok(list.every((m) => m.score >= 50));
  assert.ok(!list.some((m) => m.plant.id === 'hosta'));
  assert.deepEqual(suggestPlantsForBed(bed(), state(), { ...opts, category: 'herb' }).map((m) => m.plant.id), ['basil']);
  assert.ok(suggestPlantsForBed(bed(), state(), { ...opts, category: ['herb', 'perennial'] }).every((m) => ['herb', 'perennial'].includes(m.plant.category)));
  assert.equal(suggestPlantsForBed(bed(), state(), { ...opts, limit: 2 }).length, 2);
});

test('one category does not crowd out the others', () => {
  const veg = Array.from({ length: 20 }, (_, i) => plant(`veg-${i}`, 'vegetable', ['full'], 'well'));
  const list = suggestPlantsForBed(bed({ drainage: 'well' }), state(), { plants: [...veg, basil, lavender, coneflower], limit: 12 });
  assert.equal(list.length, 12);
  for (const id of ['basil', 'lavender', 'coneflower']) assert.ok(list.some((m) => m.plant.id === id), id);
});

test('suggestions use what is and was in the bed', () => {
  const s = state({ myPlants: [
    { uid: 'a', plantId: 'basil', bedId: 'bed-1', status: 'growing' },
    { uid: 'b', plantId: 'gone-from-library', bedId: 'bed-1', status: 'growing' },
    { uid: 'c', plantId: 'tomato', bedId: 'other', status: 'growing' },
  ] });
  const list = suggestPlantsForBed(bed(), s, { plants: all });
  assert.ok(!list.some((m) => m.plant.id === 'basil'), 'already there');
  assert.match(list.find((m) => m.plant.id === 'tomato').reasons[0], /beside the basil/);
});

test('beds for a plant come best first', () => {
  const beds = [bed({ id: 'shady', sun: 'shade' }), bed({ id: 'sunny' }), bed({ id: 'half', sun: 'part' })];
  const list = suggestBedsForPlant(tomato, state({ beds }));
  assert.deepEqual(list.map((m) => m.bed.id), ['sunny', 'half', 'shady']);
  assert.deepEqual(suggestBedsForPlant(tomato, state()), []);
});

test('guessSun around the house and under trees', () => {
  assert.equal(guessSun(250, 56, 20, 10), 'shade', 'north wall');
  assert.equal(guessSun(290, 202, 40, 20), 'full', 'south of the house');
  assert.equal(guessSun(395, 140, 20, 10), 'part', 'between house and garage');
  assert.equal(guessSun(100, 120, 16, 20), 'part', 'against the west wall');
  assert.equal(guessSun(58, 120, 20, 20), 'full', 'open front lawn');
  assert.equal(guessSun(220, 245, 20, 14), 'shade', 'under the south tree');
  assert.equal(guessSun(40, 230, 20, 20), 'shade', 'under the front tree');
});

test('beds stay on the map and out of buildings', () => {
  const r = { x: 200, y: 205, w: 40, h: 20 };
  for (const [x, y] of [[-50, -50], [900, 900], [200, 180], [120, 130], [450, 100], [405, 170], [380, 190], [0, 100]]) {
    const m = moveRect(r, x, y);
    assert.ok(!hitsBuilding(m), `${x},${y}`);
    assert.ok(m.x >= 14 && m.y >= 0 && m.x + m.w <= YARD.width && m.y + m.h <= YARD.height);
    assert.deepEqual([m.w, m.h], [40, 20]);
  }
  assert.equal(moveRect(r, 200, 190).y, 198, 'rests against the south wall');
  const wide = resizeRect({ x: 60, y: 100, w: 40, h: 20 }, 300, 20);
  assert.equal(wide.x + wide.w, YARD.house.x, 'stops at the house');
  assert.equal(resizeRect(r, 0, 0).w, MIN_SIZE);
});

test('a new bed lands on free ground in view, and its area is guessed', () => {
  for (const x of [0, 120, 238]) {
    const view = { x, y: 0, w: 322, h: 270 };
    const spot = findSpot({ w: 40, h: 20 }, view, []);
    assert.ok(!hitsBuilding(spot) && spot.x >= view.x && spot.x + spot.w <= view.x + view.w);
  }
  assert.equal(guessArea({ x: 60, y: 120, w: 20, h: 20 }), 'front');
  assert.equal(guessArea({ x: 300, y: 204, w: 20, h: 20 }), 'back');
  assert.equal(guessArea({ x: 300, y: 50, w: 20, h: 20 }), 'side');
  assert.equal(guessArea({ x: 400, y: 140, w: 20, h: 20 }), 'back');
});
