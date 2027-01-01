// Garden Helper: the "This week" screen (#/week), the app's home screen.
// Shows what to do this week, weather warnings, pests to watch, what is coming up and a shopping list.

import {
  h, mount, plantIcon, checkSvg, toast, openSheet,
  toISO, parseISO, today, addDays, fmtDate, fmtRange,
} from '../ui.js';
import { resolvePlant } from '../data/plants.js';
import { advanceStage, countdown, frostDates, weekPlan, tasksBetween } from '../engine/schedule.js';
import { getForecast } from '../engine/weather.js';

const DAY = 86400000;
const COMING_UP_LIMIT = 8;
const GROUP_WHEN_MORE_THAN = 5;
const SNOOZE_DAYS = 7;
const PESTS_SHOWN_IN_FULL = 3; // with more than this, each one opens with a tap

// ---------- Forecast, kept for 30 minutes so moving between screens does not fetch it again ----------

const FORECAST_TTL = 30 * 60 * 1000;
let forecastCache = null; // { at, promise }

function cachedForecast() {
  if (!forecastCache || Date.now() - forecastCache.at > FORECAST_TTL) {
    const entry = { at: Date.now(), promise: null };
    entry.promise = Promise.resolve(getForecast())
      .catch(() => ({ ok: false }))
      .then((result) => {
        // A failed fetch is not worth remembering: try again next time.
        if ((!result || !result.ok) && forecastCache === entry) forecastCache = null;
        return result || { ok: false };
      });
    forecastCache = entry;
  }
  return forecastCache.promise;
}

// ---------- Screen ----------

export function render(root, ctx) {
  const { store } = ctx;
  let alive = true;
  let day = today();
  let doneOpen = false;
  const pestsOpen = new Map(); // which pests she has opened or closed
  let showAllComing = false;
  let showAllPests = false;
  let sheet = null;
  let forecast = null;
  const icons = new Map(); // reuse loaded icons so a redraw does not make them blink

  const headBox = h('div', { class: 'week-head' });
  const welcomeBox = h('div');
  const weatherBox = h('div', { class: 'week-weather', 'aria-live': 'polite' });
  const tasksBox = h('section', { class: 'section week-tasks', 'aria-labelledby': 'week-tasks-title' });
  const pestsBox = h('section', { class: 'section', 'aria-labelledby': 'week-pests-title' });
  const comingBox = h('section', { class: 'section', 'aria-labelledby': 'week-coming-title' });
  const shoppingListBox = h('div');
  const printBox = h('div', { class: 'week-print' });

  mount(root,
    h('div', { class: 'week-screen' },
      headBox, welcomeBox, weatherBox, tasksBox, pestsBox, comingBox,
      shoppingSection(),
      h('div', { class: 'week-print-row' },
        h('button', { class: 'btn btn--quiet', type: 'button', onclick: () => { drawPrint(); window.print(); } },
          'Print this month\'s checklist')),
    ),
    printBox,
  );

  draw();
  loadWeather();

  const unsubscribe = store.subscribe(draw);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('beforeprint', drawPrint);

  return () => {
    alive = false;
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('beforeprint', drawPrint);
    if (sheet) sheet.close();
  };

  /** An app on the home screen can stay open for days, so catch up when she comes back to it. */
  function onVisible() {
    if (document.visibilityState !== 'visible') return;
    if (toISO(today()) !== toISO(day)) {
      day = today();
      draw();
    }
    loadWeather();
  }

  function loadWeather() {
    cachedForecast().then((result) => {
      if (!alive) return;
      forecast = result;
      drawWeather();
    });
  }

  function draw() {
    const scroll = window.scrollY;
    const state = store.getState();
    const plan = weekPlan(day, state);
    const sorted = sortTasks(plan, state, day);

    drawHead(plan, state);
    drawWelcome(state);
    drawWeather();
    drawTasks(sorted, state);
    drawPests(state);
    drawComing(sorted, state);
    drawShoppingList(state);

    if (window.scrollY !== scroll) window.scrollTo(0, scroll);
  }

  // ---------- Top of the screen ----------

  function drawHead(plan, state) {
    mount(headBox,
      h('h1', { class: 'page-title' }, 'This week in the garden'),
      h('p', { class: 'week-range' }, fmtRange(plan.weekStart, plan.weekEnd)),
      h('p', { class: 'week-season' }, seasonNote(day, state.settings)),
    );
  }

  function drawWelcome(state) {
    if (state.myPlants.length || state.beds.length) { mount(welcomeBox); return; }
    if (welcomeBox.firstChild) return;
    mount(welcomeBox, h('div', { class: 'empty week-welcome' },
      plantIcon('_sprout', { size: 96 }),
      h('h2', null, 'Welcome to your garden helper'),
      h('p', null, 'Tell it what you grow, and it tells you what to do each week and where things will grow best.'),
      h('div', { class: 'week-welcome__buttons' },
        h('a', { class: 'btn btn--primary', href: '#/plants/library' }, 'Add your plants'),
        h('a', { class: 'btn', href: '#/yard' }, 'Mark your garden beds')),
      h('p', { class: 'small week-welcome__tip' },
        'Everything you add is saved on this device as you go. There is no Save button to press. The “Saved” mark at the top shows it.'),
      !isHomeScreenApp() && h('p', { class: 'small week-welcome__tip' },
        'On an iPhone, put Garden Helper on your home screen before you add anything, because the home screen app keeps its own copy of your garden. ',
        h('a', { href: '#/settings' }, 'Settings shows how.')),
    ));
  }

  function drawWeather() {
    mount(weatherBox, weatherNotices(forecast, day, store.getState().settings));
  }

  // ---------- To do this week ----------

  function drawTasks({ open: openTasks, done: doneTasks, coming }, state) {
    const open = groupTasks(openTasks, state);
    const done = groupTasks(doneTasks, state);
    const first = open.filter((t) => t.priority === 1);
    const rest = open.filter((t) => t.priority !== 1);
    const grouped = open.length > GROUP_WHEN_MORE_THAN && first.length > 0 && rest.length > 0;

    mount(tasksBox,
      h('h2', { id: 'week-tasks-title', tabindex: '-1' }, 'To do this week'),
      open.length === 0 && nothingToDo(done.length > 0, coming.length > 0),
      grouped
        ? [
          h('h3', { class: 'week-group' }, 'Do first'), markerList(first, state),
          h('h3', { class: 'week-group' }, 'When you have time'), markerList(rest, state),
        ]
        : open.length > 0 && markerList(open, state),
      done.length > 0 && doneGroup(done, doneTasks.length, state),
    );
  }

  function nothingToDo(allDone, hasComing) {
    return h('div', { class: 'card week-nothing' },
      h('h3', null, allDone ? 'Everything is done for this week' : 'Nothing needs doing this week'),
      hasComing && h('p', null, 'Look under ', h('strong', null, 'Coming up'), ' to see what is next.'));
  }

  function doneGroup(done, count, state) {
    const details = h('details', { class: 'week-done', open: doneOpen },
      h('summary', null, `Done this week (${count})`),
      markerList(done, state));
    details.addEventListener('toggle', () => { doneOpen = details.open; });
    return details;
  }

  function markerList(tasks, state) {
    return h('ul', { class: 'week-list' }, tasks.map((t) => h('li', { class: 'week-item' }, marker(t, state))));
  }

  function marker(task, state) {
    if (task.members) return groupMarker(task, state);
    const isDone = Boolean(state.tasks.done[task.key]);
    const bed = bedName(task, state);
    const due = isDone ? null : doBy(task, day);
    return h('div', { class: `marker ${markerColour(task.type)} ${isDone ? 'marker--done' : ''}` },
      cachedIcon(task, state),
      h('div', { class: 'marker__body' },
        h('h3', { class: 'marker__title' },
          h('button', { class: 'week-open', type: 'button', onclick: () => openTask(task) }, task.title)),
        task.detail && h('p', { class: 'marker__detail week-clamp' }, task.detail),
        (due || bed) && h('p', { class: 'week-meta' },
          due && h('span', { class: 'week-due' }, due),
          bed && h('span', { class: 'week-bed' }, `In ${bed}`))),
      h('div', { class: 'marker__action week-check' },
        h('button', {
          class: 'check', type: 'button', 'aria-pressed': String(isDone),
          'aria-label': `Mark done: ${task.title}`,
          onclick: () => setDone(task, !isDone),
        }, checkSvg())),
    );
  }

  /** Several jobs of the same kind (watering, picking) shown as one marker, so a summer week stays a short list. */
  function groupMarker(group, state) {
    const allDone = group.members.every((t) => state.tasks.done[t.key]);
    return h('div', { class: `marker ${markerColour(group.type)} ${allDone ? 'marker--done' : ''}` },
      cachedIcon(group, state),
      h('div', { class: 'marker__body' },
        h('h3', { class: 'marker__title' },
          h('button', { class: 'week-open', type: 'button', onclick: () => openGroup(group) }, group.title)),
        h('p', { class: 'marker__detail week-clamp' }, group.detail),
        h('p', { class: 'week-meta' }, h('span', { class: 'week-bed' }, 'Tap the name to see each one'))),
      h('div', { class: 'marker__action week-check' },
        h('button', {
          class: 'check', type: 'button', 'aria-pressed': String(allDone),
          'aria-label': `Mark all done: ${group.title}`,
          onclick: () => setManyDone(group.members, !allDone),
        }, checkSvg())),
    );
  }

  function setManyDone(tasks, done) {
    const moved = [];
    store.update((s) => {
      for (const task of tasks) {
        if (done) s.tasks.done[task.key] = toISO(today());
        else delete s.tasks.done[task.key];
        if (done) moved.push(moveOn(s, task));
      }
    });
    toast(done ? ['Marked done', ...new Set(moved.filter(Boolean))].join('. ') : 'Back on your list');
    refocus();
  }

  /** Ticking off a sowing or planting job moves that plant on a stage. Returns what to tell her, or null. */
  function moveOn(s, task) {
    const entry = task.plantUid && s.myPlants.find((p) => p.uid === task.plantUid);
    const status = entry && advanceStage(entry, task, toISO(today()));
    if (!status) return null;
    const plant = resolvePlant(entry.plantId, s.customPlants);
    return `${plant ? plant.name : 'This plant'} is now ${status === 'started' ? 'started indoors' : 'growing in the garden'}`;
  }

  /** Un-ticking a job leaves the plant's stage alone, so say so when the two no longer match. */
  function undoneMessage(task) {
    const entry = task.plantUid && store.getState().myPlants.find((p) => p.uid === task.plantUid);
    if (entry && task.type === 'sow-indoors' && entry.status === 'started') return 'Not done. The plant is still marked as started indoors';
    if (entry && ['sow', 'plant'].includes(task.type) && entry.status === 'growing') return 'Not done. The plant is still marked as growing';
    return 'Back on your list';
  }

  /** The jobs inside a group, each with its own advice and its own check button. */
  function openGroup(group) {
    const state = store.getState();
    const rows = group.members.map((task) => {
      const check = h('button', {
        class: 'check', type: 'button', 'aria-pressed': String(Boolean(state.tasks.done[task.key])),
        'aria-label': `Mark done: ${task.title}`,
      }, checkSvg());
      check.addEventListener('click', () => {
        const nowDone = check.getAttribute('aria-pressed') !== 'true';
        check.setAttribute('aria-pressed', String(nowDone));
        store.update((s) => {
          if (nowDone) s.tasks.done[task.key] = toISO(today());
          else delete s.tasks.done[task.key];
        });
      });
      const bed = bedName(task, state);
      return h('li', { class: 'week-group-row' },
        taskIcon(task, state, 44),
        h('div', { class: 'week-group-row__body' },
          h('h3', null, task.title),
          task.detail && h('p', null, task.detail),
          bed && h('p', { class: 'week-bed' }, `In ${bed}`)),
        check);
    });
    sheet = openSheet({
      title: group.title,
      content: h('ul', { class: 'week-group-list' }, rows),
      footer: h('button', { class: 'btn btn--primary', type: 'button', onclick: () => { sheet.close(); setManyDone(group.members, true); } }, 'Mark all done'),
      onClose: () => { sheet = null; },
    });
  }

  function cachedIcon(task, state) {
    if (!icons.has(task.key)) {
      const icon = taskIcon(task, state, 52);
      icon.classList.add('marker__icon');
      icons.set(task.key, icon);
    }
    return icons.get(task.key);
  }

  function setDone(task, done) {
    let moved = null;
    store.update((s) => {
      if (done) s.tasks.done[task.key] = toISO(today());
      else delete s.tasks.done[task.key];
      if (done) moved = moveOn(s, task);
    });
    toast(done ? ['Marked done', moved].filter(Boolean).join('. ') : undoneMessage(task));
    refocus();
  }

  function snooze(task) {
    const until = addDays(today(), SNOOZE_DAYS);
    store.update((s) => { s.tasks.snoozed[task.key] = toISO(until); });
    toast(`You will see this again ${fmtDate(until)}`);
    refocus();
  }

  /** The button she tapped is redrawn elsewhere, so give keyboard and VoiceOver users a place to carry on from. */
  function refocus() {
    const title = document.getElementById('week-tasks-title');
    if (title) title.focus({ preventScroll: true });
  }

  // ---------- Task details ----------

  function openTask(task, { upcoming = false } = {}) {
    const state = store.getState();
    const isDone = Boolean(state.tasks.done[task.key]);
    const bed = bedName(task, state);
    const plant = task.plantId ? resolvePlant(task.plantId, state.customPlants) : null;

    const then = (fn) => () => { sheet.close(); fn(); };
    const footer = [];
    if (!upcoming) {
      if (!isDone) footer.push(h('button', { class: 'btn', type: 'button', onclick: then(() => snooze(task)) }, 'Remind me next week'));
      footer.push(h('button', { class: `btn ${isDone ? '' : 'btn--primary'}`, type: 'button', onclick: then(() => setDone(task, !isDone)) },
        isDone ? 'Mark not done' : 'Mark done'));
    }

    sheet = openSheet({
      title: task.title,
      content: [
        h('div', { class: 'week-sheet__top' },
          taskIcon(task, state, 72),
          h('div', null,
            h('p', { class: 'week-sheet__when' }, whenText(task)),
            bed && h('p', { class: 'week-bed' }, `In ${bed}`))),
        task.detail && h('p', null, task.detail),
        plant && h('p', null, h('a', {
          class: 'week-link',
          href: plant.custom && task.plantUid ? `#/plants/mine/${task.plantUid}` : `#/plants/library/${task.plantId}`,
          onclick: () => sheet.close(),
        }, `About ${plural(plant)}`)),
        shoppingAdder(task, plant),
      ],
      footer: footer.length ? footer : null,
      onClose: () => { sheet = null; },
    });
  }

  function shoppingAdder(task, plant) {
    const box = h('div', { class: 'week-adder' });
    const start = h('button', { class: 'btn btn--block', type: 'button', onclick: showForm }, 'Add to shopping list');
    mount(box, start);
    return box;

    function showForm() {
      const input = h('input', { class: 'input', type: 'text', id: 'week-adder-input', maxlength: '120', autocomplete: 'off', enterkeyhint: 'done' });
      input.value = shoppingGuess(task, plant);
      mount(box, h('form', { onsubmit: (e) => {
        e.preventDefault();
        if (!addShopping(input.value)) { input.focus(); return; }
        mount(box, h('p', { class: 'week-added', role: 'status' }, `"${input.value.trim()}" is on your shopping list.`), start);
        start.textContent = 'Add another item';
        start.focus();
      } },
      h('label', { class: 'field__label', for: 'week-adder-input' }, 'What do you need to buy?'),
      h('div', { class: 'week-add-row' }, input, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Add'))));
      input.focus();
      input.select();
    }
  }

  // ---------- Pests ----------

  function drawPests(state) {
    const month = day.getMonth() + 1;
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
    pestsBox.hidden = rows.length === 0;
    mount(pestsBox, rows.length > 0 && [
      h('h2', { id: 'week-pests-title' }, 'Pests to watch this month'),
      h('ul', { class: 'card week-rows' }, (showAllPests ? rows : rows.slice(0, PESTS_LIMIT)).map(({ plant, pest }) => {
        const id = `${plant.id}|${pest.name}`;
        const details = h('details', { class: 'week-pest', open: pestsOpen.has(id) ? pestsOpen.get(id) : rows.length <= PESTS_SHOWN_IN_FULL },
          h('summary', { class: 'week-row' },
            plantIcon(plant.id, { size: 40, category: plant.category }),
            h('span', { class: 'week-row__text' },
              h('span', { class: 'week-row__title' }, pest.name),
              h('span', { class: 'week-row__when' }, `On ${plural(plant)}`)),
            h('span', { class: 'week-pest__arrow', html: ARROW })),
          h('div', { class: 'week-pest__more' },
            h('p', null, h('strong', null, 'Look for: '), pest.signs),
            h('p', null, h('strong', null, 'What to do: '), pest.action)));
        details.addEventListener('toggle', () => pestsOpen.set(id, details.open));
        return h('li', null, details);
      })),
      rows.length > PESTS_LIMIT && h('button', {
        class: 'btn btn--quiet week-toggle', type: 'button', 'aria-expanded': String(showAllPests),
        onclick: () => { showAllPests = !showAllPests; drawPests(store.getState()); },
      }, showAllPests ? 'Show fewer' : `Show all ${rows.length}`),
    ]);
  }

  // ---------- Coming up ----------

  function drawComing({ coming }, state) {
    comingBox.hidden = coming.length === 0;
    if (!coming.length) { mount(comingBox); return; }
    const shown = showAllComing ? coming : coming.slice(0, COMING_UP_LIMIT);
    mount(comingBox,
      h('h2', { id: 'week-coming-title' }, 'Coming up'),
      h('p', { class: 'muted week-coming__lead' }, 'The ring fills up as each job gets closer.'),
      h('ul', { class: 'card week-rows' }, shown.map(({ task, label, count }) => {
        const bed = bedName(task, state);
        // The ring is a countdown: empty eight weeks out, full on the day.
        const fill = Math.max(0.06, 1 - Math.min(count.days, 56) / 56).toFixed(2);
        return h('li', null, h('button', {
          class: 'week-row', type: 'button', onclick: () => openTask(task, { upcoming: true }),
          'aria-label': `${task.title}, ${label}${bed ? `, in ${bed}` : ''}, ${count.text}`,
        },
          h('span', { class: 'week-ring', style: `--p:${fill}`, 'aria-hidden': 'true' }, h('span', null, taskIcon(task, state, 36))),
          h('span', { class: 'week-row__text' },
            h('span', { class: 'week-row__title' }, task.title),
            h('span', { class: 'week-row__when' }, bed ? `${label}, in ${bed}` : label)),
          h('span', { class: 'week-count', 'aria-hidden': 'true' },
            h('b', null, count.n ? String(count.n) : 'Now'),
            count.unit ? h('span', null, count.unit) : null)));
      })),
      coming.length > COMING_UP_LIMIT && h('button', {
        class: 'btn btn--quiet week-toggle', type: 'button', 'aria-expanded': String(showAllComing),
        onclick: () => {
          showAllComing = !showAllComing;
          draw();
          comingBox.querySelector('.week-toggle').focus({ preventScroll: true });
          if (!showAllComing) comingBox.scrollIntoView({ block: 'center' });
        },
      }, showAllComing ? 'Show fewer' : `Show all ${coming.length}`),
    );
  }

  // ---------- Shopping list ----------

  function addShopping(text) {
    const clean = text.trim();
    if (!clean) return false;
    return store.update((s) => { s.shopping.push({ id: store.uid('shop'), text: clean, done: false }); });
  }

  function shoppingSection() {
    const input = h('input', {
      class: 'input', type: 'text', id: 'week-shop-input', maxlength: '120', autocomplete: 'off',
      enterkeyhint: 'done', placeholder: 'Potting soil',
    });
    return h('section', { class: 'section', 'aria-labelledby': 'week-shop-title' },
      h('h2', { id: 'week-shop-title' }, 'Shopping list'),
      h('div', { class: 'card' },
        shoppingListBox,
        h('form', { onsubmit: (e) => {
          e.preventDefault();
          if (addShopping(input.value)) input.value = '';
          input.focus();
        } },
        h('label', { class: 'field__label', for: 'week-shop-input' }, 'Add an item'),
        h('div', { class: 'week-add-row' }, input, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Add')))));
  }

  function drawShoppingList(state) {
    const items = state.shopping;
    const active = document.activeElement;
    const focusedId = active && shoppingListBox.contains(active) ? active.dataset.item : null;
    mount(shoppingListBox,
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
      const again = [...shoppingListBox.querySelectorAll('.check')].find((b) => b.dataset.item === focusedId);
      if (again) again.focus({ preventScroll: true });
    }
  }

  // ---------- Printed checklist ----------

  function drawPrint() {
    const state = store.getState();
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

    mount(printBox,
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

/** True when opened from the home screen icon rather than in the browser. */
function isHomeScreenApp() {
  return Boolean(navigator.standalone) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
}

// ---------- Working out what to show ----------

/** The same job for the same plant has the same id, whichever week it falls in. */
function jobId(task) {
  return `${task.plantUid || task.plantId || 'general'}|${task.title}`;
}

/** Checks made from a plant's pest list. They have their own section, so they stay out of the task lists. */
function isPestCheck(task) {
  return task.type === 'pest' && task.source === 'plant' && /:(check-pests|pest-)/.test(task.key);
}

/** Split the week's tasks into open, done this week, and coming up. */
function sortTasks(plan, state, day) {
  const { done, snoozed } = state.tasks;
  const week = plan.thisWeek.filter((t) => !isPestCheck(t));
  const open = week.filter((t) => !done[t.key]).sort((a, b) => a.priority - b.priority);
  const weekStartISO = toISO(plan.weekStart);
  const doneTasks = week.filter((t) => done[t.key] >= weekStartISO);

  const coming = [...plan.comingUp, ...(plan.later || [])]
    .filter((t) => !done[t.key] && !isPestCheck(t))
    .map((task) => ({ task, at: toISO(task.start), label: `starts ${fmtDate(task.start)}` }));

  // The plan leaves out jobs she put off with "Remind me next week", so list them here with their return date.
  const nowISO = toISO(day);
  if (Object.values(snoozed).some((date) => date > nowISO)) {
    for (const task of tasksBetween({ start: addDays(plan.weekStart, -35), end: plan.weekEnd, state })) {
      const at = snoozed[task.key];
      if (at > nowISO && !done[task.key]) coming.push({ task, at, label: `back on your list ${fmtDate(parseISO(at))}` });
    }
  }
  coming.sort((a, b) => a.at.localeCompare(b.at));
  for (const item of coming) item.count = countdown(day, parseISO(item.at));
  return { open, done: doneTasks, coming };
}

/** How many pests to list before the "Show all" button. */
const PESTS_LIMIT = 6;

/** Kinds of job that pile up in summer. Three or more in a week are shown as one marker. */
const GROUPS = {
  water: { title: 'Water your garden', lead: 'This week' },
  harvest: { title: 'Pick what is ready', lead: 'Ready or nearly ready' },
};
const GROUP_FROM = 3;

function groupTasks(tasks, state) {
  const byType = new Map();
  for (const task of tasks) {
    if (!GROUPS[task.type]) continue;
    if (!byType.has(task.type)) byType.set(task.type, []);
    byType.get(task.type).push(task);
  }
  const out = [];
  const used = new Set();
  for (const task of tasks) {
    const members = byType.get(task.type);
    if (!members || members.length < GROUP_FROM) { out.push(task); continue; }
    if (used.has(task.type)) continue;
    used.add(task.type);
    const names = [];
    for (const member of members) {
      const plant = member.plantId && resolvePlant(member.plantId, state.customPlants);
      const name = plant && plural(plant);
      if (name && !names.includes(name)) names.push(name);
    }
    out.push({
      members,
      key: `group:${task.type}`,
      type: task.type,
      title: GROUPS[task.type].title,
      detail: names.length ? `${GROUPS[task.type].lead}: ${joinWords(names)}.` : `${members.length} jobs`,
      priority: Math.min(...members.map((t) => t.priority)),
      plantId: null,
    });
  }
  return out.sort((a, b) => a.priority - b.priority);
}

function doBy(task, day) {
  const endISO = toISO(task.end);
  if (endISO < toISO(day)) return null;
  if (endISO === toISO(day)) return 'Do by today';
  const nextWeekEnd = addDays(day, 6 - day.getDay() + 7);
  return endISO <= toISO(nextWeekEnd) ? `Do by ${fmtDate(task.end)}` : null;
}

function whenText(task) {
  return toISO(task.start) === toISO(task.end) ? fmtDate(task.start) : fmtRange(task.start, task.end);
}

function bedName(task, state) {
  const bed = task.bedId && state.beds.find((b) => b.id === task.bedId);
  return bed ? bed.name : null;
}

function weeksText(days) {
  if (days <= 1) return days === 1 ? '1 day' : 'Today';
  if (days < 11) return days < 7 ? `${days} days` : 'About 1 week';
  return `About ${Math.round(days / 7)} weeks`;
}

function seasonNote(day, settings) {
  const { lastFrost, firstFrost } = frostDates(day.getFullYear(), settings);
  const toLast = Math.round((lastFrost - day) / DAY);
  const toFirst = Math.round((firstFrost - day) / DAY);
  if (toLast === 0) return 'Today is the average last frost date. Cold nights can still happen for a few weeks.';
  if (toLast > 0) return `${weeksText(toLast)} until the average last frost (${fmtDate(lastFrost)}).`;
  if (toLast >= -21) return `The average last frost (${fmtDate(lastFrost)}) has passed, but a late one can still happen. Keep a cover handy for tender plants.`;
  if (toFirst > 56) return 'Frost season is over. Tender plants are safe outside.';
  if (toFirst > 0) return `${weeksText(toFirst)} until the average first fall frost (${fmtDate(firstFrost)}).`;
  if (toFirst >= -42) return `The average first fall frost (${fmtDate(firstFrost)}) has passed. Expect frosty nights from now on.`;
  const next = frostDates(day.getFullYear() + 1, settings).lastFrost;
  return `The garden is resting. ${weeksText(Math.round((next - day) / DAY))} until the average last frost (${fmtDate(next)}).`;
}

// ---------- Weather notices ----------

function weatherNotices(forecast, day, settings) {
  if (!forecast || !forecast.ok) return [];
  const { lastFrost, firstFrost } = frostDates(day.getFullYear(), settings);
  // In deep winter every night freezes and nothing is being watered, so warnings would only be noise.
  const growing = day >= addDays(lastFrost, -35) && day <= addDays(firstFrost, 42);
  if (!growing) return [];

  const notices = [];
  const nowISO = toISO(day);
  const frost = (forecast.frost || [])
    // After midnight the current night still carries yesterday's date.
    .filter((n) => n.date >= toISO(addDays(day, -1)) && n.date <= toISO(addDays(day, 4)))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (frost.length) {
    const low = Math.round(Math.min(...frost.map((n) => n.lowF)));
    const word = frost.some((n) => n.level === 'hard-freeze') ? 'Hard freeze'
      : frost.some((n) => n.level === 'freeze') ? 'Freeze' : 'Frost';
    notices.push(notice('notice--frost', WEATHER_ICONS.frost,
      `${word} likely ${joinWords(frost.map((n) => nightName(n.date, day)))}`,
      `Low near ${low}°F. Cover tender plants or bring pots in before dark.`));
  }
  if (forecast.rainSoon) {
    notices.push(notice('notice--rain', WEATHER_ICONS.rain, 'Rain is on the way', 'You can skip watering.'));
  }
  if (forecast.heat) {
    const hottest = (forecast.days || []).filter((d) => d.date >= nowISO && Number.isFinite(d.highF))
      .reduce((best, d) => (!best || d.highF > best.highF ? d : best), null);
    const when = hottest && (hottest.date === nowISO ? 'today' : `on ${weekday(hottest.date)}`);
    notices.push(notice('', WEATHER_ICONS.heat, 'Hot days ahead',
      `${hottest ? `Up to ${Math.round(hottest.highF)}°F ${when}. ` : ''}Water early in the morning, and check pots every day.`));
  }
  return notices;
}

function notice(modifier, icon, title, text) {
  return h('div', { class: `notice ${modifier}` },
    h('span', { class: 'week-weather__icon', html: svg(icon) }),
    h('div', null, h('h3', null, title), h('p', null, text)));
}

function weekday(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { weekday: 'long' });
}

function nightName(iso, day) {
  if (iso < toISO(day)) return 'before sunrise';
  if (iso === toISO(day)) return 'tonight';
  if (iso === toISO(addDays(day, 1))) return 'tomorrow night';
  return `${weekday(iso)} night`;
}

function joinWords(words) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

// ---------- Words ----------

const SAME_IN_PLURAL = new Set([
  'zucchini', 'lettuce', 'spinach', 'kale', 'garlic', 'sweet-corn', 'broccoli', 'cabbage',
  'basil', 'parsley', 'cilantro', 'dill', 'mint', 'oregano', 'thyme', 'rosemary', 'sage',
  'bee-balm', 'garden-phlox', 'sedum', 'lavender', 'butterfly-weed', 'boxwood',
  'okra', 'swiss-chard', 'cauliflower', 'rhubarb', 'alyssum', 'catmint',
]);

/** "tomatoes", "basil", "black-eyed Susans": for links such as "About tomatoes". */
function plural(plant) {
  if (plant.custom) return plant.name;
  if (plant.plural) return plant.plural;
  const name = plant.id === 'black-eyed-susan' ? 'black-eyed Susan' : plant.name.toLowerCase();
  if ( SAME_IN_PLURAL.has(plant.id) || /s$/.test(name)) return name;
  if (/(tomato|potato|sh|ch|x)$/.test(name)) return `${name}es`;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  return `${name}s`;
}

/** A first guess at what to buy for a job. She can change it before adding. */
function shoppingGuess(task, plant) {
  const name = plant ? plant.name : '';
  switch (task.type) {
    case 'sow': case 'sow-indoors': return name ? `${name} seeds` : 'Seeds';
    case 'plant':
      if (!name) return '';
      if (plant.custom) return name;
      if (plant.category === 'bulb') return `${name} bulbs`;
      // Trees, shrubs and vines are bought one at a time: "Apple tree", "Lilac", not "Apple tree plants".
      if (['tree', 'shrub'].includes(plant.category) || / tree$/i.test(name)) return name;
      return ({ garlic: 'Garlic cloves', potato: 'Seed potatoes', onion: 'Onion sets', dahlia: 'Dahlia tubers', gladiolus: 'Gladiolus corms',
        asparagus: 'Asparagus crowns', rhubarb: 'Rhubarb crowns', 'sweet-potato': 'Sweet potato slips', grape: 'Grape vine' })[plant.id] || `${name} plants`;
    case 'feed': return name ? `Plant food for ${plural(plant)}` : 'Plant food';
    case 'support': return 'Garden stakes';
    case 'protect': return 'Frost cloth';
    case 'mulch': return 'Mulch';
    case 'soil': return 'Compost';
    case 'lawn': return 'Grass seed';
    default: return '';
  }
}

// ---------- Pictures for jobs that are not about one plant ----------

const MARKER_COLOURS = {
  'sow-indoors': 'marker--sun', sow: 'marker--sun', plant: 'marker--sun', harvest: 'marker--sun',
  water: 'marker--water',
  soil: 'marker--soil', mulch: 'marker--soil', cleanup: 'marker--soil',
  protect: 'marker--alert', pest: 'marker--alert',
};
function markerColour(type) {
  return MARKER_COLOURS[type] || '';
}

function taskIcon(task, state, size) {
  if (task.plantId) {
    const plant = resolvePlant(task.plantId, state.customPlants);
    return plantIcon(task.plantId, { size, category: plant && plant.category });
  }
  const wrap = h('span', { html: svg(TYPE_ICONS[task.type] || TYPE_ICONS.plan) });
  const el = wrap.firstChild;
  el.setAttribute('width', size);
  el.setAttribute('height', size);
  el.classList.add('plant-icon');
  return el;
}

function svg(inner) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#1E3A2B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

const SPROUT = '<path d="M32 34V20"/><path d="M32 25c0-7 4-11 12-11 0 8-4 11-12 11z" fill="#7CC08A"/><path d="M32 29c0-6-4-9-11-9 0 7 4 9 11 9z" fill="#7CC08A"/>';
const TYPE_ICONS = {
  'sow-indoors': `${SPROUT}<path d="M12 34h40l-4 18H16z" fill="#C98A5E"/><path d="M25 34l1 18M39 34l-1 18"/>`,
  sow: '<path d="M14 10h36v44H14z" fill="#FCEFC9"/><path d="M14 18h36"/><path d="M32 46V34"/><path d="M32 38c0-6 3-9 10-9 0 7-3 9-10 9z" fill="#7CC08A"/><path d="M32 42c0-5-3-8-9-8 0 6 3 8 9 8z" fill="#7CC08A"/>',
  plant: `${SPROUT}<path d="M8 50c4-10 12-16 24-16s20 6 24 16z" fill="#A9785A"/>`,
  water: '<path d="M18 28h26v24H18z" fill="#A9B4F0"/><path d="M44 46l13-20M53 22l8 6"/><path d="M18 34c-9-1-13 4-12 9s6 7 12 6"/><path d="M24 28c0-10 14-10 14 0"/>',
  feed: '<path d="M18 16h28l4 38H14z" fill="#F7D583"/><path d="M18 16l3-6h22l3 6"/><path d="M32 46V33"/><path d="M32 38c0-5 3-8 9-8 0 6-3 8-9 8z" fill="#7CC08A"/><path d="M32 41c0-4-3-7-8-7 0 5 3 7 8 7z" fill="#7CC08A"/>',
  prune: '<path d="M29 32C20 26 14 17 14 8c9 4 16 12 20 21z" fill="#DDE5DF"/><path d="M35 32c9-6 15-15 15-24-9 4-16 12-20 21z" fill="#DDE5DF"/><path d="M30 31l-9 23c-5 2-9-2-7-6l14-18z" fill="#E2503A"/><path d="M34 31l9 23c5 2 9-2 7-6L36 30z" fill="#E2503A"/><circle cx="32" cy="31" r="2.500" fill="#fff"/>',
  support: '<path d="M20 8v48M44 8v48M20 18h24M20 32h24M20 46h24"/><path d="M32 56c-6-8 6-14 0-22s4-12 0-18" stroke="#2F7D4F"/><path d="M33 34c0-6 4-8 9-8 0 6-3 8-9 8z" fill="#7CC08A"/><path d="M32 46c0-5-4-7-9-7 0 5 3 7 9 7z" fill="#7CC08A"/>',
  protect: '<path d="M8 52c0-24 10-36 24-36s24 12 24 36z" fill="#E2E6FA"/><path d="M8 52c4-4 8-4 12 0 4-4 8-4 12 0 4-4 8-4 12 0 4-4 8-4 12 0"/><path d="M32 44V30"/><path d="M32 35c0-5 3-8 9-8 0 6-3 8-9 8z" fill="#7CC08A"/><path d="M32 39c0-4-3-7-8-7 0 5 3 7 8 7z" fill="#7CC08A"/>',
  harvest: '<circle cx="23" cy="27" r="8" fill="#E2503A"/><circle cx="40" cy="26" r="9" fill="#F2B632"/><path d="M10 32h44l-6 22H16z" fill="#C98A5E"/><path d="M13 42h38"/>',
  pest: '<path d="M32 20c9 0 14 7 14 17s-6 17-14 17-14-7-14-17 5-17 14-17z" fill="#E2503A"/><path d="M32 22v32M24 21c0-10 16-10 16 0M26 13l-4-5M38 13l4-5M18 32l-8-4M18 42H9M46 32l8-4M46 42h9"/>',
  divide: '<path d="M20 36V22"/><path d="M20 28c0-6-3-9-10-9 0 7 3 9 10 9z" fill="#7CC08A"/><path d="M44 36V22"/><path d="M44 28c0-6 3-9 10-9 0 7-3 9-10 9z" fill="#7CC08A"/><path d="M10 36h16v10c0 5-16 5-16 0z" fill="#A9785A"/><path d="M38 36h16v10c0 5-16 5-16 0z" fill="#A9785A"/><path d="M32 12v42" stroke-dasharray="4 5"/>',
  cleanup: '<path d="M32 34V6"/><path d="M14 40c0-6 8-6 18-6s18 0 18 6"/><path d="M14 40v10M21 38v12M28 37v13M36 37v13M43 38v12M50 40v10"/><path d="M8 57c2-7 8-8 12-4-4 5-8 6-12 4z" fill="#F2B632"/><path d="M42 57c3-6 9-7 13-3-4 5-9 6-13 3z" fill="#E98A4B"/>',
  soil: '<path d="M32 8v20"/><path d="M26 8h12"/><path d="M23 28h18v12c0 7-5 12-9 15-4-3-9-8-9-15z" fill="#DDE5DF"/><path d="M6 56c5-9 12-10 17-7l9 7z" fill="#A9785A"/><path d="M58 56c-5-9-12-10-17-7l-9 7z" fill="#A9785A"/>',
  mulch: '<path d="M6 52c4-16 14-24 26-24s22 8 26 24z" fill="#A9785A"/><path d="M19 44l7-4M30 36l8 2M36 46l8-4M25 48l5-1M45 47l4 1"/>',
  lawn: '<path d="M6 54h52"/><path d="M12 54c0-12-2-18-6-24 9 3 12 12 12 24zM26 54c0-16-2-26-8-34 12 4 16 18 16 34zM40 54c0-14 3-22 10-28-2 8-1 16-1 28zM50 54c0-8 3-13 8-17v17z" fill="#7CC08A"/>',
  plan: '<path d="M14 10h36v44H14z" fill="#FFFFFF"/><path d="M22 10V6M32 10V6M42 10V6"/><path d="M21 22l3 3 5-5M35 23h9M21 34l3 3 5-5M35 35h9M35 46h9"/><path d="M21 46h7"/>',
};

const ARROW = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

const WEATHER_ICONS = {
  frost: '<path d="M32 8v48M11 20l42 24M53 20L11 44"/><path d="M25 12l7 7 7-7M25 52l7-7 7 7M11 30l9-4-1-10M53 34l-9 4 1 10M53 30l-9-4 1-10M11 34l9 4-1 10"/>',
  rain: '<path d="M18 38c-8 0-12-5-12-11s5-10 11-10c3-7 9-10 16-10 9 0 15 6 16 13 6 0 9 4 9 9s-4 9-10 9z" fill="#FFFFFF"/><path d="M20 46l-3 9M33 46l-3 9M46 46l-3 9"/>',
  heat: '<circle cx="32" cy="32" r="12" fill="#F2B632"/><path d="M32 7v6M32 51v6M7 32h6M51 32h6M14 14l5 5M45 45l5 5M50 14l-5 5M19 45l-5 5"/>',
};
