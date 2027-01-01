import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupIsDue, daysSinceBackup } from '../js/backup.js';

const state = (lastBackupAt, plants = 1) => ({ settings: { lastBackupAt }, myPlants: Array(plants).fill({}), beds: [], journal: [] });
const now = new Date('2027-06-30T12:00:00Z');

test('an empty garden never needs a backup', () => {
  assert.equal(backupIsDue(state(null, 0), now), false);
});

test('a garden with no backup, or an old one, is due', () => {
  assert.equal(backupIsDue(state(null), now), true);
  assert.equal(backupIsDue(state('2027-05-20T12:00:00Z'), now), true);
  assert.equal(backupIsDue(state('2027-06-20T12:00:00Z'), now), false);
  assert.equal(daysSinceBackup(state('2027-06-20T12:00:00Z'), now), 10);
  assert.equal(daysSinceBackup(state(null), now), null);
});
