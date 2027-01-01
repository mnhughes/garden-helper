// The sheet where she describes a bed, and the shared "delete this bed" question.

import { h, openSheet, confirmSheet, toast } from '../../ui.js';
import { guessSun } from '../../engine/recommend.js';
import { guessArea } from './geometry.js';
import { SUN, KIND, AREA, DRAINAGE, SOIL } from './words.js';

const pairs = (words) => Object.entries(words).map(([value, label]) => ({ value, label }));
const SUN_HOURS = { full: '6 or more hours', part: '3 to 6 hours', shade: 'Under 3 hours' };

function segmented({ label, hint, options, value, onPick }) {
  const id = `yard-${label.toLowerCase().replace(/\W+/g, '-')}`;
  const buttons = options.map((o) => h('button', {
    type: 'button',
    'aria-pressed': String(o.value === value),
    onclick() {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === this)));
      onPick(o.value);
    },
  }, o.label, o.small && h('span', { class: 'yard-seg__small' }, o.small)));
  return h('div', { class: 'field', role: 'group', 'aria-labelledby': id },
    h('span', { class: 'field__label', id }, label),
    hint && h('span', { class: 'field__hint' }, hint),
    h('div', { class: 'segmented yard-seg' }, buttons));
}

/** Details a brand-new bed starts with, guessed from where it sits. */
export function newBedDefaults(rect) {
  return {
    ...rect, name: '', area: guessArea(rect), kind: 'in-ground', sun: guessSun(rect.x, rect.y, rect.w, rect.h),
    drainage: 'average', soil: 'unknown', notes: '',
  };
}

/**
 * @param {{ bed: object, isNew: boolean, onSave(values), onMove?(values), onDelete?(values), onDismiss?(), onOpenPage?() }} opts
 * onDismiss runs when the sheet is closed without choosing anything.
 */
export function openBedSheet({ bed, isNew, onSave, onMove, onDelete, onDismiss, onOpenPage }) {
  const values = { ...bed };
  let handled = false;
  const finish = (fn) => () => {
    handled = true;
    sheet.close();
    fn({ ...values, name: values.name.trim(), notes: values.notes.trim() });
  };

  const guess = guessSun(bed.x, bed.y, bed.w, bed.h);
  const sunHint = guess === values.sun
    ? 'Our guess from where it sits. Change it if you know better.'
    : `From where it sits, our guess would be ${SUN[guess].toLowerCase()}. You know best.`;

  const sheet = openSheet({
    title: isNew ? 'About this bed' : 'Bed details',
    content: [
      onOpenPage && h('button', { class: 'btn btn--block yard-sheet__open', type: 'button', onclick: finish(onOpenPage) }, 'See plants for this bed'),
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, 'Name'),
        h('input', { class: 'input', type: 'text', maxlength: 40, placeholder: 'Tomato bed', value: values.name, autocomplete: 'off', oninput() { values.name = this.value; } })),
      segmented({
        label: 'How much sun does it get?', hint: sunHint, value: values.sun,
        options: pairs(SUN).map((o) => ({ ...o, small: SUN_HOURS[o.value] })),
        onPick: (v) => { values.sun = v; },
      }),
      segmented({ label: 'What kind of bed is it?', options: pairs(KIND), value: values.kind, onPick: (v) => { values.kind = v; } }),
      segmented({ label: 'Where is it?', options: pairs(AREA), value: values.area, onPick: (v) => { values.area = v; } }),
      segmented({ label: 'After a heavy rain, the soil', options: pairs(DRAINAGE), value: values.drainage, onPick: (v) => { values.drainage = v; } }),
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, 'Soil'),
        h('span', { class: 'field__hint' }, 'Most yards around here have heavy clay.'),
        h('select', { class: 'select', onchange() { values.soil = this.value; } },
          pairs(SOIL).map((o) => h('option', { value: o.value, selected: o.value === values.soil }, o.label)))),
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, 'Notes'),
        (() => {
          const area = h('textarea', { class: 'textarea', rows: 3, oninput() { values.notes = this.value; } });
          area.value = values.notes;
          return area;
        })()),
      (onMove || onDelete) && h('div', { class: 'yard-sheet__more' },
        onMove && h('button', { class: 'btn', type: 'button', onclick: finish(onMove) }, 'Move or resize'),
        onDelete && h('button', { class: 'btn btn--danger', type: 'button', onclick: finish(onDelete) }, 'Delete this bed')),
    ],
    footer: h('button', { class: 'btn btn--primary', type: 'button', onclick: finish(onSave) }, 'Save bed'),
    onClose: () => { if (!handled && onDismiss) onDismiss(); },
  });
  return sheet;
}

/** Ask first, then delete the bed and leave its plants without a bed. Resolves true if deleted. */
export async function deleteBed(store, bed) {
  const count = store.getState().myPlants.filter((p) => p.bedId === bed.id && p.status !== 'done').length;
  const yes = await confirmSheet({
    title: 'Delete this bed?',
    message: count
      ? `${bed.name} will come off the map. Its plants stay in My plants, without a bed.`
      : `${bed.name} will come off the map.`,
    confirmLabel: 'Delete bed',
    danger: true,
  });
  if (!yes) return false;
  store.update((st) => {
    st.beds = st.beds.filter((b) => b.id !== bed.id);
    for (const p of st.myPlants) if (p.bedId === bed.id) p.bedId = null;
  });
  toast('Bed deleted');
  return true;
}

/** Write a bed's details (not its position) back to saved data. */
export function saveDetails(store, id, values) {
  store.update((st) => {
    const saved = st.beds.find((b) => b.id === id);
    if (!saved) return;
    for (const key of ['area', 'kind', 'sun', 'drainage', 'soil', 'notes']) saved[key] = values[key];
    if (values.name) saved.name = values.name;
  });
}
