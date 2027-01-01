// The sheet where she describes a bed, and the shared "delete this bed" question.

import { h, openSheet, confirmSheet, toast } from '../../ui.js';
import { guessSun } from '../../engine/recommend.js';
import { effectiveSoil, testToSave } from '../../engine/soil.js';
import { guessArea, hiddenThings, onPatio } from './geometry.js';
import { soilForm } from './soil-form.js';
import { SUN, KIND, AREA, DRAINAGE, SOIL, STATUS, isPlanned } from './words.js';

const pairs = (words) => Object.entries(words).map(([value, label]) => ({ value, label }));
const SUN_HOURS = { full: '6 or more hours', part: '3 to 6 hours', shade: 'Under 3 hours' };

/** A row of choices. Call .show(value) on the result to move the highlight. */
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
  const el = h('div', { class: 'field', role: 'group', 'aria-labelledby': id },
    h('span', { class: 'field__label', id }, label),
    hint && h('span', { class: 'field__hint' }, hint),
    h('div', { class: 'segmented yard-seg' }, buttons));
  el.show = (v) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].value === v)));
  return el;
}

/** Details a brand-new bed starts with, guessed from where it sits and from her soil test. */
export function newBedDefaults(rect, state) {
  const bed = {
    ...rect, name: '', status: 'existing', area: guessArea(rect), kind: onPatio(rect) ? 'container' : 'in-ground',
    sun: guessSun(rect.x, rect.y, rect.w, rect.h, hiddenThings(state)), drainage: 'average', soil: 'unknown', notes: '',
  };
  const { soil, drainage } = effectiveSoil(bed, state);
  return { ...bed, soil, drainage };
}

/**
 * @param {{ bed: object, isNew: boolean, state: object, focus?: 'name'|'soil', onSave(values), onMove?(values), onDelete?(values), onDismiss?(), onOpenPage?() }} opts
 * state: store.getState(). focus: go straight to the name, or open the soil test.
 * onDismiss runs when the sheet is closed without choosing anything.
 */
export function openBedSheet({ bed, isNew, state, focus, onSave, onMove, onDelete, onDismiss, onOpenPage }) {
  const values = { ...bed, status: isPlanned(bed) ? 'planned' : 'existing' };
  let handled = false;
  const finish = (fn) => () => {
    handled = true;
    sheet.close();
    fn({ ...values, name: values.name.trim(), notes: values.notes.trim() });
  };

  const guess = guessSun(bed.x, bed.y, bed.w, bed.h, hiddenThings(state));
  const sunHint = guess === values.sun
    ? 'Our guess from where it sits. Change it if you know better.'
    : `From where it sits, our guess would be ${SUN[guess].toLowerCase()}. You know best.`;

  const nameInput = h('input', { class: 'input', type: 'text', maxlength: 40, value: values.name, autocomplete: 'off', oninput() { values.name = this.value; } });

  // A new bed in the ground starts with what the yard's soil test says. That only makes sense in the ground,
  // so follow the kind of bed until she answers for herself.
  const fromTest = isNew && values.kind === 'in-ground' && (values.soil !== 'unknown' || values.drainage !== 'average')
    ? { soil: values.soil, drainage: values.drainage } : null;
  const chosen = { soil: false, drainage: false };
  const followKind = () => {
    if (!fromTest) return;
    const inGround = values.kind === 'in-ground';
    if (!chosen.soil) { values.soil = inGround ? fromTest.soil : 'unknown'; soilSelect.value = values.soil; }
    if (!chosen.drainage) { values.drainage = inGround ? fromTest.drainage : 'average'; drainage.show(values.drainage); }
  };
  const drainage = segmented({
    label: 'After a heavy rain, the soil', options: pairs(DRAINAGE), value: values.drainage,
    onPick: (v) => { values.drainage = v; chosen.drainage = true; },
  });
  const soilSelect = h('select', { class: 'select', onchange() { values.soil = this.value; chosen.soil = true; } },
    pairs(SOIL).map((o) => h('option', { value: o.value, selected: o.value === values.soil }, o.label)));

  const ownSoil = h('details', { class: 'yard-ownsoil', open: focus === 'soil' },
    h('summary', null, 'This bed has its own soil test'),
    h('p', { class: 'muted' }, 'Fill this in if you tested this bed by itself. Anything you skip comes from My soil, for beds in the ground.'),
    soilForm({ value: bed.soilTest, onChange(test) { values.soilTest = testToSave(test); } }));

  const sheet = openSheet({
    title: isNew ? 'About this bed' : 'Bed details',
    content: [
      onOpenPage && h('button', { class: 'btn btn--block yard-sheet__open', type: 'button', onclick: finish(onOpenPage) }, 'See plants for this bed'),
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, 'Name this bed'),
        h('span', { class: 'field__hint' }, 'For example Tomato bed or Front porch pots. You can change it any time.'),
        nameInput),
      segmented({
        label: 'Is this bed already in your yard?', options: pairs(STATUS), value: values.status,
        onPick: (v) => { values.status = v; },
      }),
      segmented({
        label: 'How much sun does it get?', hint: sunHint, value: values.sun,
        options: pairs(SUN).map((o) => ({ ...o, small: SUN_HOURS[o.value] })),
        onPick: (v) => { values.sun = v; },
      }),
      segmented({ label: 'What kind of bed is it?', options: pairs(KIND), value: values.kind, onPick: (v) => { values.kind = v; followKind(); } }),
      segmented({ label: 'Where is it?', options: pairs(AREA), value: values.area, onPick: (v) => { values.area = v; } }),
      drainage,
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, 'Soil'),
        h('span', { class: 'field__hint' }, fromTest ? 'Filled in from your soil test. Change it if this bed is different.' : 'Most yards around here have heavy clay.'),
        soilSelect),
      ownSoil,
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
  if (focus === 'name') { nameInput.focus(); nameInput.select(); }
  if (focus === 'soil') ownSoil.scrollIntoView();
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
    for (const key of ['status', 'area', 'kind', 'sun', 'drainage', 'soil', 'notes']) saved[key] = values[key];
    saved.soilTest = values.soilTest || null;
    if (values.name) saved.name = values.name;
  });
}
