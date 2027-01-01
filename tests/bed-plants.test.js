import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eachPlantInBed, gridIn, plantsInBed, showsEachPlant } from '../js/bed-plants.js';

const state = (iconPerPlant) => ({
  settings: iconPerPlant === undefined ? {} : { iconPerPlant },
  customPlants: [],
  myPlants: [
    { uid: 'a', plantId: 'tomato', bedId: 'b1', status: 'growing', qty: 3 },
    { uid: 'b', plantId: 'basil', bedId: 'b1', status: 'planned', qty: 2 },
    { uid: 'c', plantId: 'tomato', bedId: 'b1', status: 'planned', qty: 1 },
    { uid: 'd', plantId: 'kale', bedId: 'b1', status: 'done', qty: 5 },
    { uid: 'e', plantId: 'rose', bedId: 'b2', status: 'growing' },
  ],
});

test('a picture for every plant is the default, with kinds kept together', () => {
  assert.equal(showsEachPlant(state()), true);
  assert.deepEqual(eachPlantInBed(state(), 'b1').map((p) => p.id), ['tomato', 'tomato', 'tomato', 'tomato', 'basil', 'basil']);
  assert.deepEqual(eachPlantInBed(state(), 'b2').map((p) => p.id), ['rose']);
});

test('switched off, a bed shows one of each kind', () => {
  assert.deepEqual(eachPlantInBed(state(false), 'b1').map((p) => p.id), ['tomato', 'basil']);
  assert.deepEqual(plantsInBed(state(), 'b1').map((p) => p.id), ['tomato', 'basil']);
});

test('gridIn keeps every picture inside the box and shrinks them to fit', () => {
  for (const [n, w, h] of [[1, 30, 14], [3, 30, 14], [6, 30, 14], [6, 14, 30], [12, 40, 20], [40, 30, 14]]) {
    const { size, spots } = gridIn(n, w, h);
    assert.ok(spots.length <= n && spots.length >= 1);
    for (const { cx, cy } of spots) {
      assert.ok(cx - size / 2 >= -0.01 && cx + size / 2 <= w + 0.01, `x fits for ${n} in ${w}x${h}`);
      assert.ok(cy - size / 2 >= -0.01 && cy + size / 2 <= h + 0.01, `y fits for ${n} in ${w}x${h}`);
    }
  }
  assert.equal(gridIn(6, 30, 14).spots.length, 6);
  assert.equal(gridIn(0, 30, 14).spots.length, 0);
});
