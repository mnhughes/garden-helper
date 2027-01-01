// My plants tab: wording, small components and data lookups shared by its pages.

import { h, fmtRange, addDays, today, toast, plantIcon } from '../../ui.js';
import { CATEGORIES } from '../../data/plants.js';
import { frostDates, plantingCalendar } from '../../engine/schedule.js';
import { suggestBedsForPlant } from '../../engine/recommend.js';

// ---------- Words ----------

export const STATUS_LABEL = { planned: 'Planned', growing: 'Growing', done: 'Finished' };
const STATUS_CHIP = { planned: 'chip--sun', growing: 'chip--leaf', done: '' };

export const LIGHT_SHORT = { full: 'Full sun', part: 'Part sun', shade: 'Shade' };
export const LIGHT_LONG = {
  full: 'Full sun, 6 hours or more',
  part: 'Part sun, 3 to 6 hours',
  shade: 'Shade, under 3 hours of sun',
};
export const WATER_LONG = {
  low: 'Low. Let the soil dry out between waterings',
  medium: 'Medium. About an inch a week',
  high: 'High. Keep the soil damp',
};

export function categoryLabel(id) {
  const found = CATEGORIES.find((c) => c.id === id);
  return found ? found.label : 'Other plants';
}

export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "a", "a and b", "a, b and c" */
export function joinWords(words, last = 'and') {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** [6,7,8,10] -> "June to August and October". Runs may wrap over New Year. */
export function monthsText(months) {
  const set = new Set(months || []);
  if (!set.size) return '';
  if (set.size === 12) return 'all year';
  const before = (m) => (m === 1 ? 12 : m - 1);
  const after = (m) => (m === 12 ? 1 : m + 1);
  const starts = [...set].filter((m) => !set.has(before(m))).sort((a, b) => a - b);
  const runs = starts.map((start) => {
    let end = start;
    let length = 1;
    while (set.has(after(end))) { end = after(end); length += 1; }
    if (length === 1) return MONTHS[start - 1];
    return `${MONTHS[start - 1]} ${length === 2 ? 'and' : 'to'} ${MONTHS[end - 1]}`;
  });
  // "April to June, and September and October" needs the comma; "May and July" does not.
  return runs.length > 1 && runs.some((r) => r.includes(' ')) ? runs.join(', and ') : joinWords(runs);
}

function partOfMonth(date) {
  const day = date.getDate();
  return day <= 10 ? 'early' : day <= 20 ? 'mid' : 'late';
}

/** Two dates as loose gardener's time: "late April to mid May". */
function looseRange(start, end) {
  const a = `${partOfMonth(start)} ${MONTHS[start.getMonth()]}`;
  const b = `${partOfMonth(end)} ${MONTHS[end.getMonth()]}`;
  return a === b ? a : `${a} to ${b}`;
}

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const EVERY = { week: 'Every week', '2weeks': 'Every two weeks', month: 'Once a month' };

/** A care job's `when` in plain words. */
export function whenText(when, settings) {
  if (!when) return '';
  if (when.rel && when.weeks) {
    const frost = frostDates(today().getFullYear(), settings)[when.rel];
    return capital(looseRange(addDays(frost, when.weeks[0] * 7), addDays(frost, when.weeks[1] * 7)));
  }
  if (!when.months || !when.months.length) return '';
  if (when.every === 'once') return `Once, in early ${MONTHS[when.months[0] - 1]}`;
  const every = EVERY[when.every];
  return every ? `${every}, ${monthsText(when.months)}` : capital(monthsText(when.months));
}

export function spacingText(inches) {
  return `${inches} inches between plants`;
}

export function heightText([min, max]) {
  const feet = (n) => {
    const halves = Math.round(n / 6);
    return `${Math.floor(halves / 2) || ''}${halves % 2 ? '½' : ''}`;
  };
  if (max < 36) return min === max ? `${max} inches` : `${min} to ${max} inches`;
  if (min < 12) return `${min} inches to ${feet(max)} feet`;
  return feet(min) === feet(max) ? `${feet(max)} feet` : `${feet(min)} to ${feet(max)} feet`;
}

// ---------- Planting windows ----------

const WINDOWS = [
  ['startIndoors', 'Start seeds indoors'],
  ['directSow', 'Sow seeds outside'],
  ['transplant', 'Plant outside'],
  ['fallSow', 'Sow again for fall'],
  ['fallPlant', 'Plant in fall'],
];

/**
 * Calendar rows for these plants, leaving out any without planting dates.
 * inGround: ids already growing, whose dates are shown without "do this now" flags.
 */
export function calendarRows(year, plantIds, settings, inGround = new Set()) {
  return plantingCalendar(year, plantIds, settings)
    .map((row) => ({ plant: row.plant, windows: windowsOf(row, inGround.has(row.plant.id)) }))
    .filter((row) => row.plant && row.windows.length);
}

/** [{ label, start, end, state }] in date order. state: 'past' | 'now' | 'next' | 'later' */
function windowsOf(row, planted) {
  const now = today();
  const windows = WINDOWS
    .filter(([key]) => row[key])
    .map(([key, label]) => ({ label, start: row[key].start, end: row[key].end }))
    .sort((a, b) => a.start - b.start);
  let nextFound = planted;
  for (const w of windows) {
    if (w.end < now) w.state = 'past';
    else if (w.start <= now) w.state = planted ? 'later' : 'now';
    else if (!nextFound) { w.state = 'next'; nextFound = true; } else w.state = 'later';
  }
  if (windows.some((w) => w.state === 'now')) {
    for (const w of windows) if (w.state === 'next') w.state = 'later';
  }
  return windows;
}

export function windowList(windows) {
  return h('ul', { class: 'plants-windows' }, windows.map((w) => h('li', {
    class: `plants-window plants-window--${w.state}`,
  },
  h('span', { class: 'plants-window__label' }, w.label),
  h('span', { class: 'plants-window__dates' }, fmtRange(w.start, w.end)),
  w.state === 'now' ? h('span', { class: 'plants-window__flag' }, 'Time to do this now') : null,
  w.state === 'next' ? h('span', { class: 'plants-window__flag' }, 'Next') : null,
  w.state === 'past' ? h('span', { class: 'plants-window__flag' }, 'Past for this year') : null,
  )));
}

// ---------- Beds and fit ----------

/**
 * Her beds for a plant, best first, each with a plain-language fit.
 * ignoreUid leaves one of her plants out of the sums, so a plant is not judged against itself.
 */
export function bedFits(plant, state, ignoreUid) {
  if (!state.beds.length) return [];
  const view = ignoreUid ? { ...state, myPlants: state.myPlants.filter((p) => p.uid !== ignoreUid) } : state;
  // Without light needs there is nothing to judge a bed by, so list the beds with no verdict.
  if (!plant || !plant.sun || !plant.sun.length) return state.beds.map((bed) => ({ bed, fit: null, note: '' }));
  return suggestBedsForPlant(plant, view).map(({ bed, score, reasons = [], warnings = [] }) => {
    const fit = fitOf(score);
    return { bed, fit, note: note(fit, reasons, warnings) };
  });
}

/** A good spot gets its best reason plus anything to watch for; a poor one leads with the problem. */
function note(fit, reasons, warnings) {
  const lines = fit.good ? [reasons[0], warnings[0]] : [warnings[0] || reasons[0]];
  return lines.filter(Boolean).join(' ');
}

function fitOf(score) {
  // Same cut-offs as the Yard tab (js/views/yard/bed-page.js), so both screens say the same thing.
  if (score >= 80) return { label: 'Great fit', chip: 'chip--leaf', good: true };
  if (score >= 65) return { label: 'Good fit', chip: 'chip--leaf', good: true };
  if (score >= 50) return { label: 'Could work', chip: 'chip--sun', good: false };
  return { label: 'Not ideal', chip: 'chip--alert', good: false };
}

export function fitChip(fit) {
  return fit ? h('span', { class: `chip ${fit.chip}` }, fit.label) : null;
}

export function bedName(state, bedId) {
  const bed = bedId && state.beds.find((b) => b.id === bedId);
  return bed ? bed.name : null;
}

// ---------- Small components ----------

export function backLink(href, label) {
  return h('a', { class: 'plants-back', href },
    h('span', { class: 'plants-back__arrow', 'aria-hidden': 'true' }), label);
}

export function statusChip(status) {
  return h('span', { class: `chip ${STATUS_CHIP[status] || ''}` }, STATUS_LABEL[status] || STATUS_LABEL.planned);
}

export function section(title, ...children) {
  return h('section', { class: 'section' }, h('h2', null, title), children);
}

export function notFound(href, linkLabel) {
  return [
    backLink(href, linkLabel),
    h('div', { class: 'empty' },
      plantIcon('custom-', { size: 96 }),
      h('h2', null, 'That plant was not found'),
      h('p', null, 'It may have been removed from your garden.'),
      h('a', { class: 'btn btn--primary', href }, `Go to ${linkLabel.toLowerCase()}`)),
  ];
}

/** Draw a page now and again after every change to saved data. Returns the cleanup. */
export function live(root, store, build) {
  const draw = () => root.replaceChildren(...build(store.getState()).flat().filter(Boolean));
  draw();
  return store.subscribe(draw);
}

/** Save a change, and say so if the phone refused it. */
export function save(store, fn) {
  const ok = store.update(fn);
  if (!ok) toast('Not saved. Your phone is out of space for this app.');
  return ok;
}
