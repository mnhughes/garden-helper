// My plants tab: form controls and the "Add to my plants" and "Add your own plant" sheets.

import { h, openSheet, toast, toISO, today } from '../../ui.js';
import { CATEGORIES } from '../../data/plants.js';
import { LIGHT_SHORT, STATUS_LABEL, bedFits, save } from './shared.js';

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
  const options = fits.map(({ bed, fit }) => [bed.id, fit ? `${bed.name} (${fit.label.toLowerCase()})` : bed.name]);
  const known = fits.some(({ bed }) => bed.id === value);
  return select([['', 'Decide later'], ...options], known ? value : '', (id) => onChange(id || null));
}

// ---------- Sheets ----------

/** "Add to my plants" for a library plant or one of her own. */
export function openAddSheet({ plant, store, onAdded }) {
  const draft = { qty: 1, status: 'planned', plantedOn: null, bedId: null, notes: '' };
  const fits = bedFits(plant, store.getState());

  const planted = dateField('Date planted', null, (v) => { draft.plantedOn = v; });
  planted.hidden = true;
  const fitNote = h('p', { class: 'plants-fit-note', 'aria-live': 'polite' });
  fitNote.hidden = true;

  const content = h('form', { id: 'plants-add-form', onsubmit: submit },
    groupField('How many', stepper(1, (n) => { draft.qty = n; })),
    groupField('Is it planted yet?', segmented([['planned', 'Planned'], ['growing', 'Already growing']], 'planned', (v) => {
      draft.status = v;
      planted.hidden = v !== 'growing';
    })),
    planted,
    fits.length
      ? field('Which bed', bedSelect(fits, '', (id) => {
        draft.bedId = id;
        const chosen = fits.find((f) => f.bed.id === id);
        fitNote.textContent = chosen ? chosen.note : '';
        fitNote.hidden = !fitNote.textContent;
      }), 'The best spots for this plant are listed first.')
      : h('p', { class: 'muted' }, 'You have not added any beds yet. You can choose a spot later.'),
    fitNote,
    field('Notes', textarea('', (v) => { draft.notes = v; }, 'Variety, color, where you bought it')));

  const sheet = openSheet({
    title: `Add ${plant.name}`,
    content,
    footer: h('button', { class: 'btn btn--primary', type: 'submit', form: 'plants-add-form' }, 'Add to my plants'),
  });

  function submit(e) {
    e.preventDefault();
    const entry = newEntry(store, plant.id, {
      ...draft,
      notes: draft.notes.trim(),
      plantedOn: draft.status === 'growing' ? draft.plantedOn : null,
    });
    const ok = save(store, (s) => { s.myPlants.push(entry); });
    sheet.close();
    if (ok) toast('Added to your plants');
    onAdded(entry);
  }
}

function newEntry(store, plantId, values = {}) {
  return {
    uid: store.uid('mp'), plantId, bedId: null, status: 'planned', plantedOn: null, qty: 1, notes: '',
    addedOn: toISO(today()), ...values,
  };
}

/** Create a plant that is not in the library, or change one she made. */
export function openCustomSheet({ store, name = '', existing = null, onSaved }) {
  const draft = existing
    ? { ...existing, sun: [...(existing.sun || [])] }
    : { name, category: 'vegetable', sun: ['full'], water: 'medium', notes: '' };

  const error = h('span', { class: 'plants-error', id: 'plants-name-error', role: 'alert' });
  const nameInput = h('input', {
    class: 'input', type: 'text', value: draft.name, autocomplete: 'off', 'aria-describedby': 'plants-name-error',
    oninput: () => { draft.name = nameInput.value; error.textContent = ''; },
  });
  const light = h('div', { class: 'row row--wrap' }, ['full', 'part', 'shade'].map((id) => {
    const btn = h('button', {
      class: 'chip chip--toggle plants-toggle', type: 'button', 'aria-pressed': String(draft.sun.includes(id)),
      onclick: () => {
        draft.sun = ['full', 'part', 'shade'].filter((s) => (s === id ? !draft.sun.includes(s) : draft.sun.includes(s)));
        btn.setAttribute('aria-pressed', String(draft.sun.includes(id)));
      },
    }, LIGHT_SHORT[id]);
    return btn;
  }));

  const content = h('form', { id: 'plants-custom-form', novalidate: true, onsubmit: submit },
    field('Name', nameInput), error,
    field('What kind of plant is it?', select(CATEGORIES.map((c) => [c.id, c.label]), draft.category, (v) => { draft.category = v; })),
    groupField('How much light does it like?', light, 'Check the plant label. Choose more than one if it is not fussy.'),
    groupField('How much water?', segmented([['low', 'A little'], ['medium', 'Medium'], ['high', 'A lot']], draft.water, (v) => { draft.water = v; })),
    existing ? null : field('Notes', textarea('', (v) => { draft.notes = v; }, 'Anything from the label worth keeping')));

  const sheet = openSheet({
    title: existing ? 'Change plant details' : 'Add your own plant',
    content,
    footer: h('button', { class: 'btn btn--primary', type: 'submit', form: 'plants-custom-form' }, existing ? 'Save changes' : 'Add to my plants'),
  });

  function submit(e) {
    e.preventDefault();
    const clean = { ...draft, name: draft.name.trim(), notes: (draft.notes || '').trim() };
    if (!clean.name) {
      error.textContent = 'Give the plant a name first.';
      nameInput.focus();
      return;
    }
    let ok;
    let entry = null;
    if (existing) {
      ok = save(store, (s) => { Object.assign(s.customPlants.find((p) => p.id === existing.id) || {}, clean); });
    } else {
      const plant = { id: store.uid('custom'), ...clean };
      entry = newEntry(store, plant.id, { notes: clean.notes });
      ok = save(store, (s) => { s.customPlants.push(plant); s.myPlants.push(entry); });
    }
    sheet.close();
    if (ok) toast(existing ? 'Changes saved' : 'Added to your plants');
    if (onSaved) onSaved(entry);
  }
}

export const STATUS_OPTIONS = Object.entries(STATUS_LABEL);
