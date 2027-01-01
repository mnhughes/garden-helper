// The extra details she can fill in for a plant she made: a short list of steps on the plant's page, and a sheet
// for each one. Nothing here is required, and everything saves as she goes.

import { fmtRange, h, mount, openSheet, today } from '../../ui.js';
import { LIGHT_SHORT, categoryLabel, heightText, joinWords, lengthText, nextWindows, plural, windowList } from './shared.js';
import {
  CATEGORY_OPTIONS, LIGHT_HINT, WATER_OPTIONS, choices, field, groupField, lightChoices, segmented, select, stacked, textarea,
} from './forms.js';
import { PARTS, QUICK_TIMES, partsWindow, quickWindow, readTiming, toTiming } from './planting.js';

const NOT_SURE = ['', 'Not sure'];
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const thisYear = () => today().getFullYear();

/** True once she has told the app anything beyond the basics from the first sheet. */
export function hasDetails(plant) {
  return Boolean(plant.timing || (plant.care && plant.care.length) || glanceExtras(plant).length || soilSummary(plant));
}

function glanceExtras(p) {
  return [
    { annual: 'replanted every year', perennial: 'comes back every year' }[p.lifecycle],
    { tender: 'killed by frost', 'half-hardy': 'takes a light frost', hardy: 'takes any frost' }[p.frost],
    p.container == null ? null : p.container ? 'good in pots' : 'not for pots',
    p.spacingIn && `${lengthText(p.spacingIn)} apart`,
    p.heightIn && `${heightText(p.heightIn)} tall`,
  ].filter(Boolean);
}

function glanceSummary(p) {
  return capital([
    joinWords((p.sun || []).map((s) => LIGHT_SHORT[s]), 'or').toLowerCase(),
    { low: 'a little water', medium: 'medium water', high: 'a lot of water' }[p.water],
    ...glanceExtras(p),
  ].filter(Boolean).join(', '));
}

function soilSummary(p) {
  return [
    { well: 'Must drain well', average: 'Ordinary garden soil', 'wet-ok': 'Wet soil is fine' }[p.drainage],
    p.soil && p.soil.likes,
    p.tips && p.tips.length && plural(p.tips.length, 'note'),
  ].filter(Boolean).join(', ');
}

/** The list of steps, each showing what she has filled in so far. */
export function detailSteps(plant, settings, onOpen) {
  const timing = readTiming(plant, thisYear(), settings);
  const steps = [
    ['name', 'Name and type', `${plant.name}, ${categoryLabel(plant.category).toLowerCase()}`],
    ['glance', 'At a glance', glanceSummary(plant)],
    ['when', 'When to plant', timing && `About ${fmtRange(timing.win.start, timing.win.end)}`],
    ['reminders', 'My reminders', plant.care && plant.care.length && plural(plant.care.length, 'reminder')],
    ['soil', 'Soil and notes', soilSummary(plant)],
  ];
  return h('section', { class: 'section' },
    h('h2', { id: 'plants-details-title', tabindex: '-1' }, hasDetails(plant) ? 'Change plant details' : 'Add more details'),
    h('ul', { class: 'card plants-details' }, steps.map(([id, label, value]) => h('li', null,
      h('button', { class: 'plants-step', type: 'button', id: `plants-step-${id}`, onclick: () => onOpen(id) },
        h('span', { class: 'plants-step__text' },
          h('span', { class: 'plants-step__label' }, label),
          h('span', { class: 'plants-step__value' }, value || 'Nothing added yet')),
        h('span', { class: 'plants-chevron', 'aria-hidden': 'true' }))))));
}

const STEPS = {
  name: ['Name and type', nameStep],
  glance: ['At a glance', glanceStep],
  when: ['When to plant', whenStep],
  soil: ['Soil and notes', soilStep],
};

/**
 * Open one step. opts: { plant, settings, change(fn), afterTyping(box, fn), addReminder(), onClose() }
 * where fn edits the saved plant.
 */
export function openStep(id, opts) {
  const [title, build] = STEPS[id];
  const close = () => sheet.close();
  const sheet = openSheet({
    title,
    content: [h('p', { class: 'muted' }, 'Changes are saved as you make them.'), build(opts, close)],
    footer: h('button', { class: 'btn btn--primary', type: 'button', onclick: close }, 'Done'),
    onClose: opts.onClose,
  });
}

/** Save an answer, or forget it when she goes back to "Not sure". */
const setter = (change, key) => (value) => change((p) => { if (value == null || value === '') delete p[key]; else p[key] = value; });

// ---------- Name and type ----------

function nameStep({ plant, change, afterTyping }) {
  const error = h('span', { class: 'plants-error', id: 'plants-name-error', role: 'alert' });
  const input = h('input', {
    class: 'input', type: 'text', value: plant.name, autocomplete: 'off', 'aria-describedby': 'plants-name-error',
    oninput: () => {
      const name = input.value.trim();
      error.textContent = name ? '' : `A plant needs a name. If you leave this empty it stays "${plant.name}".`;
      afterTyping('name', (p) => { p.name = name || plant.name; });
    },
  });
  return [
    field('Name', input), error,
    field('What type of plant is it?', select(CATEGORY_OPTIONS, plant.category, setter(change, 'category'))),
  ];
}

// ---------- At a glance ----------

const SPACINGS = [4, 6, 8, 12, 18, 24, 36, 48, 72, 120, 180, 240, 360];
const HEIGHTS = [[6, 12], [12, 24], [24, 36], [36, 48], [48, 72], [72, 120], [120, 240], [240, 480], [480, 720]];

function glanceStep({ plant, change }) {
  const set = (key) => setter(change, key);
  return [
    h('p', { class: 'muted' }, 'Skip anything you are not sure about.'),
    groupField('How much light does it like?', lightChoices(plant.sun || [], set('sun')), LIGHT_HINT),
    groupField('How much water?', segmented(WATER_OPTIONS, plant.water, set('water'))),
    groupField('Do you replant it every year?',
      choices([['annual', 'Yes'], ['perennial', 'No, it comes back'], NOT_SURE], plant.lifecycle || '', set('lifecycle'))),
    groupField('What does frost do to it?', choices([
      ['tender', 'Frost kills it'], ['half-hardy', 'It takes a light frost'], ['hardy', 'It takes any frost'], NOT_SURE,
    ], plant.frost || '', set('frost'))),
    groupField('Does it grow well in a pot?',
      choices([['yes', 'Yes'], ['no', 'No'], NOT_SURE], plant.container == null ? '' : plant.container ? 'yes' : 'no',
        (v) => set('container')(v ? v === 'yes' : null))),
    field('How far apart should they be?', select([NOT_SURE, ...SPACINGS.map((n) => [String(n), lengthText(n)])],
      String(plant.spacingIn || ''), (v) => set('spacingIn')(v ? Number(v) : null))),
    field('How tall does it get?', select([NOT_SURE, ...HEIGHTS.map((range) => [range.join('-'), heightText(range)])],
      plant.heightIn ? plant.heightIn.join('-') : '', (v) => set('heightIn')(v ? v.split('-').map(Number) : null))),
  ];
}

// ---------- When to plant ----------

function whenStep({ plant, settings, change, addReminder }, close) {
  const year = thisYear();
  const saved = readTiming(plant, year, settings);
  const pick = {
    time: saved ? saved.quick || 'own' : 'none',
    from: saved ? saved.from : PARTS.indexOf('Early May'),
    to: saved ? saved.to : PARTS.indexOf('Mid May'),
    how: saved ? saved.how : 'plants',
  };
  const preview = h('div', { role: 'status' });
  const rest = h('div');

  function store() {
    const quick = QUICK_TIMES.find((q) => q.id === pick.time);
    const win = quick ? quickWindow(quick, year, settings) : partsWindow(pick.from, pick.to, year);
    const timing = pick.time === 'none' ? null : toTiming(win, pick.how, settings);
    setter(change, 'timing')(timing);
    drawPreview(timing);
  }

  function drawPreview(timing) {
    const next = timing && nextWindows({ ...plant, timing }, settings);
    mount(preview, next && [
      h('p', { class: 'field__label' }, 'You will be reminded'),
      windowList(next.windows),
      h('p', { class: 'small muted plants-preview-note' }, `Dates for ${next.year}. They move if you change the frost dates in Settings.`),
    ]);
  }

  function dateSelects() {
    const slot = h('div');
    const all = PARTS.map((label, i) => [String(i), label]);
    const drawSelects = () => mount(slot,
      field('From', select(all, String(pick.from), (v) => {
        pick.from = Number(v);
        pick.to = Math.max(pick.to, pick.from);
        store();
        drawSelects(); // "Until" only offers dates from this one on
        slot.querySelector('select').focus({ preventScroll: true });
      })),
      field('Until', select(all.slice(pick.from), String(pick.to), (v) => { pick.to = Number(v); store(); })));
    drawSelects();
    return slot;
  }

  function drawRest() {
    if (pick.time === 'none') {
      mount(rest, h('button', { class: 'btn', type: 'button', onclick: () => { close(); addReminder(); } }, 'Add a reminder'));
      return;
    }
    mount(rest,
      pick.time === 'own' ? dateSelects() : null,
      groupField('Do you start it from seed?', choices([
        ['plants', 'No, I use young plants or bulbs'], ['indoors', 'Yes, indoors first'], ['outside', 'Yes, straight in the garden'],
      ], pick.how, (v) => { pick.how = v; store(); })),
      preview);
  }

  const quickOption = (q) => {
    const win = quickWindow(q, year, settings);
    return [q.id, q.label, `About ${fmtRange(win.start, win.end)}`];
  };
  drawPreview(plant.timing);
  drawRest();
  return [
    groupField('When do you plant it?', stacked([
      ...QUICK_TIMES.map(quickOption),
      ['own', 'I will pick the dates'],
      ['none', 'No planting dates', 'I will add my own reminder instead'],
    ], pick.time, (id) => { pick.time = id; store(); drawRest(); })),
    rest,
  ];
}

// ---------- Soil and notes ----------

function soilStep({ plant, change, afterTyping }) {
  return [
    groupField('How wet can the soil be?', choices([
      ['well', 'It must drain well'], ['average', 'Ordinary garden soil'], ['wet-ok', 'Wet soil is fine'], NOT_SURE,
    ], plant.drainage || '', setter(change, 'drainage'))),
    field('What soil does it like?', textarea(plant.soil && plant.soil.likes, (v) => afterTyping('soil', (p) => {
      if (v.trim()) p.soil = { ...p.soil, likes: v.trim() }; else delete p.soil;
    }), 'Such as: Sandy soil with some compost')),
    field('Notes about growing it', textarea((plant.tips || []).join('\n'), (v) => afterTyping('tips', (p) => {
      p.tips = v.split('\n').map((line) => line.trim()).filter(Boolean);
      if (!p.tips.length) delete p.tips;
    }), 'Anything you have learned about it'), 'Start each note on a new line.'),
  ];
}
