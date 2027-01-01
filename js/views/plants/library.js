// #/plants/library: every plant in the app, grouped by type, with search and filters.

import { h, mount, plantIcon } from '../../ui.js';
import { CATEGORIES, PLANTS } from '../../data/plants.js';
import { LIGHT_SHORT, backLink, groupByCategory, kindLabel, plural } from './shared.js';
import { openCustomSheet } from './forms.js';

// Kept while she looks at a plant and comes back; cleared when she starts again from My plants.
const view = { search: '', category: 'all', quick: new Set(), open: new Set(), scroll: 0 };

export function resetLibrary() {
  view.search = '';
  view.category = 'all';
  view.quick.clear();
  view.open.clear();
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

/** "30 vegetables", for the button that opens a section. */
const COUNT_WORDS = {
  vegetable: 'vegetables', herb: 'herbs', fruit: 'fruits', annual: 'annual flowers', perennial: 'perennials',
  bulb: 'bulbs', shrub: 'shrubs and vines', tree: 'trees', other: 'other plants',
};

/** Plants shown in a closed section: three rows of two on a phone, two rows of four on a wide screen. */
const previewSize = () => (window.matchMedia('(min-width: 720px)').matches ? 8 : 6);

const searchWords = () => view.search.toLowerCase().split(/\s+/).filter(Boolean);

function matches(plant) {
  const name = `${plant.name} ${plant.id}`.toLowerCase();
  if (!searchWords().every((w) => name.includes(w))) return false;
  if (view.category !== 'all' && plant.category !== view.category) return false;
  // Light filters widen the list (sun or shade); the others narrow it.
  const light = LIGHT_FILTERS.filter((f) => view.quick.has(f.id));
  if (light.length && !light.some((f) => (plant.sun || []).includes(f.id))) return false;
  return OTHER_FILTERS.every((f) => !view.quick.has(f.id) || f.test(plant));
}

/** Alphabetical, but while searching, names that begin with what she typed come first. */
function inOrder(plants) {
  const typed = view.search.trim().toLowerCase();
  const late = (p) => (typed && !p.name.toLowerCase().startsWith(typed) ? 1 : 0);
  return [...plants].sort((a, b) => late(a) - late(b) || a.name.localeCompare(b.name));
}

export function renderLibrary(root, { store, navigate }) {
  const count = h('p', { class: 'plants-count muted', role: 'status' });
  const results = h('div');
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
    // What to say on a plant's card: she has it, or only wants it.
    const owned = new Map();
    for (const p of state.myPlants) {
      if (owned.get(p.plantId) !== 'In your garden') owned.set(p.plantId, p.status === 'planned' ? 'Want to grow' : 'In your garden');
    }
    const found = inOrder([...PLANTS, ...state.customPlants].filter(matches));
    const searching = searchWords().length > 0 || view.quick.size > 0;
    const grouped = view.category === 'all' && !searching;
    const grid = (plants, showKind) => h('div', { class: 'plants-grid' }, plants.map((p) => card(p, owned.get(p.id), showKind)));

    count.textContent = found.length ? plural(found.length, 'plant') : '';
    if (!found.length) {
      mount(results, h('div', { class: 'empty' },
        h('h2', null, 'No plants match'),
        h('p', null, 'Try a shorter name or fewer filters.'),
        h('button', {
          class: 'btn', type: 'button',
          onclick: () => { resetLibrary(); search.value = ''; sync(); },
        }, 'Clear search and filters')));
    } else if (grouped) {
      mount(results, groupByCategory(found, (p) => p.category).map((g) => typeSection(g, grid)));
    } else {
      mount(results, grid(found, view.category === 'all'));
    }
  }

  function typeSection({ id, label, items }, grid) {
    const limit = previewSize();
    const open = view.open.has(id);
    const headingId = `plants-type-${id}`;
    const more = items.length > limit && h('button', {
      class: 'btn btn--block plants-more', type: 'button', 'aria-expanded': String(open),
      onclick: () => {
        if (open) view.open.delete(id); else view.open.add(id);
        drawResults();
        // Opening: carry on from the first plant that was hidden. Closing: go back to the top of the section.
        const heading = document.getElementById(headingId);
        if (open) {
          heading.scrollIntoView();
          heading.focus({ preventScroll: true });
        } else {
          heading.parentNode.querySelectorAll('.plants-card')[limit].focus({ preventScroll: true });
        }
      },
    }, open ? `Show fewer ${COUNT_WORDS[id]}` : `Show all ${items.length} ${COUNT_WORDS[id]}`);
    return h('section', { class: 'section plants-type', 'aria-labelledby': headingId },
      h('h2', { id: headingId, tabindex: '-1' }, label, ' ', h('span', { class: 'plants-type__count' }, String(items.length))),
      grid(open ? items : items.slice(0, limit), false),
      more);
  }

  mount(root,
    backLink('#/plants', 'My plants'),
    h('h1', { class: 'page-title' }, 'Plant library'),
    search,
    h('div', { class: 'chip-row plants-chips', role: 'group', 'aria-label': 'Type of plant' }, categories),
    h('div', { class: 'chip-row plants-chips', role: 'group', 'aria-label': 'Only show plants that suit' }, quick),
    count,
    results,
    h('div', { class: 'card plants-own' },
      h('h2', null, 'Can\'t find it?'),
      h('p', null, 'You can add any plant yourself, with your own planting dates and reminders.'),
      h('button', { class: 'btn', type: 'button', onclick: addOwn }, 'Add your own plant')));
  drawResults();

  if (view.scroll) {
    window.scrollTo(0, view.scroll);
    view.scroll = 0;
  }
  return store.subscribe(drawResults);
}

function card(plant, owned, showKind) {
  const light = (plant.sun || [])[0];
  const own = String(plant.id).startsWith('custom-');
  return h('a', {
    class: 'plants-card',
    href: `#/plants/library/${plant.id}`,
    onclick: () => { view.scroll = window.scrollY; },
  },
  plantIcon(plant.id, { size: 84, category: plant.category }),
  h('span', { class: 'plants-card__name' }, plant.name),
  showKind ? h('span', { class: 'small muted' }, kindLabel(plant.category)) : null,
  light ? h('span', { class: `chip ${light === 'full' ? 'chip--sun' : 'chip--water'}` }, LIGHT_SHORT[light]) : null,
  own ? h('span', { class: 'chip chip--leaf' }, 'Your own') : null,
  owned ? h('span', { class: 'plants-card__owned' }, owned) : null);
}
