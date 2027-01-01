import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avoids, clashesWith, clashPairs, clashSentence } from '../js/engine/companions.js';
import { getPlant } from '../js/data/plants.js';

const state = (myPlants) => ({ myPlants, customPlants: [{ id: 'custom-fig', name: 'Fig', category: 'fruit' }] });
const entry = (uid, plantId, bedId, status = 'growing') => ({ uid, plantId, bedId, status, customName: null });

test('avoid lists are read both ways', () => {
  const tomato = getPlant('tomato');
  const potato = getPlant('potato');
  assert.ok(tomato.avoid.includes('potato'));
  assert.equal(avoids(tomato, potato), true);
  assert.equal(avoids(potato, tomato), true);
  assert.equal(avoids(tomato, tomato), false);
  assert.equal(avoids(tomato, getPlant('basil')), false);
});

test('clashesWith finds bad partners already in the bed, one row per kind', () => {
  const s = state([entry('a', 'potato', 'bed-1'), entry('b', 'potato', 'bed-1'), entry('c', 'basil', 'bed-1'), entry('d', 'potato', 'bed-2')]);
  const found = clashesWith('tomato', 'bed-1', s);
  assert.equal(found.length, 1);
  assert.equal(found[0].plantId, 'potato');
  assert.deepEqual(found[0].uids, ['a', 'b']);
  assert.deepEqual(clashesWith('tomato', null, s), []);
  assert.deepEqual(clashesWith('basil', 'bed-1', s), []);
});

test('finished plants, the plant itself and custom plants do not clash', () => {
  const s = state([entry('a', 'potato', 'bed-1', 'done'), entry('t', 'tomato', 'bed-1'), entry('f', 'custom-fig', 'bed-1')]);
  assert.deepEqual(clashesWith('tomato', 'bed-1', s, { exceptUid: 't' }), []);
  assert.deepEqual(clashesWith('custom-fig', 'bed-1', s), []);
});

test('clashPairs lists each pair once', () => {
  const s = state([entry('a', 'potato', 'bed-1'), entry('t', 'tomato', 'bed-1'), entry('t2', 'tomato', 'bed-1'), entry('c', 'basil', 'bed-1')]);
  const pairs = clashPairs('bed-1', s);
  assert.equal(pairs.length, 1);
  assert.deepEqual([pairs[0].a.plantId, pairs[0].b.plantId].sort(), ['potato', 'tomato']);
  assert.deepEqual(clashPairs('bed-2', s), []);
});

test('clashSentence reads naturally', () => {
  assert.match(clashSentence('Tomato', [{ name: 'Potato' }, { name: 'Sweet corn' }]), /^Tomato and potato and sweet corn are not good neighbors\./);
  assert.equal(clashSentence('Tomato', []), '');
});
