// #/plants/seed-starting: the planting calendar, one card per plant in date order.

import { h, fmtDate, mount, plantIcon, today } from '../../ui.js';
import { getPlant } from '../../data/plants.js';
import { frostDates } from '../../engine/schedule.js';
import { backLink, calendarRows, windowList } from './shared.js';
import { segmented } from './forms.js';

const STARTERS = [
  'tomato', 'pepper', 'cucumber', 'zucchini', 'green-bean', 'lettuce', 'carrot', 'basil',
  'marigold', 'zinnia', 'sunflower', 'petunia',
];

export function renderCalendar(root, { store }) {
  const thisYear = today().getFullYear();
  let year = null;

  function draw() {
    const state = store.getState();
    const active = state.myPlants.filter((p) => p.status !== 'done');
    const own = [...new Set(active.map((p) => p.plantId))].filter(getPlant);
    const ids = own.length ? own : STARTERS;
    const inGround = new Set(own.filter((id) => active.every((p) => p.plantId !== id || p.status === 'growing')));

    // Late in the year, when every date has gone by, open on next year.
    if (year === null) {
      const rows = calendarRows(thisYear, ids, state.settings, inGround);
      year = rows.length && rows.every((r) => r.windows.every((w) => w.state === 'past')) ? thisYear + 1 : thisYear;
    }
    const rows = calendarRows(year, ids, state.settings, inGround).sort((a, b) => a.windows[0].start - b.windows[0].start);
    const undated = ids.length - rows.length + new Set(active.map((p) => p.plantId).filter((id) => !getPlant(id))).size;
    const frost = frostDates(year, state.settings);

    mount(root,
      backLink('#/plants', 'My plants'),
      h('h1', { class: 'page-title' }, 'Planting calendar'),
      h('p', { class: 'page-lede' }, own.length
        ? 'When to sow and plant everything on your list, earliest first.'
        : 'Dates for some popular vegetables and flowers. Add your own plants and this list becomes yours.'),
      h('div', { class: 'card plants-frost' },
        h('dl', { class: 'plants-facts plants-facts--plain' },
          h('div', { class: 'plants-facts__row' }, h('dt', null, 'Last spring frost'), h('dd', null, `Around ${fmtDate(frost.lastFrost)}`)),
          h('div', { class: 'plants-facts__row' }, h('dt', null, 'First fall frost'), h('dd', null, `Around ${fmtDate(frost.firstFrost)}`))),
        h('p', { class: 'small muted' }, 'Every date below is worked out from these averages.'),
        h('a', { class: 'plants-textlink', href: '#/settings' }, 'Change frost dates in Settings')),
      h('div', { class: 'plants-year', role: 'group', 'aria-label': 'Year' },
        segmented([[thisYear, String(thisYear)], [thisYear + 1, String(thisYear + 1)]], year, (y) => { year = y; draw(); })),
      rows.length
        ? h('div', { class: 'plants-list' }, rows.map(({ plant, windows }) => h('article', { class: 'card plants-cal' },
          h('a', { class: 'plants-cal__plant', href: `#/plants/library/${plant.id}` },
            plantIcon(plant.id, { size: 64, category: plant.category }), 
            h('div', null, h('h2', null, plant.name), inGround.has(plant.id) ? h('span', { class: 'muted' }, 'Already growing') : null)),
          windowList(windows))))
        : h('div', { class: 'empty' }, h('h2', null, 'No planting dates yet'), h('p', null, 'The plants on your list do not have sowing or planting dates.')),
      rows.length && undated > 0 && own.length
        ? h('p', { class: 'muted plants-undated' }, 'Plants without sowing or planting dates, such as ones you added yourself, are not shown here.') : null,
      own.length ? null : h('a', { class: 'btn btn--primary btn--block plants-undated', href: '#/plants/library' }, 'Add your own plants'));
  }

  draw();
  return store.subscribe(draw);
}
