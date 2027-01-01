// My plants tab: form controls and the "Add to my plants" and "Add your own plant" sheets.

import { addDays, h, mount, openSheet, toast, toISO, today } from '../../ui.js';
import { CATEGORIES } from '../../data/plants.js';
import { LIGHT_SHORT, bedFits, canSettleIn, clashNotice, clashWords, save, stageOptions } from './shared.js';

// ---------- Controls ----------

/** A label above one input, select or textarea. */
export function field(label, control, hint) {
  return h('label', { class: 'field' },
    h('span', { class: 'field__label' }, label),
    hint ? h('span', { class: 'field__hint' }, hint) : null,
    control);
}

/** A label above a group of buttons. */
export function groupField(label, control, hint) {
  return h('div', { class: 'field', role: 'group', 'aria-label': label },
    h('span', { class: 'field__label' }, label),
    hint ? h('span', { class: 'field__hint' }, hint) : null,
    control);
}

export function segmented(options, value, onChange) {
  const buttons = options.map(([id, label]) => h('button', {
    type: 'button',
    'aria-pressed': String(id === value),
    onclick: () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === buttons[options.findIndex((o) => o[0] === id)]));
      onChange(id);
    },
  }, label));
  return h('div', { class: 'segmented plants-segmented' }, buttons);
}

/** Answer buttons that wrap onto as many lines as they need. options: [[value, label]]. */
export function choices(options, value, onChange) {
  const buttons = options.map(([id, label]) => h('button', {
    class: 'chip chip--toggle plants-choice', type: 'button', 'aria-pressed': String(id === value),
    onclick: () => { pressOnly(buttons, options, id); onChange(id); },
  }, label));
  return h('div', { class: 'plants-choices' }, buttons);
}

/** A stacked list of answers, full width, each with an optional second line. options: [[value, label, hint]]. */
export function stacked(options, value, onChange) {
  const buttons = options.map(([id, label, hint]) => h('button', {
    class: 'plants-option', type: 'button', 'aria-pressed': String(id === value),
    onclick: () => { pressOnly(buttons, options, id); onChange(id); },
  }, h('span', { class: 'plants-option__label' }, label), hint ? h('span', { class: 'plants-option__hint' }, hint) : null));
  return h('div', { class: 'plants-options' }, buttons);
}

function pressOnly(buttons, options, id) {
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === id)));
}

/** Light needs: any mix of the three, kept in order. */
export function lightChoices(value, onChange) {
  const ids = ['full', 'part', 'shade'];
  let sun = value;
  return h('div', { class: 'plants-choices' }, ids.map((id) => {
    const btn = h('button', {
      class: 'chip chip--toggle plants-choice', type: 'button', 'aria-pressed': String(sun.includes(id)),
      onclick: () => {
        sun = ids.filter((s) => (s === id) !== sun.includes(s));
        btn.setAttribute('aria-pressed', String(sun.includes(id)));
        onChange(sun);
      },
    }, LIGHT_SHORT[id]);
    return btn;
  }));
}

export const LIGHT_HINT = 'Check the plant label. Choose more than one if it is not fussy.';
export const WATER_OPTIONS = [['low', 'A little'], ['medium', 'Medium'], ['high', 'A lot']];
export const CATEGORY_OPTIONS = CATEGORIES.map((c) => [c.id, c.label]);

export function stepper(value, onChange) {
  let n = value;
  const count = h('output', { class: 'plants-stepper__count' }, String(n));
  const less = h('button', { class: 'plants-stepper__btn', type: 'button', 'aria-label': 'One fewer', onclick: () => set(n - 1) }, '−');
  const more = h('button', { class: 'plants-stepper__btn', type: 'button', 'aria-label': 'One more', onclick: () => set(n + 1) }, '+');
  less.disabled = n <= 1;
  function set(next) {
    n = Math.max(1, next);
    count.textContent = String(n);
    less.disabled = n <= 1;
    onChange(n);
  }
  return h('div', { class: 'plants-stepper' }, less, count, more);
}

export function dateField(label, value, onChange) {
  const input = h('input', {
    class: 'input plants-date', type: 'date', value, max: toISO(today()), onchange: () => onChange(input.value || null),
  });
  const todayBtn = h('button', {
    class: 'btn', type: 'button', onclick: () => { input.value = toISO(today()); onChange(input.value); },
  }, 'Today');
  return h('div', { class: 'field plants-date-field' },
    h('label', null,
      h('span', { class: 'field__label' }, label),
      h('span', { class: 'field__hint' }, 'Leave it blank if you are not sure.'),
      input),
    h('div', { class: 'plants-date__today' }, todayBtn));
}

export function textarea(value, oninput, placeholder) {
  const el = h('textarea', { class: 'textarea', placeholder, oninput: () => oninput(el.value) });
  el.value = value || '';
  return el;
}

export function select(options, value, onChange) {
  const el = h('select', { class: 'select', onchange: () => onChange(el.value) },
    options.map(([id, label]) => h('option', { value: id }, label)));
  el.value = value;
  return el;
}

/** Options for choosing a bed: best fit first, then "Decide later". */
export function bedSelect(fits, value, onChange) {
  const options = fits.map(({ bed, fit, clashes }) => {
    const verdict = clashes.length ? `not ideal: ${clashWords(clashes)}` : fit && fit.label.toLowerCase();
    const extra = [bed.status === 'planned' ? 'planned' : null, verdict].filter(Boolean);
    return [bed.id, extra.length ? `${bed.name} (${extra.join(', ')})` : bed.name];
  });
  const known = fits.some(({ bed }) => bed.id === value);
  return select([['', 'Decide later'], ...options], known ? value : '', (id) => onChange(id || null));
}

// ---------- Sheets ----------

/** "Add to my plants" for a library plant or one of her own. */
export function openAddSheet({ plant, store, onAdded }) {
  const draft = { qty: 1, status: 'planned', age: 'new', startedOn: null, plantedOn: null, bedId: null, notes: '' };
  const fits = bedFits(plant, store.getState());

  const planted = dateField('Date planted', null, (v) => { draft.plantedOn = v; });
  const age = groupField('How long has it been there?', choices([['new', 'Planted this year'], ['year', 'A year or two'], ['long', 'Longer']], 'new', (v) => {
    draft.age = v;
    showDates();
  }));
  const sown = dateField('Date sown', null, (v) => { draft.startedOn = v; });
  // An older plant is added without a date: she may well not know it.
  const asksAge = canSettleIn(plant);
  function showDates() {
    const growing = draft.status === 'growing';
    age.hidden = !growing || !asksAge;
    planted.hidden = !growing || (asksAge && draft.age !== 'new');
    sown.hidden = draft.status !== 'started';
  }
  showDates();
  const fitNote = h('p', { class: 'plants-fit-note', 'aria-live': 'polite' });
  fitNote.hidden = true;
  const clash = h('div', { class: 'plants-clash-slot' });

  const content = h('form', { id: 'plants-add-form', onsubmit: submit },
    groupField('Where is it now?', stacked(stageOptions(plant).filter(([id]) => id !== 'done'), 'planned', (v) => {
      draft.status = v;
      showDates();
    })),
    sown,
    age,
    planted,
    groupField('How many', stepper(1, (n) => { draft.qty = n; })),
    fits.length
      ? field('Which bed', bedSelect(fits, '', (id) => {
        draft.bedId = id;
        const chosen = fits.find((f) => f.bed.id === id);
        fitNote.textContent = chosen ? chosen.note : '';
        fitNote.hidden = !fitNote.textContent;
        mount(clash, clashNotice(plant, chosen && chosen.clashes));
      }), 'The best spots for this plant are listed first.')
      : h('p', { class: 'muted' }, 'You have not added any beds yet. You can choose a spot later.'),
    clash,
    fitNote,
    field('Notes', textarea('', (v) => { draft.notes = v; }, 'Variety, color, where you bought it')));

  const sheet = openSheet({
    title: `Add ${plant.name}`,
    content,
    footer: h('button', { class: 'btn btn--primary', type: 'submit', form: 'plants-add-form' }, 'Add to my plants'),
  });

  function submit(e) {
    e.preventDefault();
    const { age: howLong, ...values } = draft;
    const older = draft.status === 'growing' && asksAge && howLong !== 'new' ? howLong : null;
    const entry = newEntry(store, plant.id, {
      ...values,
      ...(older === 'long' ? { established: true } : null),
      notes: draft.notes.trim(),
      startedOn: draft.status === 'started' ? draft.startedOn : null,
      plantedOn: older ? (older === 'year' ? aYearAgo() : null) : draft.status === 'growing' ? draft.plantedOn : null,
    });
    const ok = save(store, (s) => { s.myPlants.push(entry); });
    sheet.close();
    if (ok) toast('Added to your plants');
    onAdded(entry);
  }
}

/** The best guess for "a year or two" ago. */
const aYearAgo = () => toISO(addDays(today(), -365));

function newEntry(store, plantId, values = {}) {
  return {
    uid: store.uid('mp'), plantId, bedId: null, status: 'planned', startedOn: null, plantedOn: null, qty: 1, notes: '',
    addedOn: toISO(today()), ...values,
  };
}

/** Create a plant that is not in the library. Only the basics: the rest is added on the plant's own page. */
export function openCustomSheet({ store, name = '', onSaved }) {
  const draft = { name, category: 'vegetable', sun: ['full'], water: 'medium', notes: '' };

  const error = h('span', { class: 'plants-error', id: 'plants-name-error', role: 'alert' });
  const nameInput = h('input', {
    class: 'input', type: 'text', value: draft.name, autocomplete: 'off', 'aria-describedby': 'plants-name-error',
    oninput: () => { draft.name = nameInput.value; error.textContent = ''; },
  });

  const content = h('form', { id: 'plants-custom-form', novalidate: true, onsubmit: submit },
    field('Name', nameInput), error,
    field('What type of plant is it?', select(CATEGORY_OPTIONS, draft.category, (v) => { draft.category = v; })),
    groupField('How much light does it like?', lightChoices(draft.sun, (v) => { draft.sun = v; }), LIGHT_HINT),
    groupField('How much water?', segmented(WATER_OPTIONS, draft.water, (v) => { draft.water = v; })),
    field('Notes', textarea('', (v) => { draft.notes = v; }, 'Anything from the label worth keeping')),
    h('p', { class: 'muted' }, 'Next, you can add planting dates and reminders.'));

  const sheet = openSheet({
    title: 'Add your own plant',
    content,
    footer: h('button', { class: 'btn btn--primary', type: 'submit', form: 'plants-custom-form' }, 'Add to my plants'),
  });

  function submit(e) {
    e.preventDefault();
    const plant = { id: store.uid('custom'), ...draft, name: draft.name.trim(), notes: draft.notes.trim() };
    if (!plant.name) {
      error.textContent = 'Give the plant a name first.';
      nameInput.focus();
      return;
    }
    const entry = newEntry(store, plant.id, { notes: plant.notes });
    const ok = save(store, (s) => { s.customPlants.push(plant); s.myPlants.push(entry); });
    sheet.close();
    if (ok) toast('Added to your plants');
    onSaved(entry);
  }
}
