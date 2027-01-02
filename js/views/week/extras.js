// The parts of the Up next screen below the jobs: pests to watch for, the shopping list and the printed checklist.

import { h, mount, plantIcon, checkSvg, fmtDate } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { tasksBetween } from '../../engine/schedule.js';
import { bedName, plural, whenText } from './words.js';
import { ARROW } from './pictures.js';

/** How many pests to list before the "Show all" button. */
const PESTS_LIMIT = 6;
const PESTS_SHOWN_IN_FULL = 3; // with more than this, each one opens with a tap

/** What is likely to bother the plants in her garden this month. */
export function createPests({ store, getDay }) {
  const el = h('section', { class: 'section', 'aria-labelledby': 'week-pests-title' });
  const opened = new Map(); // which pests she has opened or closed
  let showAll = false;
  return { el, draw };

  function draw(state) {
    const month = getDay().getMonth() + 1;
    const seen = new Set();
    const rows = [];
    for (const mine of state.myPlants) {
      if (mine.status !== 'growing' || seen.has(mine.plantId)) continue;
      seen.add(mine.plantId);
      const plant = resolvePlant(mine.plantId, state.customPlants);
      for (const pest of (plant && plant.pests) || []) {
        if (pest.months && pest.months.includes(month)) rows.push({ plant, pest });
      }
    }
    el.hidden = rows.length === 0;
    mount(el, rows.length > 0 && [
      h('h2', { id: 'week-pests-title' }, 'Pests to watch this month'),
      h('ul', { class: 'card week-rows' }, (showAll ? rows : rows.slice(0, PESTS_LIMIT)).map(({ plant, pest }) => {
        const id = `${plant.id}|${pest.name}`;
        const details = h('details', { class: 'week-pest', open: opened.has(id) ? opened.get(id) : rows.length <= PESTS_SHOWN_IN_FULL },
          h('summary', { class: 'week-row' },
            plantIcon(plant.id, { size: 40, category: plant.category }),
            h('span', { class: 'week-row__text' },
              h('span', { class: 'week-row__title' }, pest.name),
              h('span', { class: 'week-row__when' }, `On ${plural(plant)}`)),
            h('span', { class: 'week-pest__arrow', html: ARROW })),
          h('div', { class: 'week-pest__more' },
            h('p', null, h('strong', null, 'Look for: '), pest.signs),
            h('p', null, h('strong', null, 'What to do: '), pest.action)));
        details.addEventListener('toggle', () => opened.set(id, details.open));
        return h('li', null, details);
      })),
      rows.length > PESTS_LIMIT && h('button', {
        class: 'btn btn--quiet week-toggle', type: 'button', 'aria-expanded': String(showAll),
        onclick: () => { showAll = !showAll; draw(store.getState()); },
      }, showAll ? 'Show fewer' : `Show all ${rows.length}`),
    ]);
  }
}

/** The shopping list. `add(text)` puts something on it, and returns false if there was nothing to add. */
export function createShopping({ store }) {
  const listBox = h('div');
  return { el: section(), draw, add };

  function add(text) {
    const clean = text.trim();
    if (!clean) return false;
    return store.update((s) => { s.shopping.push({ id: store.uid('shop'), text: clean, done: false }); });
  }

  function section() {
    const input = h('input', {
      class: 'input', type: 'text', id: 'week-shop-input', maxlength: '120', autocomplete: 'off',
      enterkeyhint: 'done', placeholder: 'Potting soil',
    });
    return h('section', { class: 'section', 'aria-labelledby': 'week-shop-title' },
      h('h2', { id: 'week-shop-title' }, 'Shopping list'),
      h('div', { class: 'card' },
        listBox,
        h('form', { onsubmit: (e) => {
          e.preventDefault();
          if (add(input.value)) input.value = '';
          input.focus();
        } },
        h('label', { class: 'field__label', for: 'week-shop-input' }, 'Add an item'),
        h('div', { class: 'week-add-row' }, input, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Add')))));
  }

  function draw(state) {
    const items = state.shopping;
    const active = document.activeElement;
    const focusedId = active && listBox.contains(active) ? active.dataset.item : null;
    mount(listBox,
      items.length === 0 && h('p', { class: 'muted' }, 'Nothing on the list yet.'),
      items.length > 0 && h('ul', { class: 'week-shop' }, items.map((item) => h('li', { class: 'week-shop__item' },
        h('button', {
          class: 'check', type: 'button', 'aria-pressed': String(item.done), 'aria-label': item.text, dataset: { item: item.id },
          onclick: () => store.update((s) => {
            const it = s.shopping.find((x) => x.id === item.id);
            if (it) it.done = !it.done;
          }),
        }, checkSvg()),
        h('span', { class: item.done ? 'week-shop__text week-shop__text--done' : 'week-shop__text' }, item.text)))),
      items.some((i) => i.done) && h('button', {
        class: 'btn btn--quiet week-clear', type: 'button',
        onclick: () => {
          store.update((s) => { s.shopping = s.shopping.filter((i) => !i.done); });
          document.getElementById('week-shop-input').focus({ preventScroll: true });
        },
      }, 'Clear checked items'),
    );
    if (focusedId) {
      const again = [...listBox.querySelectorAll('.check')].find((b) => b.dataset.item === focusedId);
      if (again) again.focus({ preventScroll: true });
    }
  }
}

/** A checklist for the whole month, which only shows on paper. */
export function createPrint({ store, getDay }) {
  const el = h('div', { class: 'week-print' });
  return { el, draw };

  function draw() {
    const state = store.getState();
    const day = getDay();
    const start = new Date(day.getFullYear(), day.getMonth(), 1);
    const end = new Date(day.getFullYear(), day.getMonth() + 1, 0);
    // A weekly job becomes one line with a box for each week, rather than the same line five times.
    const jobs = new Map();
    for (const task of tasksBetween({ start, end, state })) {
      const id = jobId(task);
      if (!jobs.has(id)) jobs.set(id, []);
      jobs.get(id).push(task);
    }
    const rows = [...jobs.values()].map((list) => list.sort((a, b) => a.start - b.start));
    rows.sort((a, b) => Math.max(a[0].start, start) - Math.max(b[0].start, start) || a[0].priority - b[0].priority);

    mount(el,
      h('h1', null, `Garden checklist for ${fmtDate(day, 'month')}`),
      rows.length === 0 && h('p', null, 'No garden jobs this month.'),
      h('ul', null, rows.map((list) => {
        const task = list[0];
        const bed = bedName(task, state);
        const many = list.length > 1;
        return h('li', null,
          !many && h('span', { class: 'week-print__box' }),
          h('div', null,
            h('p', { class: 'week-print__title' }, task.title, bed && ` (${bed})`),
            !many && h('p', { class: 'week-print__when' }, whenText(task)),
            task.detail && h('p', null, task.detail),
            many && h('p', { class: 'week-print__weeks' }, list.map((t) =>
              h('span', null, h('span', { class: 'week-print__box' }), fmtDate(t.start))))));
      })),
    );
  }
}

/** The same job for the same plant has the same id, whichever week it falls in. */
function jobId(task) {
  return `${task.plantUid || task.plantId || 'general'}|${task.title}`;
}
