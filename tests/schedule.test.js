import test from 'node:test';
import assert from 'node:assert/strict';
import {
  frostDates, tasksBetween, weekPlan, generalTasksBetween, plantingCalendar, isoDate, addDays, GENERAL_PLANTS,
  advanceStage, undoStage, dueStatus, upNext, bedsUpNext,
} from '../js/engine/schedule.js';
import { PARTS, QUICK_TIMES, partsWindow, quickWindow, readTiming, toTiming } from '../js/views/plants/planting.js';
import { getPlant, resolvePlant } from '../js/data/plants.js';
import { SEASONAL } from '../js/data/seasonal.js';
import { CATEGORIES, PLANT_INDEX } from '../js/data/plant-index.js';

const D = (text) => { const [y, m, d] = text.split('-').map(Number); return new Date(y, m - 1, d); };
const year = (y) => ({ start: D(`${y}-01-01`), end: D(`${y}-12-31`) });
const window = (t) => [isoDate(t.start), isoDate(t.end)];

const FIXTURES = {
  tomato: {
    id: 'tomato', name: 'Tomato', category: 'vegetable', lifecycle: 'annual', frost: 'tender', spacingIn: 24,
    soil: { likes: 'Rich, loose soil.' },
    timing: { startIndoors: [-8, -6], transplant: [1, 3], daysToHarvest: [60, 85] },
    care: [
      { id: 'stake', title: 'Stake your tomatoes', detail: 'While they are small.', type: 'support', when: { rel: 'lastFrost', weeks: [2, 4] } },
      { id: 'water', title: 'Water your tomatoes', detail: 'Deeply.', type: 'water', when: { months: [3, 4, 5, 6, 7, 8], every: 'week' } },
      { id: 'feed', title: 'Feed your tomatoes', detail: 'Lightly.', type: 'feed', when: { months: [6, 7], every: '2weeks' } },
    ],
    pests: [
      { name: 'Tomato hornworm', months: [7, 8], signs: 'Chewed leaves.', action: 'Pick them off.' },
      { name: 'Japanese beetles', months: [7], signs: 'Lacy leaves.', action: 'Drop them in soapy water.' },
    ],
  },
  lettuce: {
    id: 'lettuce', name: 'Lettuce', category: 'vegetable', lifecycle: 'annual', frost: 'half-hardy', spacingIn: 8,
    timing: { startIndoors: [-8, -6], directSow: [-4, 2], fallSow: [-10, -8] },
  },
  garlic: {
    id: 'garlic', name: 'Garlic', category: 'vegetable', lifecycle: 'annual', frost: 'hardy', spacingIn: 6,
    timing: { fallPlant: [-2, 2], daysToHarvest: [240, 270] },
    care: [{ id: 'scapes', title: 'Cut the garlic scapes', type: 'harvest', when: { months: [6], every: 'once' } }],
  },
  hosta: {
    id: 'hosta', name: 'Hosta', category: 'perennial', lifecycle: 'perennial', frost: 'hardy', spacingIn: 24,
    timing: { transplant: [-2, 4], fallPlant: [-6, -2] },
    care: [
      { id: 'divide', title: 'Divide crowded hostas', type: 'divide', when: { months: [4], every: 'once' } },
      { id: 'mulch', title: 'Mulch around hostas', type: 'mulch', when: { months: [5, 6], every: 'month' } },
      { id: 'winter', title: 'Check the mulch', type: 'mulch', when: { months: [1, 2, 12], every: 'once' } },
    ],
  },
  tulip: {
    id: 'tulip', name: 'Tulip', category: 'bulb', lifecycle: 'perennial', frost: 'hardy', spacingIn: 5,
    timing: { fallPlant: [-1, 4] },
    care: [{ id: 'leaves', title: 'Leave the tulip leaves alone', type: 'cleanup', when: { months: [5], every: 'once' } }],
  },
  bare: { id: 'bare', name: 'Bare', category: 'vegetable' }, // in the index, details not written yet
};
const lookup = (id, custom = []) => FIXTURES[id] || custom.find((p) => p.id === id);

const SEASONAL_FIXTURE = [
  { id: 'compost', title: 'Add compost', detail: '', type: 'soil', priority: 2, when: { rel: 'lastFrost', weeks: [-1, 1] } },
  { id: 'veg-only', title: 'Rotate crops', detail: '', type: 'plan', priority: 3, when: { months: [3], every: 'once' }, categories: ['vegetable'] },
  { id: 'bulbs', title: 'Plant spring bulbs', detail: '', type: 'plant', priority: 2, when: { rel: 'firstFrost', weeks: [0, 2] } },
];

let n = 0;
const entry = (plantId, extra = {}) => ({
  uid: `mp-${plantId}-${n += 1}`, plantId, bedId: null, status: 'planned', plantedOn: null, qty: 1, notes: '', addedOn: '2026-01-01', ...extra,
});
const stateWith = (...myPlants) => ({ settings: {}, myPlants, customPlants: [], tasks: { done: {}, snoozed: {} } });
const tasks = (state, range = year(2026), extra = {}) => tasksBetween({ ...range, state, includeSeasonal: false, lookup, seasonal: SEASONAL_FIXTURE, ...extra });
const jobs = (list, jobId) => list.filter((t) => t.key.split(':')[1] === jobId);
const plan = (date, state, seasonal = []) => weekPlan(D(date), state, { lookup, seasonal });
/** A state whose only tasks are the given seasonal jobs. */
const seasonalPlan = (date, job, saved = {}) => plan(date, { ...stateWith(), tasks: { done: {}, snoozed: {}, ...saved } },
  [{ id: 'job', title: 'Job', detail: '', type: 'plan', priority: 2, ...job }]);

test('frost dates use the defaults, and overrides from settings', () => {
  assert.equal(isoDate(frostDates(2026).lastFrost), '2026-04-18');
  assert.equal(isoDate(frostDates(2026).firstFrost), '2026-10-15');
  const custom = frostDates(2027, { lastFrost: '05-01', firstFrost: null });
  assert.equal(isoDate(custom.lastFrost), '2027-05-01');
  assert.equal(isoDate(custom.firstFrost), '2027-10-15');
  assert.equal(isoDate(frostDates(2026, { lastFrost: 'soon' }).lastFrost), '2026-04-18');
});

test('a changed last frost date moves planting tasks', () => {
  const state = stateWith(entry('tomato'));
  state.settings.lastFrost = '05-01';
  assert.deepEqual(window(jobs(tasks(state), 'transplant')[0]), ['2026-05-08', '2026-05-22']);
});

test('relative windows follow the last and first frost', () => {
  const list = tasks(stateWith(entry('tomato'), entry('lettuce')));
  assert.deepEqual(window(jobs(list, 'start-indoors')[0]), ['2026-02-21', '2026-03-07']);
  assert.deepEqual(window(jobs(list, 'transplant')[0]), ['2026-04-25', '2026-05-09']);
  assert.deepEqual(window(jobs(list, 'stake')[0]), ['2026-05-02', '2026-05-16']);
  assert.deepEqual(window(jobs(list, 'fall-sow')[0]), ['2026-08-06', '2026-08-20']);
});

test('planned plants with both choices get indoor and outdoor sowing', () => {
  const list = tasks(stateWith(entry('lettuce')));
  assert.equal(jobs(list, 'start-indoors')[0].title, 'Start lettuce seeds indoors');
  assert.match(jobs(list, 'start-indoors')[0].detail, /Or skip this and sow seeds outside March 21 to May 2\./);
  assert.equal(jobs(list, 'direct-sow')[0].title, 'Sow lettuce seeds outside');
  assert.ok(list.every((t) => t.priority === 1));
});

test('weekly jobs stay inside their months, once per week', () => {
  const list = jobs(tasks(stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-05-02' }))), 'water');
  assert.ok(list.length >= 16 && list.length <= 18, `got ${list.length}`);
  for (const [i, t] of list.entries()) {
    assert.ok(t.start >= addDays(D('2026-05-02'), -6) && t.end <= D('2026-08-31'));
    if (i) assert.ok(t.start > list[i - 1].end, 'windows do not overlap');
  }
});

test('fortnightly, monthly and once jobs', () => {
  const list = tasks(stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-05-02' }), entry('hosta', { status: 'growing' })));
  const feed = jobs(list, 'feed');
  assert.ok(feed.length === 4 || feed.length === 5);
  assert.equal(addDays(feed[1].start, -14).getTime(), addDays(feed[2].start, -28).getTime());
  assert.deepEqual(jobs(list, 'mulch').map((t) => t.start.getMonth() + 1), [5, 6]);
  assert.equal(jobs(list, 'divide').length, 1);
  assert.ok(jobs(list, 'divide')[0].start >= D('2026-04-01') && jobs(list, 'divide')[0].end <= D('2026-04-11'));
});

test('once over New Year begins at the start of the run, not in January', () => {
  const list = jobs(tasks(stateWith(entry('hosta', { status: 'growing' }))), 'winter');
  assert.deepEqual(list.map((t) => t.start.getMonth() + 1), [12]);
});

test('a once job moves to planting week when the plant goes in late but still in season', () => {
  const plants = { bean: { id: 'bean', name: 'Bean', category: 'vegetable', lifecycle: 'annual', timing: { directSow: [1, 8] }, care: [{ id: 'mulch', title: 'Mulch', type: 'mulch', when: { months: [5, 6], every: 'once' } }] } };
  const state = stateWith(entry('bean', { status: 'growing', plantedOn: '2026-05-20' }));
  assert.deepEqual(jobs(tasks(state, year(2026), { lookup: (id) => plants[id] }), 'mulch').map(window), [['2026-05-20', '2026-05-26']]);
});

test('keys are unique, stable, and built from uid, job and start date', () => {
  const state = stateWith(entry('tomato'), entry('tomato', { status: 'growing', plantedOn: '2026-05-02' }), entry('hosta', { status: 'growing' }), entry('garlic'));
  const all = tasks(state, year(2026), { includeSeasonal: true });
  assert.equal(new Set(all.map((t) => t.key)).size, all.length);
  assert.deepEqual(tasks(state, year(2026), { includeSeasonal: true }).map((t) => t.key), all.map((t) => t.key));
  assert.ok(all.some((t) => t.key === `${state.myPlants[0].uid}:transplant:2026-04-25`));
  assert.ok(all.some((t) => t.key === 'general:compost:2026-04-11'));
  // The same task seen through a narrower range has the same key.
  const may = tasks(state, { start: D('2026-05-03'), end: D('2026-05-09') });
  const keys = new Set(all.map((t) => t.key));
  assert.ok(may.length && may.every((t) => keys.has(t.key)));
});

test('dates hold at local midnight across daylight-saving changes', () => {
  for (const t of tasks(stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-03-01' }), entry('lettuce'), entry('tulip')))) {
    assert.equal(t.start.getHours() + t.end.getHours(), 0);
  }
});

test('done and snoozed flags come from saved data', () => {
  const state = stateWith(entry('tomato'));
  const { uid } = state.myPlants[0];
  state.tasks.done[`${uid}:start-indoors:2026-02-21`] = '2026-02-25';
  state.tasks.snoozed[`${uid}:transplant:2026-04-25`] = '2026-05-01';
  const list = tasks(state);
  assert.equal(jobs(list, 'start-indoors')[0].done, true);
  assert.equal(jobs(list, 'transplant')[0].done, false);
  assert.equal(jobs(list, 'transplant')[0].snoozedUntil, '2026-05-01');
});

test('planned annuals get no care until planting time', () => {
  const water = jobs(tasks(stateWith(entry('tomato'))), 'water');
  assert.ok(water.length > 10);
  assert.ok(water[0].start >= D('2026-04-11'));
  assert.equal(jobs(tasks(stateWith(entry('tomato'))), 'check-pests').length, 0);
});

test('a growing annual gets care and harvest but no planting this season', () => {
  const list = tasks(stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-05-10' })));
  assert.ok(!list.some((t) => ['sow', 'sow-indoors', 'plant'].includes(t.type)));
  const [harvest] = jobs(list, 'check-harvest');
  assert.deepEqual(window(harvest), ['2026-07-09', '2026-08-17']);
  assert.equal(harvest.type, 'harvest');
});

test('last year\'s annual is offered again the next spring', () => {
  const list = tasks(stateWith(entry('tomato', { status: 'growing', plantedOn: '2025-05-10', addedOn: '2025-05-10' })));
  assert.equal(jobs(list, 'transplant').length, 1);
  assert.ok(jobs(list, 'water')[0].start >= D('2026-04-11'));
});

test('a fall planting counts as this season until the following summer', () => {
  const state = stateWith(entry('garlic', { status: 'growing', plantedOn: '2025-10-12', addedOn: '2025-10-01' }));
  assert.equal(jobs(tasks(state, { start: D('2025-10-01'), end: D('2026-08-31') }), 'fall-plant').length, 0);
  assert.equal(jobs(tasks(state), 'scapes').length, 1);
  assert.equal(jobs(tasks(state), 'fall-plant').length, 1); // next crop, October 2026
});

test('growing perennials and bulbs are never planted again; planned ones are', () => {
  const growing = tasks(stateWith(entry('hosta', { status: 'growing' }), entry('tulip', { status: 'growing', plantedOn: '2023-10-20', addedOn: '2023-10-20' })));
  assert.ok(!growing.some((t) => t.type === 'plant'));
  assert.ok(jobs(growing, 'divide').length && jobs(growing, 'leaves').length);
  const planned = tasks(stateWith(entry('hosta'), entry('tulip')));
  assert.equal(jobs(planned, 'fall-plant').length, 2);
  assert.ok(planned.some((t) => t.title === 'Plant tulip bulbs'));
  assert.equal(jobs(planned, 'leaves').length, 0, 'nothing in the ground to look after yet');
});

test('winter care that starts in the fall carries on past New Year for an annual', () => {
  const pot = { id: 'pot', name: 'Rosemary', category: 'herb', lifecycle: 'annual', timing: { transplant: [2, 5] }, care: [{ id: 'winter', title: 'Check', type: 'water', when: { months: [11, 12, 1, 2, 3], every: 'month' } }] };
  const list = tasks(stateWith(entry('pot', { status: 'growing', plantedOn: '2026-05-10' })), { start: D('2026-01-01'), end: D('2027-10-31') }, { lookup: () => pot });
  assert.deepEqual(jobs(list, 'winter').map((t) => isoDate(t.start).slice(0, 7)), ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
});

test('ticking off one way of planting removes the alternatives, but not the next step', () => {
  const kale = { id: 'kale', name: 'Kale', category: 'vegetable', lifecycle: 'annual', timing: { startIndoors: [-8, -6], directSow: [-4, -1], transplant: [-3, -2], fallSow: [-12, -9], fallPlant: null, daysToHarvest: null, bloomMonths: null } };
  const left = (jobId, date) => {
    const state = stateWith(entry('kale'));
    if (jobId) state.tasks.done[`${state.myPlants[0].uid}:${jobId}:${date}`] = date;
    return tasks(state, year(2026), { lookup: () => kale }).filter((t) => !t.done).map((t) => t.key.split(':')[1]);
  };
  assert.deepEqual(left(), ['start-indoors', 'direct-sow', 'transplant', 'fall-sow']);
  assert.deepEqual(left('start-indoors', '2026-02-21'), ['transplant', 'fall-sow']);
  assert.deepEqual(left('direct-sow', '2026-03-21'), ['fall-sow']);
  assert.deepEqual(left('transplant', '2026-03-28'), ['fall-sow']);
});

test('a perennial ticked off in spring is not offered again in fall or next year', () => {
  const state = stateWith(entry('hosta'));
  state.tasks.done[`${state.myPlants[0].uid}:transplant:2026-04-04`] = '2026-04-10';
  const list = tasks(state, { start: D('2026-01-01'), end: D('2027-12-31') });
  assert.deepEqual(list.filter((t) => t.type === 'plant').map((t) => t.done), [true]);
});

test('no harvest countdown for crops that take most of a year', () => {
  const list = tasks(stateWith(entry('garlic', { status: 'growing', plantedOn: '2025-10-12', addedOn: '2025-10-12' })));
  assert.equal(jobs(list, 'check-harvest').length, 0);
});

test('planting titles name what goes in the ground; fall broccoli starts in pots', () => {
  const one = (id, timing) => {
    const plant = { id, name: id[0].toUpperCase() + id.slice(1), category: 'vegetable', lifecycle: 'annual', frost: 'half-hardy', timing };
    return tasks(stateWith(entry(id)), year(2026), { lookup: () => plant })[0];
  };
  assert.equal(one('potato', { transplant: [-3, 0] }).title, 'Plant seed potatoes outside');
  assert.equal(one('onion', { transplant: [-4, -1] }).title, 'Plant onion sets outside');
  const broccoli = one('broccoli', { fallSow: [-15, -13] });
  assert.equal(broccoli.title, 'Sow a fall crop of broccoli');
  assert.match(broccoli.detail, /in pots/);
});

test('replanting follows lifecycle, not category', () => {
  const plants = {
    dahlia: { id: 'dahlia', name: 'Dahlia', category: 'bulb', lifecycle: 'annual', frost: 'tender', timing: { transplant: [2, 6] }, care: [{ id: 'stored', title: 'Check stored tubers', type: 'protect', when: { months: [1, 2, 3, 12], every: 'month' } }] },
    rosemary: { id: 'rosemary', name: 'Rosemary', category: 'herb', lifecycle: 'annual', frost: 'half-hardy', timing: { transplant: [2, 5] } },
  };
  const find = (id) => plants[id] || lookup(id);
  const plantings = (id, plantedOn, y) => tasks(stateWith(entry(id, { status: 'growing', plantedOn, addedOn: plantedOn })), year(y), { lookup: find })
    .filter((t) => t.type === 'plant').length;
  for (const id of ['dahlia', 'rosemary']) {
    assert.equal(plantings(id, '2026-05-10', 2026), 0, id);
    assert.equal(plantings(id, '2026-05-10', 2027), 1, id);
  }
  assert.equal(plantings('tulip', '2025-10-20', 2026), 0);
  assert.equal(plantings('garlic', '2026-10-12', 2026), 0);
  assert.equal(plantings('garlic', '2025-10-12', 2026), 1);
  const stored = jobs(tasks(stateWith(entry('dahlia', { status: 'growing', plantedOn: '2026-05-10' })), year(2027), { lookup: find }), 'stored');
  assert.deepEqual(stored.map((t) => t.start.getMonth() + 1), [1, 2, 3, 12]);
});

test('done plants produce nothing', () => {
  assert.deepEqual(tasks(stateWith(entry('tomato', { status: 'done', plantedOn: '2026-05-02' }), entry('hosta', { status: 'done' }))), []);
});

test('pest checks: one per kind of plant per month, however many beds', () => {
  const grown = { status: 'growing', plantedOn: '2026-05-02' };
  const list = tasks(stateWith(entry('tomato', { ...grown, bedId: 'a' }), entry('tomato', { ...grown, bedId: 'b' })));
  const checks = jobs(list, 'check-pests');
  assert.deepEqual(checks.map((t) => t.start.getMonth() + 1), [7, 8]);
  assert.equal(checks[0].title, 'Check tomatoes for tomato hornworm and Japanese beetles');
  assert.match(checks[0].detail, /^Tomato hornworm: Chewed leaves\. Pick them off\. Japanese beetles: /);
  assert.equal(checks[1].title, 'Check tomatoes for tomato hornworm');
  assert.equal(checks[1].detail, 'Chewed leaves. Pick them off.');
  assert.equal(checks[0].bedId, null);
});

test('plants with missing or broken details never crash', () => {
  const broken = {
    odd: { id: 'odd', name: 'Odd', category: 'herb', timing: { directSow: null, transplant: 'May', daysToHarvest: null }, care: [{ id: 'x', title: 'X', type: 'water' }, { id: 'y', title: 'Y', type: 'water', when: { months: [] } }, { id: 'z', title: 'Z', type: 'water', when: { rel: 'never', weeks: [1, 2] } }], pests: [{ name: 'Bug' }] },
  };
  const state = stateWith(entry('bare', { status: 'growing', plantedOn: '2026-05-01' }), entry('gone'), entry('custom-1'), entry('odd', { status: 'growing' }));
  state.customPlants.push({ id: 'custom-1', name: 'Gran\'s rose', category: 'shrub' });
  const find = (id, custom) => broken[id] || lookup(id, custom);
  assert.deepEqual(tasks(state, year(2026), { lookup: find }), []);
  assert.doesNotThrow(() => weekPlan(D('2026-05-05'), state, { lookup: find }));
  assert.doesNotThrow(() => weekPlan(D('2026-05-05'), {}, {}));
  assert.equal(plantingCalendar(2026, ['bare', 'gone'], {}, { lookup }).length, 1);
});

test('seasonal jobs are filtered by what she grows', () => {
  const ids = (state, extra) => tasks(state, year(2026), { includeSeasonal: true, ...extra }).filter((t) => t.source === 'seasonal').map((t) => t.key.split(':')[1]).sort();
  assert.deepEqual(ids(stateWith()), ['bulbs', 'compost']);
  assert.deepEqual(ids(stateWith(entry('hosta'))), ['bulbs', 'compost']);
  assert.deepEqual(ids(stateWith(entry('tomato'))), ['bulbs', 'compost', 'veg-only']);
  assert.deepEqual(ids(stateWith(entry('tomato')), { includeSeasonal: false }), []);
});

test('tasksBetween includes windows that only touch the range', () => {
  const state = stateWith(entry('tomato')); // transplant April 25 to May 9
  const has = (a, b) => jobs(tasks(state, { start: D(a), end: D(b) }), 'transplant').length;
  assert.equal(has('2026-05-09', '2026-05-15'), 1);
  assert.equal(has('2026-05-10', '2026-05-16'), 0);
  assert.equal(has('2026-04-19', '2026-04-25'), 1);
  assert.equal(has('2026-04-18', '2026-04-24'), 0);
});

test('weekPlan runs Sunday to Saturday', () => {
  for (const day of ['2026-05-03', '2026-05-06', '2026-05-09']) {
    const { weekStart, weekEnd } = plan(day, stateWith());
    assert.deepEqual([isoDate(weekStart), isoDate(weekEnd)], ['2026-05-03', '2026-05-09']);
  }
});

test('coming up covers the next three weeks and sorts by priority, date, title', () => {
  const at = (date) => plan(date, stateWith(entry('tomato')));
  const has = (list) => list.some((t) => t.title === 'Plant tomatoes outside');
  assert.ok(!has(at('2026-03-28').comingUp)); // April 25 is the last day of the range from April 5
  assert.ok(has(at('2026-04-05').comingUp));
  assert.ok(has(at('2026-04-19').thisWeek) && !has(at('2026-04-19').comingUp));
  const { comingUp } = at('2026-04-12');
  const rank = comingUp.map((t) => [t.priority, t.start.getTime()]);
  assert.deepEqual(rank, [...rank].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
});

test('coming up lists a repeating job once, and not when it is already in this week', () => {
  const state = stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-05-02' }));
  const week = plan('2026-06-17', state);
  assert.equal(jobs(week.thisWeek, 'water').length, 1);
  assert.equal(jobs(week.comingUp, 'water').length, 0);
  assert.ok(jobs(week.comingUp, 'feed').length <= 1);
});

test('long windows show in their first and last weeks only', () => {
  const job = { when: { rel: 'lastFrost', weeks: [-2, 4] } }; // April 4 to May 16
  const shown = (date, saved) => seasonalPlan(date, job, saved).thisWeek.length;
  assert.equal(shown('2026-03-30'), 1); // the week holding April 4
  assert.equal(shown('2026-04-07'), 1); // it opened on a Saturday, so it gets the next week too
  assert.equal(shown('2026-04-14'), 0);
  assert.equal(shown('2026-05-05'), 0);
  assert.equal(shown('2026-05-12'), 1); // the week holding May 16
  assert.equal(shown('2026-05-19'), 0);
  const done = { done: { 'general:job:2026-04-04': '2026-04-04' } };
  assert.equal(shown('2026-03-30', done), 1, 'still there, struck through');
  assert.equal(shown('2026-05-12', done), 0, 'no last reminder once done');
});

test('a three-week window shows every week', () => {
  const job = { when: { rel: 'lastFrost', weeks: [0, 3] } };
  for (const date of ['2026-04-18', '2026-04-22', '2026-04-29', '2026-05-06']) {
    assert.equal(seasonalPlan(date, job).thisWeek.length, 1, date);
  }
});

test('snoozed tasks hide until their date, then come back even if the window has closed', () => {
  const job = { when: { rel: 'lastFrost', weeks: [1, 1] } }; // April 25 to May 1
  const saved = { snoozed: { 'general:job:2026-04-25': '2026-05-05' } };
  assert.equal(seasonalPlan('2026-04-27', job).thisWeek.length, 1);
  assert.equal(seasonalPlan('2026-04-27', job, saved).thisWeek.length, 0);
  assert.equal(seasonalPlan('2026-05-04', job, saved).thisWeek.length, 0);
  assert.equal(seasonalPlan('2026-05-05', job, saved).thisWeek.length, 1);
  assert.equal(seasonalPlan('2026-05-12', job, saved).thisWeek.length, 0);
});

test('done tasks stay in the week, flagged', () => {
  const week = seasonalPlan('2026-04-27', { when: { rel: 'lastFrost', weeks: [1, 1] } }, { done: { 'general:job:2026-04-25': '2026-04-26' } });
  assert.deepEqual(week.thisWeek.map((t) => t.done), [true]);
});

test('general tasks suit the time of year', () => {
  const plantIds = Object.keys(FIXTURES);
  const titles = (a, b) => generalTasksBetween({ start: D(a), end: D(b), plantIds, lookup, seasonal: SEASONAL_FIXTURE }).map((t) => t.title);
  const spring = titles('2026-04-05', '2026-04-11');
  assert.ok(spring.includes('Add compost'));
  assert.ok(!spring.some((t) => /tulip|garlic/.test(t)));
  const late = titles('2026-04-19', '2026-04-25');
  assert.ok(late.includes('Plant tomatoes outside'));
  const fall = titles('2026-10-11', '2026-10-17');
  assert.ok(fall.includes('Plant spring bulbs'));
  assert.ok(!fall.some((t) => /tomato|Divide/.test(t)));
  // Garlic runs October 1 to 29: over three weeks, so it returns in its closing week.
  assert.ok(titles('2026-09-27', '2026-10-03').includes('Plant garlic cloves'));
  assert.ok(!fall.includes('Plant garlic cloves'));
  assert.ok(titles('2026-10-25', '2026-10-31').includes('Plant garlic cloves'));
});

test('general tasks use plant ids in keys and skip weekly chores for plants', () => {
  const list = generalTasksBetween({ ...year(2026), plantIds: ['tomato'], lookup, seasonal: [] });
  assert.ok(list.some((t) => t.key === 'tomato:transplant:2026-04-25' && t.plantUid === null && t.plantId === 'tomato'));
  assert.equal(jobs(list, 'water').length, 0);
  assert.equal(jobs(list, 'stake').length, 1);
});

test('planting calendar gives real dates, with null where a method does not apply', () => {
  const [row] = plantingCalendar(2026, ['lettuce', 'gone'], {}, { lookup });
  assert.equal(row.plant.id, 'lettuce');
  assert.deepEqual(window(row.directSow), ['2026-03-21', '2026-05-02']);
  assert.equal(row.transplant, null);
  assert.equal(row.fallPlant, null);
});

test('the real seasonal list is well formed', () => {
  const types = ['sow-indoors', 'sow', 'plant', 'water', 'feed', 'prune', 'support', 'protect', 'harvest', 'pest', 'divide', 'cleanup', 'soil', 'mulch', 'lawn', 'plan'];
  const categories = new Set(CATEGORIES.map((c) => c.id));
  assert.equal(new Set(SEASONAL.map((j) => j.id)).size, SEASONAL.length);
  for (const job of SEASONAL) {
    assert.ok(job.title && job.detail && types.includes(job.type) && [1, 2, 3].includes(job.priority), job.id);
    assert.ok(!/[!]/.test(job.title + job.detail), job.id);
    assert.ok(!job.categories || job.categories.every((c) => categories.has(c)), job.id);
    const made = generalTasksBetween({ ...year(2026), plantIds: [], seasonal: [job] });
    assert.ok(made.length > 0, `${job.id} never comes up`);
  }
  const ids = new Set(PLANT_INDEX.map((p) => p.id));
  assert.ok(GENERAL_PLANTS.every((id) => ids.has(id)));
});

// ---------------------------------------------------------------------------------------------------------
// Her own plants and reminders

const FIG = {
  id: 'custom-fig', name: 'Fig', category: 'fruit', lifecycle: 'perennial', sun: ['full'], water: 'medium',
  timing: { transplant: [2, 4], startIndoors: [-6, -4] },
  care: [
    { id: 'r-feed', title: 'Feed the fig', detail: '', type: 'feed', when: { months: [6], every: 'once' } },
    { id: 'r-water', title: 'Water the fig', detail: '', type: 'water', when: { months: [7, 8], every: 'week' } },
  ],
};
const withCustom = (plant, ...entries) => ({ ...stateWith(...entries), customPlants: [{ ...plant, custom: true }] });
const real = (state, range = year(2026)) => tasksBetween({ ...range, state, includeSeasonal: false });
const titled = (list, title) => list.filter((t) => t.title === title);

test('a custom plant with planting dates and care gets tasks like a library plant', () => {
  const list = tasks(withCustom(FIG, entry(FIG.id)));
  assert.deepEqual(window(titled(list, 'Plant Fig outside')[0]), ['2026-05-02', '2026-05-16']);
  assert.deepEqual(window(titled(list, 'Start Fig seeds indoors')[0]), ['2026-03-07', '2026-03-21']);
  assert.equal(jobs(list, 'r-feed').length, 1);
  assert.ok(jobs(list, 'r-water').length >= 8);
  const growing = tasks(withCustom(FIG, entry(FIG.id, { status: 'growing', plantedOn: '2025-05-10', addedOn: '2025-05-10' })));
  assert.ok(!growing.some((t) => t.type === 'plant') && jobs(growing, 'r-feed').length === 1);
});

test('a custom plant with care but no planting dates gets its care at any stage but finished', () => {
  const { timing, lifecycle, ...plain } = FIG;
  for (const status of ['planned', 'started', 'growing']) {
    assert.equal(jobs(tasks(withCustom({ ...plain, category: 'vegetable' }, entry(FIG.id, { status }))), 'r-feed').length, 1, status);
  }
  assert.equal(tasks(withCustom(plain, entry(FIG.id, { status: 'done' }))).length, 0);
});

test('a custom plant with no details makes no tasks', () => {
  assert.deepEqual(tasks(withCustom({ id: 'custom-x', name: 'Mystery', category: 'tree' }, entry('custom-x'))), []);
});

test('her own reminders on one plant come up at any stage, with keys of their own', () => {
  const extraCare = [{ id: 'water', title: 'Buy cages', detail: '', type: 'plan', when: { months: [3], every: 'once' } }];
  const a = entry('tomato', { extraCare });
  const b = entry('tomato', { extraCare, status: 'growing', plantedOn: '2026-05-02' });
  const list = titled(tasks(stateWith(a, b, entry('tomato'))), 'Buy cages');
  assert.deepEqual(list.map((t) => t.key).sort(), [`${a.uid}:own-water:2026-03-01`, `${b.uid}:own-water:2026-03-01`].sort());
  assert.deepEqual(tasks(stateWith({ ...a, status: 'done' })), []);
});

test('a reminder written mid-month still comes up that month, and on time the next year', () => {
  const extraCare = [{ id: 'r', title: 'Feed', type: 'feed', addedOn: '2026-04-15', when: { months: [4], every: 'once' } }];
  const list = (y) => jobs(tasks(stateWith(entry('tomato', { extraCare })), year(y)), 'own-r').map(window);
  assert.deepEqual(list(2026), [['2026-04-15', '2026-04-21']]);
  assert.deepEqual(list(2027), [['2027-04-04', '2027-04-10']]);
});

test('the planting calendar includes her own plants when it can look them up', () => {
  const find = (id) => resolvePlant(id, [FIG]);
  assert.equal(plantingCalendar(2026, [FIG.id], {}).length, 0);
  const [row] = plantingCalendar(2026, [FIG.id], {}, { lookup: find });
  assert.deepEqual(window(row.transplant), ['2026-05-02', '2026-05-16']);
});

test('planting dates she picks are stored as weeks from the frost dates and read back the same', () => {
  for (const settings of [{}, { lastFrost: '05-01', firstFrost: '10-01' }]) {
    for (let from = 0; from < PARTS.length; from += 1) {
      for (const to of [from, Math.min(35, from + 2)]) {
        for (const how of ['plants', 'indoors', 'outside']) {
          const win = partsWindow(from, to, 2027);
          const back = readTiming({ id: 'x', timing: toTiming(win, how, settings) }, 2027, settings);
          assert.deepEqual([back.from, back.to, back.how, isoDate(back.win.start), isoDate(back.win.end)], [from, to, how, isoDate(win.start), isoDate(win.end)], PARTS[from]);
        }
      }
    }
  }
  assert.deepEqual(toTiming(quickWindow(QUICK_TIMES[0], 2027, {}), 'indoors', {}), { transplant: [2, 4], startIndoors: [-6, -4] });
  const fall = toTiming(quickWindow(QUICK_TIMES[2], 2027, {}), 'plants', {});
  assert.deepEqual(fall, { fallPlant: [-3, 2] });
  assert.equal(readTiming({ id: 'x', timing: fall }, 2027, {}).quick, 'fall');
  assert.equal(readTiming({ id: 'x' }, 2027, {}), null);
});

// ---------------------------------------------------------------------------------------------------------
// Words

test('task titles use the plural given in the plant data', () => {
  const titles = (id) => real(stateWith(entry(id))).map((t) => t.title);
  const has = (id, title) => assert.ok(titles(id).includes(title), `${title}: ${titles(id).filter((t) => /^(Plant|Start|Sow)/.test(t))}`);
  has('sweet-potato', 'Plant sweet potato slips outside');
  has('asparagus', 'Plant asparagus crowns outside');
  has('rhubarb', 'Plant rhubarb crowns outside');
  has('grape', 'Plant grape vines outside');
  has('gladiolus', 'Plant gladiolus corms outside');
  has('apple', 'Plant your apple tree');
  has('redbud', 'Plant your eastern redbud');
  has('japanese-maple', 'Plant your Japanese maple');
  has('lilac', 'Plant your lilac');
  has('swiss-chard', 'Sow Swiss chard seeds outside');
  has('brussels-sprouts', 'Start Brussels sprout seeds indoors');
  has('brussels-sprouts', 'Plant Brussels sprouts outside');
  for (const { id } of PLANT_INDEX) assert.ok(getPlant(id) && !titles(id).some((t) => /undefined|  |!/.test(t)), id);
});

test('planting advice suits summer planting, fall trees and big trees', () => {
  const detail = (id, jobId) => jobs(real(stateWith(entry(id))), jobId)[0].detail;
  for (const jobId of ['start-indoors', 'transplant']) assert.doesNotMatch(detail('brussels-sprouts', jobId), /frost|freeze|cold/i);
  assert.match(detail('apple', 'fall-plant'), /^Cool fall weather/);
  assert.match(detail('pear', 'fall-plant'), /^Cool fall weather/);
  assert.match(detail('cauliflower', 'fall-sow'), /in pots/);
  assert.match(detail('oak', 'transplant') , /40 feet from buildings and other trees/);
  assert.doesNotMatch(detail('arborvitae', 'transplant'), /buildings/);
});

// ---------------------------------------------------------------------------------------------------------
// Stages and age

test('seeds started indoors: no more sowing, but planting out and hardening off still come up', () => {
  const plant = { ...FIXTURES.tomato, timing: { ...FIXTURES.tomato.timing, directSow: [1, 2] }, care: [...FIXTURES.tomato.care, { id: 'harden', title: 'Harden off the seedlings', type: 'protect', when: { rel: 'lastFrost', weeks: [0, 1] } }] };
  const list = tasks(stateWith(entry('tomato', { status: 'started', startedOn: '2026-03-01' })), { start: D('2026-01-01'), end: D('2027-12-31') }, { lookup: () => plant });
  const years = (jobId) => jobs(list, jobId).map((t) => t.start.getFullYear());
  assert.deepEqual(years('start-indoors'), [2027]);
  assert.deepEqual(years('direct-sow'), [2027]);
  assert.deepEqual(years('transplant'), [2026, 2027]);
  assert.equal(years('harden')[0], 2026);
  assert.ok(jobs(list, 'water')[0].start >= D('2026-04-11'), 'care waits for planting time');
  assert.equal(jobs(list, 'check-pests').length, 0);
});

test('seeds started in December are for next spring', () => {
  const list = tasks(stateWith(entry('tomato', { status: 'started', startedOn: '2026-12-10' })), { start: D('2026-12-01'), end: D('2027-12-31') });
  assert.equal(jobs(list, 'start-indoors').length, 0);
  assert.equal(jobs(list, 'transplant').length, 1);
});

test('ticking off sowing and planting moves a plant on, and the ticked job stays in view', () => {
  const state = stateWith(entry('tomato'));
  const [mine] = state.myPlants;
  const tick = (jobId, day) => {
    const task = jobs(tasks(state), jobId)[0];
    state.tasks.done[task.key] = day;
    return advanceStage(mine, task, day);
  };
  assert.equal(tick('start-indoors', '2026-02-25'), 'started');
  assert.equal(mine.startedOn, '2026-02-25');
  assert.equal(jobs(tasks(state), 'start-indoors')[0].done, true);
  assert.equal(tick('transplant', '2026-04-30'), 'growing');
  assert.equal(mine.plantedOn, '2026-04-30');
  assert.equal(jobs(tasks(state), 'transplant')[0].done, true);
  assert.equal(advanceStage(mine, { type: 'plant' }, '2026-05-30'), null);
  assert.equal(advanceStage(entry('tomato'), { type: 'water' }, '2026-05-30'), null);
});

test('established plants skip the jobs for young ones, by her word or by planting date', () => {
  const count = (id, extra, title, y = 2026) => real(stateWith(entry(id, { status: 'growing', addedOn: '2026-01-01', ...extra })), year(y)).filter((t) => title.test(t.title)).length;
  const water = /^Water young/;
  assert.ok(count('apple', { plantedOn: '2026-04-10' }, water) > 0);
  assert.equal(count('apple', { established: true }, water), 0);
  assert.equal(count('apple', { plantedOn: '2023-04-10' }, water), 0);
  assert.ok(count('redbud', { plantedOn: '2026-04-10' }, water, 2027) > 0);
  assert.equal(count('redbud', { plantedOn: '2026-04-10' }, water, 2029), 0);
  assert.equal(count('coneflower', { established: true }, /^Water new/), 0);
  assert.ok(count('arborvitae', { established: true }, /new bagworms/) > 0, 'a job that only mentions something new stays');
  assert.ok(count('japanese-maple', { established: true }, /young or potted/) > 0);
});

test('slow crops have nothing to pick until they have been in a year', () => {
  const picks = (id, extra, y = 2026) => real(stateWith(entry(id, { addedOn: '2026-01-01', ...extra })), year(y)).filter((t) => t.type === 'harvest').length;
  for (const id of ['asparagus', 'rhubarb', 'grape', 'apple']) {
    assert.equal(picks(id, {}), 0, id);
    assert.equal(picks(id, { status: 'growing', plantedOn: '2026-04-10' }), 0, id);
    assert.ok(picks(id, { status: 'growing', plantedOn: '2026-04-10' }, 2028) > 0, id);
    assert.ok(picks(id, { status: 'growing', established: true }) > 0, id);
  }
  assert.ok(picks('strawberry', { status: 'growing', plantedOn: '2026-04-10' }) > 0);
});

// ---------- The next job for plants with nothing coming soon ----------

test('a wanted tomato added in January shows its first job, however far off', async () => {
  const { weekPlan, nextJobFor, countdown } = await import('../js/engine/schedule.js');
  const { defaultState } = await import('../js/store.js');
  const state = defaultState();
  state.myPlants.push({ uid: 'mp-want', plantId: 'tomato', customName: null, bedId: null, status: 'planned', plantedOn: null, qty: 1, notes: '' });
  const day = new Date(2027, 0, 1);
  const plan = weekPlan(day, state);
  assert.equal(plan.thisWeek.filter((t) => t.plantUid === 'mp-want').length, 0);
  assert.equal(plan.comingUp.filter((t) => t.plantUid === 'mp-want').length, 0);
  assert.equal(plan.later.length, 1);
  assert.equal(plan.later[0].title, 'Start tomato seeds indoors');
  assert.equal(nextJobFor('mp-want', day, state).title, 'Start tomato seeds indoors');
  assert.deepEqual(countdown(day, plan.later[0].start).text, 'in 7 weeks');
});

test('a plant with a job coming soon is not listed twice, and finished plants are left out', async () => {
  const { weekPlan } = await import('../js/engine/schedule.js');
  const { defaultState } = await import('../js/store.js');
  const state = defaultState();
  state.myPlants.push({ uid: 'a', plantId: 'tomato', status: 'planned', qty: 1, bedId: null });
  state.myPlants.push({ uid: 'b', plantId: 'basil', status: 'done', qty: 1, bedId: null });
  const plan = weekPlan(new Date(2027, 1, 10), state); // tomato seeds start Feb 21, inside the three weeks
  assert.ok(plan.comingUp.some((t) => t.plantUid === 'a'));
  assert.equal(plan.later.filter((t) => t.plantUid === 'a').length, 0);
  assert.equal(plan.later.filter((t) => t.plantUid === 'b').length, 0);
});

test('countdown picks the plainest unit', async () => {
  const { countdown } = await import('../js/engine/schedule.js');
  const from = new Date(2027, 4, 1);
  const to = (n) => new Date(2027, 4, 1 + n);
  assert.equal(countdown(from, to(0)).text, 'ready now');
  assert.equal(countdown(from, to(-3)).text, 'ready now');
  assert.equal(countdown(from, to(1)).text, 'in 1 day');
  assert.equal(countdown(from, to(13)).text, 'in 13 days');
  assert.equal(countdown(from, to(14)).text, 'in 2 weeks');
  assert.equal(countdown(from, to(90)).text, 'in 3 months');
});

// ---------- The Up next screen ----------

const next = (date, state, seasonal = []) => upNext(D(date), state, { lookup, seasonal });
const tick = (state, task, day) => {
  state.tasks.done[task.key] = day;
  const mine = state.myPlants.find((p) => p.uid === task.plantUid);
  return mine && advanceStage(mine, task, day);
};
const titlesOf = (list) => list.map((x) => (x.task || x).title);

test('a job is late only after its last day, and "best done by" shows within ten days', () => {
  const task = { start: D('2026-05-03'), end: D('2026-05-09'), snoozedUntil: null };
  assert.deepEqual(dueStatus(task, D('2026-05-09')), { late: 0, doBy: task.end });
  assert.deepEqual(dueStatus(task, D('2026-05-11')), { late: 2, doBy: null });
  assert.equal(dueStatus({ ...task, end: D('2026-05-20') }, D('2026-05-09')).doBy, null);
  assert.equal(dueStatus({ ...task, end: D('2026-05-19') }, D('2026-05-09')).doBy.getDate(), 19);
  const oneDay = { start: D('2026-05-09'), end: D('2026-05-09') };
  assert.equal(dueStatus(oneDay, D('2026-05-09')).late, 0);
  assert.equal(dueStatus(oneDay, D('2026-05-10')).late, 1);
});

test('a job she put off, or one over before she added the plant, is not late the day she sees it', () => {
  const task = { start: D('2026-05-03'), end: D('2026-05-06'), snoozedUntil: '2026-05-12' };
  assert.equal(dueStatus(task, D('2026-05-12')).late, 0);
  assert.equal(dueStatus(task, D('2026-05-13')).late, 1);
  assert.equal(dueStatus({ ...task, snoozedUntil: null }, D('2026-05-09'), '2026-05-09').late, 0);
});

test('up next: a missed job stays, late and first, for two weeks', () => {
  const state = stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-04-27' }), entry('hosta', { status: 'growing', plantedOn: '2026-04-01' }));
  const stake = (date) => next(date, state).ready.find((r) => /Stake/.test(r.task.title)); // May 2 to 16
  assert.equal(stake('2026-05-16').late, 0);
  const sunday = next('2026-05-17', state).ready; // a new week: weekPlan no longer has it
  assert.match(sunday[0].task.title, /Stake/);
  assert.equal(sunday[0].late, 1);
  assert.equal(stake('2026-05-30').late, 14);
  assert.equal(stake('2026-05-31'), undefined);
  assert.ok(!sunday.some((r) => r.late && /Water/.test(r.task.title)), 'weekly jobs are not chased');
  state.myPlants[0].addedOn = '2026-05-17';
  assert.ok(!next('2026-05-17', state).ready.some((r) => /Stake/.test(r.task.title)), 'nothing is late from before she added the plant');
});

test('up next: jobs that start later this week are coming, not ready, but count in the week', () => {
  const job = { id: 'x', title: 'X', detail: '', type: 'plan', priority: 2, when: { rel: 'lastFrost', weeks: [0, 1] } }; // from Saturday, April 18
  const early = next('2026-04-14', stateWith(), [job]);
  assert.deepEqual([early.ready.length, early.coming.length, early.total], [0, 1, 1]);
  assert.equal(next('2026-04-18', stateWith(), [job]).ready.length, 1);
});

test('up next: ticking a job off early moves the plant on, counts as done this week, and brings up what follows', () => {
  const state = stateWith(entry('tomato', { addedOn: '2026-03-10' }));
  const before = next('2026-04-06', state);
  const plant = before.coming.find((c) => c.task.type === 'plant');
  assert.equal(tick(state, plant.task, '2026-04-06'), 'growing');
  assert.equal(state.myPlants[0].plantedOn, '2026-04-06');
  const after = next('2026-04-06', state);
  assert.ok(!titlesOf(after.coming).includes(plant.task.title));
  assert.deepEqual(titlesOf(after.done), [plant.task.title]);
  assert.equal(after.total, before.total + 1);
  assert.ok(after.coming.some((c) => c.task.plantUid === plant.task.plantUid), 'its next job is listed');
  assert.ok(!next('2026-04-12', state).done.length, 'and it is only listed as done this week');

  // Undo puts the plant back, so the job comes back too.
  delete state.tasks.done[plant.task.key];
  assert.equal(undoStage(state.myPlants[0], plant.task, '2026-04-06'), 'planned');
  assert.ok(titlesOf(next('2026-04-06', state).coming).includes(plant.task.title));
});

test('up next: a job far off can be ticked early too', () => {
  const state = stateWith(entry('tomato'));
  const [first] = next('2026-01-04', state).coming;
  assert.equal(first.task.title, 'Start tomato seeds indoors');
  assert.equal(tick(state, first.task, '2026-01-04'), 'started');
  const after = next('2026-01-04', state);
  assert.deepEqual(titlesOf(after.done), ['Start tomato seeds indoors']);
  assert.ok(after.coming.length && !titlesOf(after.coming).includes('Start tomato seeds indoors'));
});

test('a repeating job ticked early shows its next turn in coming up', () => {
  const state = stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-05-01' }));
  const feed = () => next('2026-05-27', state).coming.filter((c) => /Feed/.test(c.task.title));
  const [first] = feed();
  state.tasks.done[first.task.key] = '2026-05-27';
  const [second, ...more] = feed();
  assert.ok(second.at > first.at);
  assert.equal(more.length, 0);
});

test('undoing a job leaves a stage she set herself alone', () => {
  const mine = entry('tomato', { status: 'growing', plantedOn: '2026-05-01', startedOn: '2026-03-01' });
  assert.equal(undoStage(mine, { type: 'plant' }, '2026-05-04'), null);
  assert.equal(mine.status, 'growing');
  assert.equal(undoStage(mine, { type: 'plant' }, '2026-05-01'), 'started');
  assert.equal(mine.plantedOn, null);
  assert.equal(undoStage(mine, { type: 'water' }, '2026-03-01'), null);
  assert.equal(undoStage(mine, { type: 'sow-indoors' }, '2026-03-01'), 'planned');
});

test('up next: a job she put off waits in coming up until it is back', () => {
  const state = stateWith(entry('tomato', { status: 'growing', plantedOn: '2026-04-27' }));
  const { task } = next('2026-05-05', state).ready.find((r) => /Stake/.test(r.task.title));
  state.tasks.snoozed[task.key] = '2026-05-12';
  const after = next('2026-05-05', state);
  assert.ok(!titlesOf(after.ready).includes(task.title));
  const waiting = after.coming.filter((c) => c.task.key === task.key);
  assert.deepEqual(waiting.map((c) => [c.snoozed, isoDate(c.at)]), [[true, '2026-05-12']]);
  assert.ok(titlesOf(next('2026-05-12', state).ready).includes(task.title));
});

test('by bed: every job has a place, and beds are in order of need', () => {
  const at = (bedId, id, extra) => entry(id, { bedId, ...extra });
  const state = stateWith(
    at('far', 'garlic'), at('ready', 'hosta', { status: 'growing', plantedOn: '2026-04-01', addedOn: '2026-05-19' }),
    at('late', 'tomato', { status: 'growing', plantedOn: '2026-04-27' }),
    at(null, 'lettuce'), at('gone', 'tulip'),
  );
  state.beds = ['far', 'ready', 'late', 'empty'].map((id) => ({ id, name: id }));
  const plan = next('2026-05-19', state, SEASONAL_FIXTURE);
  plan.ready.push({ task: { key: `${state.myPlants[1].uid}:extra:2026-05-17`, plantUid: state.myPlants[1].uid, bedId: 'ready', title: 'Extra' }, late: 0, doBy: null });
  const cards = bedsUpNext(plan, state);
  assert.deepEqual(cards.map((c) => (c.bed ? c.bed.id : c.kind)), ['late', 'ready', 'far', 'none', 'yard']);
  assert.equal(cards[3].plants.length, 2, 'a plant whose bed is gone has no bed');
  assert.equal(cards.reduce((sum, c) => sum + c.ready.length, 0), plan.ready.length);
  const placed = new Set(cards.flatMap((c) => c.coming.map((x) => x.task.title)));
  for (const title of titlesOf(plan.coming)) assert.ok(placed.has(title), title);
  for (const card of cards) {
    const seen = [...card.ready, ...card.coming].map((x) => x.task.key.slice(0, -11));
    assert.equal(new Set(seen).size, seen.length, 'each job once per card');
  }
});
