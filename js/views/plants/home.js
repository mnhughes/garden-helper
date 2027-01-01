// #/plants: the gardener's own plants, grouped by kind.

import { h, plantIcon, parseISO, fmtDate, today } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { bedName, groupByCategory, live, plural, statusChip } from './shared.js';
import { showsEachPlant } from '../../bed-plants.js';

// The stage she last filtered by, kept while the app is open.
let stage = 'all';

const STAGES = [['growing', 'Growing'], ['started', 'Seeds started'], ['planned', 'Want to grow'], ['done', 'Finished']];
const stageOf = ({ entry }) => (STAGES.some(([id]) => id === entry.status) ? entry.status : 'planned');

export function renderHome(root, { store }) {
  return live(root, store, (state, redraw) => {
    const mine = state.myPlants
      .map((entry) => ({ entry, plant: resolvePlant(entry.plantId, state.customPlants) }))
      .filter((m) => m.plant);

    if (!mine.length) {
      return [
        h('h1', { class: 'page-title' }, 'My plants'),
        h('div', { class: 'empty' },
          h('div', { class: 'plants-empty-icons' },
            ['tomato', 'sunflower', 'basil'].map((id) => plantIcon(id, { size: 84 }))),
          h('h2', null, 'What are you growing?'),
          h('p', null, 'Add the plants you have, or the ones you want to try. You will get jobs and dates for each one.'),
          h('a', { class: 'btn btn--primary', href: '#/plants/library' }, 'Add your first plants')),
        calendarLink('See when to plant popular vegetables and flowers'),
      ];
    }

    const stages = STAGES.filter(([id]) => mine.some((m) => stageOf(m) === id));
    if (!stages.some(([id]) => id === stage)) stage = 'all';
    const shown = stage === 'all' ? mine : mine.filter((m) => stageOf(m) === stage);
    const filter = ([id, label]) => h('button', {
      class: 'chip chip--toggle plants-toggle', type: 'button', id: `plants-stage-${id}`, 'aria-pressed': String(stage === id),
      onclick: () => {
        const scrolled = document.getElementById('plants-stages').scrollLeft;
        stage = id;
        redraw();
        document.getElementById('plants-stages').scrollLeft = scrolled;
        document.getElementById(`plants-stage-${id}`).focus({ preventScroll: true });
      },
    }, label);

    const groups = groupByCategory(shown, ({ plant }) => plant.category);

    return [
      h('h1', { class: 'page-title' }, 'My plants'),
      h('p', { class: 'page-lede' }, `${plural(mine.length, 'plant')} on your list. Tap one to see how to look after it.`),
      h('a', { class: 'btn btn--primary btn--block', href: '#/plants/library' }, 'Add a plant'),
      calendarLink('When to sow and plant each one'),
      stages.length > 1
        ? h('div', { class: 'chip-row plants-chips plants-stages', id: 'plants-stages', role: 'group', 'aria-label': 'Show plants by stage' },
          [['all', 'All'], ...stages].map(filter)) : null,
      groups.map((g) => h('section', { class: 'section' },
        h('h2', null, g.label),
        h('div', { class: 'plants-list' }, g.items.map((m) => marker(m, state))))),
    ];
  });
}

function marker({ entry, plant }, state) {
  const where = bedName(state, entry.bedId) || 'No bed chosen yet';
  const planted = entry.status === 'growing' && entry.plantedOn ? dateText('Planted', parseISO(entry.plantedOn))
    : entry.status === 'started' && entry.startedOn ? dateText('Sown', parseISO(entry.startedOn)) : null;
  const link = h('a', {
    class: `marker plants-marker${{ planned: ' marker--sun', started: ' marker--water', done: ' plants-marker--done' }[entry.status] || ''}`,
    href: `#/plants/mine/${entry.uid}`,
  },
  plantIcon(plant.id, { size: 76, category: plant.category }),
  h('div', { class: 'marker__body' },
    h('h3', { class: 'marker__title' }, plant.name),
    h('p', { class: 'marker__detail' }, where),
    h('div', { class: 'plants-marker__meta' },
      statusChip(entry.status),
      entry.qty > 1 ? h('span', { class: 'small muted' }, plural(entry.qty, 'plant')) : null,
      entry.qty > 1 && showsEachPlant(state) ? eachIcon(plant, entry.qty) : null,
      planted ? h('span', { class: 'small muted' }, planted) : null)));
  // Where to put a plant she wants is the next thing to decide. This sits below because a link cannot hold a link.
  if (entry.status !== 'planned' || bedName(state, entry.bedId)) return link;
  return h('div', null, link, h('a', { class: 'plants-pick', href: `#/plants/mine/${entry.uid}/spot` },
    h('span', null, 'Pick a spot', h('span', { class: 'visually-hidden' }, ` for ${plant.name}`)),
    h('span', { class: 'plants-chevron', 'aria-hidden': 'true' })));
}

function dateText(what, date) {
  return date.getFullYear() === today().getFullYear() ? `${what} ${fmtDate(date)}` : `${what} in ${fmtDate(date, 'month')}`;
}

function calendarLink(detail) {
  return h('a', { class: 'card card--link plants-calendar-link', href: '#/plants/seed-starting' },
    h('span', null,
      h('strong', { class: 'plants-calendar-link__title' }, 'Planting calendar'),
      h('span', { class: 'small muted' }, detail)),
    h('span', { class: 'plants-chevron', 'aria-hidden': 'true' }));
}

/** A little row with a picture for each plant: three tomato plants show as three tomatoes. */
function eachIcon(plant, qty) {
  const shown = Math.min(qty, 8);
  return h('span', { class: 'plants-marker__each', 'aria-hidden': 'true' },
    Array.from({ length: shown }, () => plantIcon(plant.id, { size: 26, category: plant.category, alt: '' })),
    qty > shown ? h('span', { class: 'small muted' }, `+${qty - shown}`) : null);
}
