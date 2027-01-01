// #/yard/bed/<bedId>: what grows in one bed, what else could, and how to look after its soil.

import { h, mount, plantIcon, toast, toISO, today } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { bedContext, scorePlantForBed, suggestPlantsForBed } from '../../engine/recommend.js';
import { miniMap } from './map.js';
import { bedChips, moveBedOnMap } from './map-page.js';
import { deleteBed, openBedSheet, saveDetails } from './bed-sheet.js';
import { soilTips } from './words.js';

const FILTERS = [
  { label: 'All', category: null },
  { label: 'Vegetables', category: 'vegetable' },
  { label: 'Herbs', category: 'herb' },
  { label: 'Flowers', category: ['annual', 'perennial', 'bulb'] },
  { label: 'Fruit', category: 'fruit' },
  { label: 'Shrubs', category: 'shrub' },
];

const fitWords = (score) => (score >= 80 ? ['Great fit', 'chip--leaf'] : score >= 65 ? ['Good fit', 'chip--leaf'] : ['Could work', 'chip--sun']);

export function renderBedPage(root, { store, navigate }, bedId) {
  const findBed = () => store.getState().beds.find((b) => b.id === bedId);
  let sheet = null;
  let filter = FILTERS[0];
  let shown = [];          // plant ids on screen: kept steady so cards do not jump as she taps "Add here"

  if (!findBed()) {
    mount(root, h('div', { class: 'empty' },
      h('h2', null, 'That bed is not on the map'),
      h('p', null, 'It may have been deleted.'),
      h('a', { class: 'btn btn--primary', href: '#/yard' }, 'Go to your yard')));
    return undefined;
  }

  const top = h('div');
  const growing = h('section', { class: 'section' });
  const tips = h('section', { class: 'section' });
  const cards = h('div', { class: 'yard-ideas' });
  const chips = FILTERS.map((f) => h('button', {
    class: 'chip chip--toggle yard-filter', type: 'button', 'aria-pressed': String(f === filter),
    onclick() {
      filter = f;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === this)));
      pickIdeas();
      drawIdeas();
    },
  }, f.label));

  mount(root, top, growing,
    h('section', { class: 'section' },
      h('h2', null, 'What could go here?'),
      h('div', { class: 'chip-row yard-filters', role: 'group', 'aria-label': 'Kind of plant' }, chips),
      cards),
    tips);

  function drawTop() {
    const bed = findBed();
    mount(top,
      h('a', { class: 'yard-back', href: '#/yard' }, 'Back to the yard'),
      h('h1', { class: 'page-title' }, bed.name),
      bedChips(bed),
      h('div', { class: 'yard-mini' }, miniMap(bed, store.getState(), root.clientWidth - 32)),
      bed.notes && h('p', { class: 'yard-notes' }, bed.notes),
      h('div', { class: 'yard-bedactions' },
        h('button', { class: 'btn', type: 'button', onclick: () => edit() }, 'Edit bed details'),
        h('button', { class: 'btn', type: 'button', onclick: () => moveBedOnMap(bedId, navigate) }, 'Move or resize')));
  }

  function drawGrowing() {
    const state = store.getState();
    const bed = findBed();
    const mine = state.myPlants
      .filter((p) => p.bedId === bedId && p.status !== 'done')
      .map((entry) => ({ entry, plant: resolvePlant(entry.plantId, state.customPlants) }))
      .filter((m) => m.plant);

    const warned = new Set();
    const struggling = mine.filter(({ plant }) => !warned.has(plant.id) && warned.add(plant.id))
      .map(({ plant, entry }) => ({ plant, match: scorePlantForBed(plant, bed, bedContext(bed, state, { exceptUid: entry.uid })) }))
      .filter(({ match }) => match.score < 40);

    mount(growing,
      h('h2', null, 'Growing here'),
      struggling.map(({ plant, match }) => h('div', { class: 'notice yard-warning' }, h('div', null,
        h('h3', null, `${plant.name} may struggle here`),
        h('p', null, match.warnings.slice(0, 2).join(' '))))),
      mine.length
        ? h('ul', { class: 'yard-growing' }, mine.map(({ entry, plant }) => h('li', null,
          h('div', { class: 'marker' },
            h('a', { class: 'yard-growing__link', href: `#/plants/mine/${entry.uid}` },
              icon(plant, 52),
              h('div', { class: 'marker__body' },
                h('h3', { class: 'marker__title' }, plant.name),
                h('p', { class: 'marker__detail' }, describe(entry)))),
            h('div', { class: 'marker__action' }, h('button', {
              class: 'yard-moveout', type: 'button', 'aria-label': `Move ${plant.name} out of this bed`,
              onclick: () => {
                store.update((st) => { const p = st.myPlants.find((x) => x.uid === entry.uid); if (p) p.bedId = null; });
                toast('Moved out. Still in My plants.');
              },
            }, 'Move out'))))))
        : h('p', { class: 'muted' }, 'Nothing yet. Choose something below, or move a plant here from My plants.'));
  }

  function pickIdeas() {
    shown = suggestPlantsForBed(findBed(), store.getState(), { limit: 12, category: filter.category }).map((m) => m.plant.id);
  }

  function drawIdeas() {
    const state = store.getState();
    const bed = findBed();
    const context = bedContext(bed, state);
    const here = new Set(context.bedPlants.map((p) => p.id));
    const focused = document.activeElement && document.activeElement.dataset.add;

    if (!shown.length) {
      mount(cards, h('p', { class: 'muted' }, filter.category
        ? 'None of these suit this bed well. Try another kind of plant, or another bed.'
        : 'Nothing in the plant library suits this bed well. Check the sun and soil in the bed details.'));
      return;
    }
    mount(cards, shown.map((id) => {
      const plant = resolvePlant(id);
      const match = scorePlantForBed(plant, bed, context);
      const [fit, tone] = match.score >= 50 ? fitWords(match.score) : ['Not a good match now', 'chip--alert'];
      const added = here.has(id);
      return h('article', { class: 'card yard-idea' },
        icon(plant, 60),
        h('div', { class: 'yard-idea__body' },
          h('h3', null, h('a', { href: `#/plants/library/${id}` }, plant.name)),
          h('span', { class: `chip ${tone}` }, fit),
          match.reasons[0] && h('p', { class: 'yard-idea__why' }, match.reasons[0]),
          match.warnings.slice(0, 2).map((w) => h('p', { class: 'yard-idea__note' }, w))),
        added
          ? h('span', { class: 'yard-idea__added', dataset: { add: id }, tabindex: -1 }, 'Added')
          : h('button', { class: 'btn yard-idea__add', type: 'button', dataset: { add: id }, 'aria-label': `Add ${plant.name} here`, onclick: () => add(plant) }, 'Add here'));
    }));
    if (focused) {
      const again = cards.querySelector(`[data-add="${focused}"]`);
      if (again) again.focus({ preventScroll: true });
    }
  }

  function drawTips() {
    mount(tips, h('div', { class: 'card yard-soil' },
      h('h2', null, 'Soil tips for this bed'),
      h('p', null, soilTips(findBed()).join(' ')),
      h('a', { class: 'yard-link', href: '#/guides' }, 'Read the soil guides')));
  }

  function add(plant) {
    const ok = store.update((st) => {
      st.myPlants.push({
        uid: store.uid('mp'), plantId: plant.id, bedId, status: 'planned', plantedOn: null, qty: 1, notes: '', addedOn: toISO(today()),
      });
    });
    toast(ok ? `Added to ${findBed().name}` : 'This phone is out of space, so that was not saved');
  }

  function edit(draft) {
    const bed = findBed();
    sheet = openBedSheet({
      bed: { ...bed, ...draft },
      isNew: false,
      onSave(values) { saveDetails(store, bedId, values); pickIdeas(); drawIdeas(); toast('Bed saved'); },
      onMove(values) { saveDetails(store, bedId, values); moveBedOnMap(bedId, navigate); },
      async onDelete(values) {
        if (await deleteBed(store, bed)) navigate('#/yard');
        else if (root.contains(top)) edit(values);
      },
    });
  }

  function drawAll() {
    if (!findBed()) return;   // just deleted; the address is about to change
    drawTop();
    drawGrowing();
    drawIdeas();
    drawTips();
  }

  pickIdeas();
  drawAll();
  const unsubscribe = store.subscribe(drawAll);
  return () => {
    unsubscribe();
    if (sheet) sheet.close();
  };
}

const icon = (plant, size) => {
  const img = plantIcon(plant.id, { size, category: plant.category });
  img.classList.add('marker__icon');
  return img;
};

function describe({ qty, status }) {
  const what = status === 'growing' ? 'Growing' : 'Planned';
  return qty > 1 ? `${what}, ${qty} plants` : what;
}
