// The soil test questions, used for the whole yard (My soil) and for one bed. Every answer is optional.

import { h, toISO, today } from '../../ui.js';
import { cleanPh, cleanTest } from '../../engine/soil.js';

const PH_PICKS = [
  { value: 5.5, label: 'Acidic', hint: 'about 5.5' },
  { value: 6.3, label: 'Slightly acidic', hint: 'about 6.3' },
  { value: 7, label: 'Neutral', hint: 'about 7.0' },
  { value: 7.8, label: 'Alkaline', hint: 'about 7.8' },
];
const UNKNOWN = { value: null, label: 'I do not know' };
const AMOUNT = [{ value: 'low', label: 'Low' }, { value: 'ok', label: 'About right' }, { value: 'high', label: 'High' }, UNKNOWN];

let forms = 0;   // keeps ids apart if two forms are ever on screen

/** A set of answers with one picked at a time. Returns { el, show(value) }. */
function choices(current, options, onPick) {
  const buttons = options.map((o) => h('button', {
    type: 'button', class: 'yard-choice', onclick: () => { show(o.value); onPick(o.value); },
  }, h('span', { class: 'yard-choice__label' }, o.label), o.hint && h('span', { class: 'yard-choice__hint' }, o.hint)));
  const show = (value) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].value === value)));
  show(current);
  const tall = options.some((o) => o.hint && o.hint.length > 12);
  return { el: h('div', { class: `yard-choices${tall ? ' yard-choices--tall' : ''}` }, buttons), show };
}

/**
 * @param {{ value: object|null, onChange(test: object): void }} opts  onChange gets the whole test after every answer
 * @returns {HTMLElement}
 */
export function soilForm({ value, onChange }) {
  const test = cleanTest(value);
  forms += 1;
  const id = (name) => `yard-soil-${forms}-${name}`;
  const change = (key, v) => { test[key] = v; onChange({ ...test }); };

  const question = (name, title, hint, ...answer) => h('div', { class: 'yard-question', role: 'group', 'aria-labelledby': id(name) },
    h('h3', { id: id(name) }, title), hint && h('p', { class: 'yard-question__hint' }, hint), answer);
  const pick = (key, title, hint, options) => question(key, title, hint, choices(test[key], options, (v) => change(key, v)).el);

  // pH: a number, or a color from a kit
  const problem = h('p', { class: 'yard-question__problem', role: 'status' });
  const phInput = h('input', {
    class: 'input yard-ph', type: 'number', inputmode: 'decimal', min: 4, max: 9, step: 0.1, id: id('ph-number'),
    value: test.ph == null ? null : test.ph.toFixed(1),
    oninput() {
      const ph = cleanPh(this.value);
      problem.textContent = '';
      phChoices.show(ph);
      if (ph !== test.ph) change('ph', ph);
    },
    onchange() {
      if (this.validity.badInput || (this.value && cleanPh(this.value) == null)) {
        problem.textContent = 'Garden soil is between 4 and 9. Check the number and try again.';
      }
    },
  });
  const phChoices = choices(test.ph, [...PH_PICKS, UNKNOWN], (v) => {
    phInput.value = v == null ? '' : v.toFixed(1);
    problem.textContent = '';
    change('ph', v);
  });

  const date = h('input', {
    class: 'input', type: 'date', max: toISO(today()), value: test.testedOn, onchange() { change('testedOn', this.value || null); },
  });
  const notes = h('textarea', { class: 'textarea', rows: 3, oninput() { change('notes', this.value); } });
  notes.value = test.notes;

  return h('div', { class: 'yard-soilform' },
    question('ph', 'What is the pH?', 'This is how acidic or alkaline the soil is.',
      h('label', { class: 'yard-ph-row', for: id('ph-number') }, h('span', null, 'The number, if you have it'), phInput),
      problem, h('p', { class: 'yard-question__hint' }, 'Or the color on your kit:'), phChoices.el),
    pick('texture', 'What does the soil feel like?', 'Wet a handful, squeeze it into a ball, then push it out between your thumb and finger to make a ribbon.', [
      { value: 'clay', label: 'Clay', hint: 'Makes a ribbon longer than 2 inches. Sticky when wet.' },
      { value: 'clay-loam', label: 'Clay loam', hint: 'Makes a ribbon 1 to 2 inches long before it breaks.' },
      { value: 'loam', label: 'Loam', hint: 'Holds a ball, but the ribbon breaks before 1 inch.' },
      { value: 'sandy-loam', label: 'Sandy loam', hint: 'Feels gritty. Makes a ball that falls apart when you poke it.' },
      { value: 'sand', label: 'Sand', hint: 'Will not hold together at all.' },
      UNKNOWN,
    ]),
    pick('drainageTest', 'How fast does it drain?', 'Dig a hole a foot deep, fill it with water and let it drain. Then fill it again and time it.', [
      { value: 'fast', label: 'Under 4 hours', hint: 'The water drops more than 3 inches an hour.' },
      { value: 'good', label: 'Within a day', hint: 'About 1 to 3 inches an hour is ideal.' },
      { value: 'slow', label: 'Still holding water after a day', hint: 'The water drops much less than 1 inch an hour.' },
      UNKNOWN,
    ]),
    pick('organic', 'How much organic matter?', 'Lab reports give this as a percentage.', [
      { value: 'low', label: 'Low', hint: 'under 2%' }, { value: 'medium', label: 'Medium', hint: '2 to 5%' },
      { value: 'high', label: 'High', hint: 'over 5%' }, UNKNOWN,
    ]),
    pick('phosphorus', 'Phosphorus (P)', 'From a lab report.', AMOUNT),
    pick('potassium', 'Potassium (K)', 'From a lab report.', AMOUNT),
    pick('source', 'Where did the results come from?', null, [
      { value: 'home', label: 'A home kit or test' }, { value: 'lab', label: 'A soil lab' }, UNKNOWN,
    ]),
    h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Date of the test'), date),
    h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Notes about the soil test'), notes));
}

/** The advice as a list: a short heading and a sentence or two each. */
export const adviceList = (items) => h('ul', { class: 'yard-advice' },
  items.map((item) => h('li', null, h('h3', null, item.title), h('p', null, item.detail))));
