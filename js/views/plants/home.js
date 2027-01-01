// #/plants: the gardener's own plants, grouped by kind.

import { h, plantIcon, parseISO, fmtDate, today } from '../../ui.js';
import { CATEGORIES, resolvePlant } from '../../data/plants.js';
import { bedName, live, plural, statusChip } from './shared.js';

export function renderHome(root, { store }) {
  return live(root, store, (state) => {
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

    const groups = [...CATEGORIES, { id: null, label: 'Other plants' }]
      .map((c) => ({
        label: c.label,
        items: mine.filter(({ plant }) => (c.id ? plant.category === c.id : !CATEGORIES.some((x) => x.id === plant.category))),
      }))
      .filter((g) => g.items.length);

    return [
      h('h1', { class: 'page-title' }, 'My plants'),
      h('p', { class: 'page-lede' }, `${plural(mine.length, 'plant')} on your list. Tap one to see how to look after it.`),
      h('a', { class: 'btn btn--primary btn--block', href: '#/plants/library' }, 'Add a plant'),
      calendarLink('When to sow and plant each one'),
      groups.map((g) => h('section', { class: 'section' },
        h('h2', null, g.label),
        h('div', { class: 'plants-list' }, g.items.map((m) => marker(m, state))))),
    ];
  });
}

function marker({ entry, plant }, state) {
  const where = bedName(state, entry.bedId) || 'No bed chosen yet';
  const planted = entry.status === 'growing' && entry.plantedOn ? plantedText(parseISO(entry.plantedOn)) : null;
  return h('a', {
    class: `marker plants-marker${{ planned: ' marker--sun', done: ' plants-marker--done' }[entry.status] || ''}`,
    href: `#/plants/mine/${entry.uid}`,
  },
  plantIcon(plant.id, { size: 76, category: plant.category }),
  h('div', { class: 'marker__body' },
    h('h3', { class: 'marker__title' }, plant.name),
    h('p', { class: 'marker__detail' }, where),
    h('div', { class: 'plants-marker__meta' },
      statusChip(entry.status),
      entry.qty > 1 ? h('span', { class: 'small muted' }, plural(entry.qty, 'plant')) : null,
      planted ? h('span', { class: 'small muted' }, planted) : null)));
}

function plantedText(date) {
  return date.getFullYear() === today().getFullYear() ? `Planted ${fmtDate(date)}` : `Planted in ${fmtDate(date, 'month')}`;
}

function calendarLink(detail) {
  return h('a', { class: 'card card--link plants-calendar-link', href: '#/plants/seed-starting' },
    h('span', null,
      h('strong', { class: 'plants-calendar-link__title' }, 'Planting calendar'),
      h('span', { class: 'small muted' }, detail)),
    h('span', { class: 'plants-chevron', 'aria-hidden': 'true' }));
}
