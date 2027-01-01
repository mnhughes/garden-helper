// #/yard/bed/<bedId>: what grows in one bed, what else could, and how to look after its soil.

import { h, mount, openSheet, plantIcon, toast, toISO, today } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { bedContext, scorePlantForBed, suggestPlantsForBed } from '../../engine/recommend.js';
import { clashPairs, clashSentence, clashesWith } from '../../engine/companions.js';
import { effectiveSoil, hasResults, plantSoilNote, soilAdvice } from '../../engine/soil.js';
import { adviceList } from './soil-form.js';
import { miniMap } from './map.js';
import { STATUS_LABEL } from '../plants/shared.js';
import { bedChips, moveBedOnMap } from './map-page.js';
import { deleteBed, openBedSheet, saveDetails } from './bed-sheet.js';
import { beforePlanting, isPlanned, soilTips } from './words.js';

const FILTERS = [
  { label: 'All', category: null },
  { label: 'Vegetables', category: 'vegetable' },
  { label: 'Herbs', category: 'herb' },
  { label: 'Fruit', category: 'fruit' },
  { label: 'Flowers', category: ['annual', 'perennial', 'bulb'] },
  { label: 'Shrubs and trees', category: ['shrub', 'tree'] },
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
      h('div', { class: 'yard-top' },
        h('h1', { class: 'page-title yard-bedname' }, bed.name),
        h('button', { class: 'btn btn--quiet', type: 'button', 'aria-label': `Rename ${bed.name}`, onclick: () => edit(null, 'name') }, 'Rename')),
      bedChips(bed),
      isPlanned(bed) && h('button', { class: 'btn btn--primary btn--block yard-built', type: 'button', onclick: built }, 'I have built this bed'),
      h('div', { class: 'yard-mini' }, miniMap(bed, store.getState(), Math.max(280, root.clientWidth - 32))),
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

    // A plant with its own notice above does not need a second line about the soil.
    const noted = new Set(struggling.map((m) => m.plant.id));
    const { test } = effectiveSoil(bed, state);
    const soilNote = (plant) => {
      if (noted.has(plant.id)) return null;
      noted.add(plant.id);
      return plantSoilNote(plant, test);
    };

    const clashes = clashPairs(bedId, state);
    mount(growing,
      h('h2', null, 'In this bed'),
      clashes.length > 0 && h('div', { class: 'notice yard-warning yard-clash' }, h('div', null,
        h('h3', null, 'Not good neighbors'),
        clashes.map(({ a, b }) => h('p', null, clashSentence(a.name, [b]))),
        h('p', null, 'It is your call. To separate them, tap Move out beside one of them.'))),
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
            }, 'Move out'))),
          h('p', { class: 'yard-soilnote' }, soilNote(plant)))))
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
    const bed = findBed();
    const { test, soil, drainage, note } = effectiveSoil(bed, store.getState());
    const planned = isPlanned(bed);
    mount(tips, h('div', { class: 'card yard-soil' },
      h('h2', null, planned ? 'Getting the soil ready' : 'Soil tips for this bed'),
      test
        ? [planned && h('p', null, beforePlanting(bed)), adviceList(soilAdvice(test, { bed }))]
        : h('p', null, soilTips({ ...bed, soil, drainage }).join(' ')),
      note && h('p', { class: 'muted' }, note),
      h('button', { class: 'btn btn--small yard-testbtn', type: 'button', onclick: () => edit(null, 'soil') },
        hasResults(bed.soilTest) ? 'Change this bed’s soil test' : 'Add a soil test for this bed'),
      h('div', { class: 'yard-links' },
        h('a', { class: 'yard-link', href: '#/yard/soil' }, 'My soil'),
        h('a', { class: 'yard-link', href: '#/guides' }, 'Read the soil guides'))));
  }

  /** Ask before putting bad partners together. Resolves true to go ahead. */
  function askAboutClash(message) {
    return new Promise((resolve) => {
      const close = (yes) => () => { resolve(yes); sheet.close(); };
      sheet = openSheet({
        title: 'Not a good neighbor for what is here',
        content: h('p', null, message),
        footer: [
          h('button', { class: 'btn', type: 'button', onclick: close(true) }, 'Add it anyway'),
          h('button', { class: 'btn btn--primary', type: 'button', onclick: close(false) }, 'Pick something else'),
        ],
        onClose: () => resolve(false),
      });
    });
  }

  async function add(plant) {
    const clashes = clashesWith(plant.id, bedId, store.getState());
    if (clashes.length && !(await askAboutClash(clashSentence(plant.name, clashes)))) return;
    if (!findBed()) return;
    const ok = store.update((st) => {
      st.myPlants.push({
        uid: store.uid('mp'), plantId: plant.id, bedId, status: 'planned', plantedOn: null, qty: 1, notes: '', addedOn: toISO(today()),
      });
    });
    toast(ok ? `Added to ${findBed().name}` : 'This phone is out of space, so that was not saved');
  }

  function built() {
    const ok = store.update((st) => { const saved = st.beds.find((b) => b.id === bedId); if (saved) saved.status = 'existing'; });
    toast(ok ? 'Moved to your beds' : 'This phone is out of space, so that was not saved');
  }

  function edit(draft, focus = null) {
    const bed = findBed();
    sheet = openBedSheet({
      bed: { ...bed, ...draft },
      isNew: false,
      state: store.getState(),
      focus,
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
  let lastWidth = root.clientWidth;
  const watcher = new ResizeObserver(() => {   // turning the phone turns the little map too
    if (root.clientWidth === lastWidth) return;
    lastWidth = root.clientWidth;
    if (findBed()) drawTop();
  });
  watcher.observe(root);
  return () => {
    watcher.disconnect();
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
  const what = STATUS_LABEL[status] || STATUS_LABEL.planned;
  return qty > 1 ? `${what}, ${qty} plants` : what;
}
