// #/plants/mine/<uid>: one of her plants, with its details to change and the advice for it below.

import { h, confirmSheet, mount, openSheet, toast } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { backLink, bedFits, fitChip, notFound, save } from './shared.js';
import { STATUS_OPTIONS, bedSelect, dateField, field, groupField, openCustomSheet, segmented, stepper, textarea } from './forms.js';
import { hero, plantSections } from './detail.js';

const NOTES_DELAY = 500;

export function renderMine(root, { route, store, navigate }) {
  const uid = route.params[1];
  const find = (state) => state.myPlants.find((p) => p.uid === uid);

  // Her own edits save straight away without redrawing, so the keyboard and the control she is using stay put.
  let editing = false;
  let removed = false;
  function change(fn) {
    editing = true;
    save(store, (s) => { const entry = find(s); if (entry) fn(entry); });
    editing = false;
  }

  let notesTimer = null;
  let pendingNotes = null;
  function flushNotes() {
    clearTimeout(notesTimer);
    if (pendingNotes === null || removed) return;
    const notes = pendingNotes;
    pendingNotes = null;
    change((e) => { e.notes = notes; });
  }

  function draw() {
    const state = store.getState();
    const entry = find(state);
    const plant = entry && resolvePlant(entry.plantId, state.customPlants);
    if (!plant) {
      mount(root, notFound('#/plants', 'My plants'));
      return;
    }

    const planted = dateField('Date planted', entry.plantedOn, (v) => change((e) => { e.plantedOn = v; }));
    planted.hidden = entry.status === 'planned';
    const bedSlot = h('div');
    const drawBed = () => mount(bedSlot, bedControls(plant));
    drawBed();

    mount(root,
      backLink('#/plants', 'My plants'),
      hero(plant),
      h('section', { class: 'section card plants-mine' },
        h('h2', null, 'In your garden'),
        groupField('How is it going?', segmented(STATUS_OPTIONS, entry.status, (v) => {
          flushNotes();
          change((e) => { e.status = v; });
          draw(); // the planting dates below read differently once it is growing
        })),
        planted,
        groupField('How many', stepper(entry.qty || 1, (n) => change((e) => { e.qty = n; }))),
        bedSlot,
        field('Notes', textarea(entry.notes, (v) => {
          pendingNotes = v;
          clearTimeout(notesTimer);
          notesTimer = setTimeout(flushNotes, NOTES_DELAY);
        }, 'Variety, color, how it did this year'))),
      plantSections(plant, state, { inGround: entry.status === 'growing' }),
      h('div', { class: 'section plants-remove' },
        plant.custom ? h('button', { class: 'btn', type: 'button', onclick: editCustom }, 'Change plant details') : null,
        h('button', { class: 'btn btn--danger', type: 'button', onclick: () => remove(plant) }, 'Remove from my plants')));

    function bedControls() {
      const now = store.getState();
      const mine = find(now);
      const fits = bedFits(plant, now, uid);
      if (!fits.length) {
        return h('div', { class: 'field' },
          h('span', { class: 'field__label' }, 'Bed'),
          h('p', { class: 'muted' }, 'You have not added any beds yet.'),
          h('a', { class: 'btn', href: '#/yard' }, 'Add beds to the map'));
      }
      const current = fits.find((f) => f.bed.id === mine.bedId);
      const setBed = (id) => { change((e) => { e.bedId = id; }); drawBed(); };
      return h('div', { class: 'field' },
        field('Bed', bedSelect(fits, mine.bedId, setBed)),
        current && current.note ? h('p', { class: 'plants-fit-note' }, current.note) : null,
        fits.some((f) => f.fit)
          ? h('button', { class: 'btn', type: 'button', onclick: () => suggestSpot(fits, mine.bedId, setBed) }, 'Suggest a spot') : null);
    }
  }

  function suggestSpot(fits, currentId, setBed) {
    const sheet = openSheet({
      title: 'Suggest a spot',
      content: h('div', { class: 'plants-list' }, fits.map(({ bed, fit, note }) => h('div', { class: 'card plants-spot' },
        h('div', { class: 'row row--between row--wrap' }, h('h3', null, bed.name), fitChip(fit)),
        note ? h('p', null, note) : null,
        bed.id === currentId
          ? h('p', { class: 'muted' }, 'It is here now.')
          : h('button', { class: 'btn', type: 'button', onclick: () => { sheet.close(); setBed(bed.id); toast(`Moved to ${bed.name}`); } }, 'Put it here')))),
    });
  }

  function editCustom() {
    flushNotes();
    const state = store.getState();
    const existing = state.customPlants.find((p) => p.id === find(state).plantId);
    openCustomSheet({ store, existing });
  }

  async function remove(plant) {
    const yes = await confirmSheet({
      title: `Remove ${plant.name}?`,
      message: 'This takes it off your list, along with its dates and notes. It cannot be undone.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!yes) return;
    removed = true;
    editing = true;
    const ok = save(store, (s) => {
      s.myPlants = s.myPlants.filter((p) => p.uid !== uid);
      // A plant she made herself goes too, once nothing in the garden uses it.
      if (plant.custom && !s.myPlants.some((p) => p.plantId === plant.id)) {
        s.customPlants = s.customPlants.filter((p) => p.id !== plant.id);
      }
    });
    if (ok) toast(`${plant.name} removed`);
    navigate('#/plants');
  }

  draw();
  window.addEventListener('pagehide', flushNotes);
  const unsubscribe = store.subscribe(() => { if (!editing) draw(); });
  return () => {
    unsubscribe();
    window.removeEventListener('pagehide', flushNotes);
    flushNotes();
  };
}
