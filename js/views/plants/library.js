// #/plants/library: every plant in the app, with search and filters.

import { h, mount, plantIcon } from '../../ui.js';
import { CATEGORIES, PLANTS } from '../../data/plants.js';
import { LIGHT_SHORT, backLink, categoryLabel, plural } from './shared.js';
import { openCustomSheet } from './forms.js';

// Kept while she looks at a plant and comes back; cleared when she starts again from My plants.
const view = { search: '', category: 'all', quick: new Set(), scroll: 0 };

export function resetLibrary() {
  view.search = '';
  view.category = 'all';
  view.quick.clear();
  view.scroll = 0;
}

const LIGHT_FILTERS = [
  { id: 'full', label: 'Sun' },
  { id: 'part', label: 'Part sun' },
  { id: 'shade', label: 'Shade' },
];
const OTHER_FILTERS = [
  { id: 'pots', label: 'Good in pots', test: (p) => p.container },
  { id: 'deer', label: 'Deer resistant', test: (p) => p.deerResistant },
  { id: 'pollinators', label: 'For pollinators', test: (p) => p.pollinators },
  { id: 'native', label: 'Indiana native', test: (p) => p.native },
];

function matches(plant) {
  const words = view.search.toLowerCase().split(/\s+/).filter(Boolean);
  const name = `${plant.name} ${plant.id}`.toLowerCase();
  if (!words.every((w) => name.includes(w))) return false;
  if (view.category !== 'all' && plant.category !== view.category) return false;
  // Light filters widen the list (sun or shade); the others narrow it.
  const light = LIGHT_FILTERS.filter((f) => view.quick.has(f.id));
  if (light.length && !light.some((f) => (plant.sun || []).includes(f.id))) return false;
  return OTHER_FILTERS.every((f) => !view.quick.has(f.id) || f.test(plant));
}

export function renderLibrary(root, { store, navigate }) {
  const count = h('p', { class: 'plants-count muted', role: 'status' });
  const grid = h('div', { class: 'plants-grid' });
  const search = h('input', {
    class: 'input plants-search', type: 'search', placeholder: 'Search by name', 'aria-label': 'Search plants by name',
    autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search', value: view.search,
    oninput: () => { view.search = search.value; drawResults(); },
    onkeydown: (e) => { if (e.key === 'Enter') search.blur(); },
  });

  const toggles = [];
  const toggle = (label, isOn, onTap) => {
    const btn = h('button', {
      class: 'chip chip--toggle plants-toggle', type: 'button', 'aria-pressed': String(isOn()),
      onclick: () => { onTap(); sync(); },
    }, label);
    toggles.push([btn, isOn]);
    return btn;
  };
  const sync = () => {
    for (const [btn, isOn] of toggles) btn.setAttribute('aria-pressed', String(isOn()));
    drawResults();
  };

  const categories = [{ id: 'all', label: 'All' }, ...CATEGORIES].map((c) => toggle(
    c.label, () => view.category === c.id, () => { view.category = c.id; },
  ));
  const quick = [...LIGHT_FILTERS, ...OTHER_FILTERS].map((f) => toggle(
    f.label, () => view.quick.has(f.id), () => { if (!view.quick.delete(f.id)) view.quick.add(f.id); },
  ));

  function addOwn() {
    openCustomSheet({
      store,
      name: view.search.trim(),
      onSaved: (entry) => navigate(`#/plants/mine/${entry.uid}`),
    });
  }

  function drawResults() {
    const state = store.getState();
    const owned = new Set(state.myPlants.map((p) => p.plantId));
    const found = [...PLANTS, ...state.customPlants].filter(matches);
    count.textContent = found.length ? plural(found.length, 'plant') : '';
    if (!found.length) {
      mount(grid, h('div', { class: 'empty plants-grid__empty' },
        h('h2', null, 'No plants match'),
        h('p', null, 'Try a shorter name or fewer filters.'),
        h('button', {
          class: 'btn', type: 'button',
          onclick: () => { resetLibrary(); search.value = ''; sync(); },
        }, 'Clear search and filters')));
      return;
    }
    mount(grid, found.map((p) => card(p, owned.has(p.id))));
  }

  mount(root,
    backLink('#/plants', 'My plants'),
    h('h1', { class: 'page-title' }, 'Plant library'),
    search,
    h('div', { class: 'chip-row plants-chips', role: 'group', 'aria-label': 'Kind of plant' }, categories),
    h('div', { class: 'chip-row plants-chips', role: 'group', 'aria-label': 'Only show plants that suit' }, quick),
    count,
    grid,
    h('div', { class: 'card plants-own' },
      h('h2', null, 'Can\'t find it?'),
      h('p', null, 'You can add any plant yourself and keep notes on it.'),
      h('button', { class: 'btn', type: 'button', onclick: addOwn }, 'Add your own plant')));
  drawResults();

  if (view.scroll) {
    window.scrollTo(0, view.scroll);
    view.scroll = 0;
  }
  return store.subscribe(drawResults);
}

function card(plant, owned) {
  const light = (plant.sun || [])[0];
  return h('a', {
    class: 'plants-card',
    href: `#/plants/library/${plant.id}`,
    onclick: () => { view.scroll = window.scrollY; },
  },
  plantIcon(plant.id, { size: 84, category: plant.category }),
  h('span', { class: 'plants-card__name' }, plant.name),
  h('span', { class: `chip plants-card__chip${light ? (light === 'full' ? ' chip--sun' : ' chip--water') : ''}` },
    light ? LIGHT_SHORT[light] : categoryLabel(plant.category)),
  owned ? h('span', { class: 'plants-card__owned' }, 'In your garden') : null);
}
