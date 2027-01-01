import test from 'node:test';
import assert from 'node:assert/strict';
import {
  YARD, guessSun, scorePlantForBed, suggestPlantsForBed, suggestBedsForPlant,
} from '../js/engine/recommend.js';
import { PLANTS } from '../js/data/plants.js';
import {
  MIN_SIZE, REMOVABLE, findSpot, gripCorner, guessArea, hiddenThings, hitsBuilding, isPortrait, mapToScreen, moveOnScreen, moveRect,
  resizeOnScreen, resizeRect, resizeToCorner, roundRect, screenDeltaToMap, screenSize, screenToMap,
} from '../js/views/yard/geometry.js';
import { isPlanned, soilTips } from '../js/views/yard/words.js';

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

// ---------- Trees ----------

const bigBed = bed({ x: 54, y: 90, w: 60, h: 90 });
const openGround = bed({ x: 66, y: 120, w: 10, h: 10 });
const redMaple = plant('red-maple', 'tree', ['full', 'part'], 'average', { name: 'Red maple', spacingIn: 360, heightIn: [480, 720], container: false });
const appleTree = plant('apple', 'fruit', ['full'], 'well', { name: 'Apple tree', plural: 'apple trees', spacingIn: 180, heightIn: [120, 180], container: false });

test('trees are never for pots or raised beds', () => {
  for (const kind of ['container', 'raised']) {
    for (const t of [redMaple, appleTree, { ...appleTree, container: true }]) {
      const r = scorePlantForBed(t, { ...openGround, kind }, {});
      assert.ok(r.score <= 30, `${t.id} in ${kind}: ${r.score}`);
      assert.match(r.warnings[0], /(Red maples|Apple trees) (need|get)/);
    }
  }
});

test('a small bed can mark the spot for a tree, if it is clear of the buildings', () => {
  assert.ok(score(redMaple, openGround) >= 70, 'front lawn, well away from the house');
  const byWall = scorePlantForBed(redMaple, { ...openGround, x: 250, y: 205 }, {});
  assert.ok(byWall.score < 50);
  assert.equal(byWall.warnings[0], 'This spot is only about 12 feet from the house, which is too close.');
  const byGarage = scorePlantForBed(redMaple, { ...openGround, x: 448, y: 180 }, {});
  assert.match(byGarage.warnings[0], /feet from the garage, which is too close/);
  assert.ok(score(appleTree, { ...openGround, x: 250, y: 205 }) >= 70, 'a smaller tree fits nearer');
  assert.ok(Number.isInteger(score(redMaple, { id: 'b', sun: 'full' })), 'no position');
});

test('trees say how tall they get and how far away to plant them', () => {
  assert.ok(scorePlantForBed(redMaple, openGround, {}).warnings.includes('A red maple grows 40 to 60 feet tall. Plant it at least 20 feet from the house, garage and wires.'));
  assert.ok(scorePlantForBed(appleTree, openGround, {}).warnings.includes('An apple tree grows 10 to 15 feet tall. Plant it at least 8 feet from the house, garage and wires.'));
});

test('every library tree has a fair spot in this yard, and beds for it come best first', () => {
  const beds = [openGround, bed({ id: 'pots', kind: 'container' }), bed({ id: 'wall', x: 250, y: 200, w: 20, h: 8 })]
    .map((b, i) => ({ ...b, id: ['lawn', 'pots', 'wall'][i] }));
  const trees = PLANTS.filter((p) => p.sun && (p.category === 'tree' || ['apple', 'peach', 'cherry', 'pear'].includes(p.id)));
  for (const t of trees) {
    const list = suggestBedsForPlant(t, state({ beds }));
    assert.equal(list.at(-1).bed.id, 'pots', t.id);
    assert.equal(list[0].bed.id, 'lawn', t.id);
    if (t.sun.includes('full')) assert.ok(list[0].score >= 50, `${t.id}: ${list[0].score}`);
  }
});

test('trees do not crowd ordinary beds', () => {
  const trees = Array.from({ length: 10 }, (_, i) => ({ ...redMaple, id: `tree-${i}`, spacingIn: 120 }));
  const plants = [...trees, appleTree, ...all];
  const isOne = (m) => m.plant.category === 'tree' || m.plant.id === 'apple';
  assert.equal(suggestPlantsForBed(bed(), state(), { plants }).filter(isOne).length, 0);
  assert.equal(suggestPlantsForBed(openGround, state(), { plants, category: 'tree' }).length, 10, 'but she can ask for them');
  const roomy = suggestPlantsForBed(bigBed, state(), { plants }).filter(isOne);
  assert.ok(roomy.length > 0 && roomy.length <= 2);
  assert.ok(suggestPlantsForBed(bigBed, state(), { plants, category: ['shrub', 'tree'] }).length >= 8, 'asked for, so all shown');
});

test('a mixed bed still draws on many categories', () => {
  const cats = ['vegetable', 'herb', 'fruit', 'annual', 'perennial', 'bulb', 'shrub', 'tree'];
  const plants = cats.flatMap((c) => Array.from({ length: 8 }, (_, i) => plant(`${c}-${i}`, c, ['full'], 'average', { spacingIn: c === 'tree' ? 180 : 18 })));
  const list = suggestPlantsForBed(bigBed, state(), { plants });
  assert.equal(list.length, 12);
  const counts = {};
  for (const m of list) counts[m.plant.category] = (counts[m.plant.category] || 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) <= 4);
  assert.ok(Object.keys(counts).length >= 3);
});

test('plants whose details have not arrived are not suggested', () => {
  const bare = [{ id: 'oak', name: 'Oak', category: 'tree' }, { id: 'okra', name: 'Okra', category: 'vegetable' }];
  assert.deepEqual(suggestPlantsForBed(bigBed, state(), { plants: bare }), []);
  for (const p of bare) assert.ok(Number.isInteger(score(p, bigBed)));
});

test('sentences use the library’s plural when there is one', () => {
  const said = (p) => scorePlantForBed(p, bed(), {}).reasons.join(' ');
  assert.match(said(plant('swiss-chard', 'vegetable', ['full'], 'average', { name: 'Swiss chard', plural: 'Swiss chard' })), /full sun Swiss chard needs/);
  assert.match(said(plant('coleus', 'annual', ['full'], 'average', { plural: 'coleus' })), /full sun coleus needs/);
  assert.match(said(appleTree), /full sun apple trees need/);
  assert.match(said(plant('brussels-sprouts', 'vegetable', ['full'], 'average', { name: 'Brussels sprouts', plural: 'Brussels sprouts' })), /full sun Brussels sprouts need\./);
});

// ---------- Her own plants ----------

test('custom plants use the extra details when she gives them', () => {
  const basic = { id: 'custom-1', name: 'Aunt May’s vine', category: 'perennial', sun: ['full'], water: 'medium', notes: '' };
  const wet = bed({ drainage: 'wet' });
  assert.ok(score({ ...basic, drainage: 'well' }, wet) < score(basic, wet));
  assert.ok(score({ ...basic, drainage: 'wet-ok' }, wet) > score(basic, wet));
  const pot = bed({ kind: 'container', soil: 'raised-mix' });
  assert.ok(score({ ...basic, container: true }, pot) > score(basic, pot));
  assert.ok(score({ ...basic, container: false }, pot) < 50);
  assert.ok(score({ ...basic, heightIn: [120, 180] }, pot) < 50);
  const crowded = scorePlantForBed({ ...basic, spacingIn: 120 }, bed({ w: 6, h: 6 }), {});
  assert.ok(crowded.warnings.includes('This plant needs more room than this bed has.'));
  const tree = { ...basic, category: 'tree', spacingIn: 240, heightIn: [360, 480], frost: 'hardy', lifecycle: 'perennial', soil: { likes: 'Anything' } };
  assert.ok(scorePlantForBed(tree, bigBed, {}).warnings.includes('This plant grows 30 to 40 feet tall. Plant it at least 10 feet from the house, garage and wires.'));
  const beds = [bed({ id: 'wall', y: 200, w: 8, h: 6 }), { ...openGround, id: 'lawn' }];
  assert.deepEqual(suggestBedsForPlant(tree, state({ beds })).map((m) => m.bed.id), ['lawn', 'wall']);
});

// ---------- Turning the map ----------

test('turned map: street at the bottom, south on the right, and back again', () => {
  assert.ok(isPortrait(358) && !isPortrait(648));
  assert.deepEqual(screenSize(true), { w: 270, h: 560 });
  const { street, garage, house } = YARD;
  assert.equal(mapToScreen(street, true).y + mapToScreen(street, true).h, 560, 'street at the bottom');
  assert.ok(mapToScreen(garage, true).y < mapToScreen(house, true).y, 'garage above the house');
  const onScreen = mapToScreen(house, true);
  assert.ok(mapToScreen({ x: 250, y: 205, w: 40, h: 20 }, true).x >= onScreen.x + onScreen.w, 'south strip to the right');
  assert.ok(mapToScreen({ x: 250, y: 50, w: 40, h: 20 }, true).x < onScreen.x, 'north side to the left');
  for (const portrait of [true, false]) {
    for (const r of [{ x: 200, y: 205, w: 40, h: 20 }, { x: 33, y: 7, w: 0, h: 0 }]) {
      assert.deepEqual(screenToMap(mapToScreen(r, portrait), portrait), r);
    }
  }
  assert.deepEqual(screenDeltaToMap(0, -4, true), { dx: 4, dy: 0 }, 'up is east');
  assert.deepEqual(screenDeltaToMap(4, 0, true), { dx: 0, dy: 4 }, 'right is south');
});

test('moving and resizing follow the screen in both orientations', () => {
  const r = { x: 60, y: 100, w: 20, h: 30 };
  for (const portrait of [true, false]) {
    const before = mapToScreen(r, portrait);
    const moved = mapToScreen(moveOnScreen(r, 4, -8, portrait), portrait);
    assert.deepEqual(moved, { ...before, x: before.x + 4, y: before.y - 8 });
    const sized = resizeOnScreen(r, 4, 8, portrait);
    assert.deepEqual(mapToScreen(sized, portrait), { ...before, w: before.w + 4, h: before.h + 8 }, 'top left stays put');
    assert.deepEqual(resizeToCorner(r, gripCorner(sized, portrait), portrait), sized);
  }
  // Turned, a bed behind the house grows down and stops at the wall.
  const back = resizeOnScreen({ x: 400, y: 145, w: 10, h: 10 }, 0, 100, true);
  assert.equal(back.x, YARD.house.x + YARD.house.w);
  assert.equal(back.x + back.w, 410);
  assert.ok(resizeOnScreen(r, 0, 500, true).x >= YARD.street.w, 'not into the road');
  assert.deepEqual(roundRect({ x: 386, y: 10.4, w: 20.6, h: 9.9 }), { x: 386, y: 10, w: 21, h: 10 });
});

test('beds can go anywhere on open ground, including the patio', () => {
  const spots = [[60, 100], [20, 20], [250, 50], [250, 205], [400, 140], [364, 100], [362, 90], [480, 200], [392, 105]];
  for (const [x, y] of spots) {
    const m = moveRect({ x: 20, y: 20, w: 16, h: 12 }, x, y);
    assert.deepEqual([m.x, m.y], [x, y]);
  }
  assert.ok(hitsBuilding({ x: 340, y: 100, w: 16, h: 12 }), 'but not indoors');
  assert.equal(guessSun(364, 100, 16, 12), 'part', 'morning sun on the patio');
  assert.equal(guessArea({ x: 364, y: 100, w: 16, h: 12 }), 'back');
});

// ---------- Planned beds ----------

test('a bed counts as already there unless it is marked planned', () => {
  assert.equal(isPlanned(bed()), false);
  assert.equal(isPlanned(bed({ status: 'existing' })), false);
  assert.equal(isPlanned(bed({ status: 'planned' })), true);
  assert.deepEqual(scorePlantForBed(tomato, bed({ status: 'planned' })), scorePlantForBed(tomato, bed()));
  for (const kind of ['in-ground', 'raised', 'container']) {
    assert.match(soilTips(bed({ kind, status: 'planned' }))[0], /^Before you plant/);
    assert.doesNotMatch(soilTips(bed({ kind }))[0], /^Before you plant/);
  }
});

// ---------- Things taken off the map ----------

test('the small building stops blocking beds once it is off the map', () => {
  const { outbuilding } = YARD;
  const r = { x: 300, y: 205, w: 20, h: 16 };
  const spot = { ...r, x: outbuilding.x + 4, y: outbuilding.y + 6 };
  assert.ok(hitsBuilding(spot));
  assert.notDeepEqual(moveRect(r, spot.x, spot.y), spot);
  assert.ok(!hitsBuilding(spot, ['outbuilding']));
  assert.deepEqual(moveRect(r, spot.x, spot.y, ['outbuilding']), spot);
  const beside = { x: 390, y: 180, w: 10, h: 10 };
  assert.equal(resizeOnScreen(beside, 20, 0, false).w, 20, 'stops at its wall');
  assert.equal(resizeOnScreen(beside, 20, 0, false, ['outbuilding']).w, 30);
  assert.ok(hitsBuilding({ ...r, x: 200, y: 100 }, ['outbuilding', 'tree-1']), 'the house always blocks');
});

test('a tree off the map casts no shade', () => {
  YARD.trees.forEach((t, i) => {
    assert.equal(guessSun(t.cx, t.cy), 'shade');
    assert.equal(guessSun(t.cx, t.cy, 0, 0, ['outbuilding', 'nonsense']), 'shade');
    if ([3, 4, 7].includes(i)) assert.equal(guessSun(t.cx, t.cy, 0, 0, [`tree-${i}`]), 'full', `tree-${i}`);
  });
  assert.equal(guessSun(250, 56, 20, 10, REMOVABLE.map((t) => t.id)), 'shade', 'the house still does');
});

test('everything removable has its own id, and old saves hide nothing', () => {
  assert.deepEqual(REMOVABLE.map((t) => t.id), ['outbuilding', ...YARD.trees.map((_, i) => `tree-${i}`)]);
  assert.deepEqual(hiddenThings({ settings: {} }), []);
  assert.deepEqual(hiddenThings({ settings: { yardHidden: ['tree-1'] } }), ['tree-1']);
});

// ---------- Soil tests ----------

test('a soil test changes what suits a bed', () => {
  const suits = (id, soilTest) => suggestBedsForPlant(PLANTS.find((p) => p.id === id), state({ beds: [bed({ soil: 'unknown' })], soilTest }))[0];
  const none = suits('blueberry', null);
  assert.ok(none.warnings.some((w) => /Test it first/.test(w)));
  const alkaline = suits('blueberry', { ph: 7.4 });
  assert.equal(alkaline.warnings[0], 'Your soil pH of 7.4 is higher than blueberries like. Grow them in a pot of acidic mix instead.');
  assert.ok(alkaline.score < 50 && alkaline.score < none.score);
  const acidic = suits('blueberry', { ph: 5 });
  assert.ok(acidic.score > none.score);
  assert.ok(!acidic.warnings.some((w) => /pH|acid/.test(w)));
  assert.equal(acidic.reasons[0], 'Your soil pH of 5.0 suits blueberries.');
  assert.ok(suits('lavender', { ph: 7.4 }).score > suits('lavender', { ph: 5.5 }).score);
  assert.ok(suits('red-maple', { ph: 7.6 }).warnings.some((w) => /higher than red maples like/.test(w)));
  assert.ok(suits('tomato', { ph: 7.2 }).score >= suits('tomato', null).score - 10, 'a small miss is a small penalty');
});

test('the yard test stays out of pots, and a bed’s own test wins', () => {
  const blueberryIn = (b) => suggestBedsForPlant(PLANTS.find((p) => p.id === 'blueberry'), state({ beds: [b], soilTest: { ph: 7.4 } }))[0];
  assert.ok(!blueberryIn(bed({ kind: 'container', soil: 'raised-mix' })).warnings.some((w) => /7\.4/.test(w)));
  assert.ok(!blueberryIn(bed({ soilTest: { ph: 5 } })).warnings.some((w) => /pH/.test(w)));
  const carrots = (soilTest, soil) => suggestBedsForPlant(PLANTS.find((p) => p.id === 'carrot'), state({ beds: [bed({ soil })], soilTest }))[0].score;
  assert.ok(carrots({ texture: 'clay' }, 'unknown') < carrots(null, 'unknown'), 'fills in a blank');
  assert.equal(carrots({ texture: 'clay' }, 'loam'), carrots(null, 'loam'), 'her own answer stands');
});
