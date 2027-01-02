// Garden Helper: the "Up next" screen (#/week, the "This week" tab), the app's home screen.
// One big card for the next job, then what else is ready and a countdown to what is coming, by plant or by bed.
// Below that: pests to watch for, the shopping list and a checklist to print. The pieces are in js/views/week/.

import { h, mount, plantIcon, toast, toISO, today, addDays, fmtDate } from '../ui.js';
import { resolvePlant } from '../data/plants.js';
import { advanceStage, bedsUpNext, undoStage, upNext } from '../engine/schedule.js';
import { seasonNote } from './week/words.js';
import { cachedForecast, weatherNotices } from './week/weather.js';
import { createPests, createPrint, createShopping } from './week/extras.js';
import { createSheets } from './week/sheets.js';
import { createCards } from './week/cards.js';
import { groupJobs } from './week/groups.js';

const SNOOZE_DAYS = 7;
const LIST_LIMIT = 8;      // rows in a list before "Show all"
const MOST_PIPS = 12;      // with more jobs than this in a week, one bar is easier to read than a row of dots
const POP_MS = 280;        // how long a ticked job stays put, so she sees the tick land
const SWAP_GUARD_MS = 500; // a double tap on "I did it" must not tick off the job that takes its place

const STAGE_WORDS = { started: 'started indoors', growing: 'growing in the garden' };
const STAGE_BACK = { planned: 'Want to grow', started: 'Seeds started indoors' };

export function render(root, ctx) {
  const { store } = ctx;
  let alive = true;
  let day = today();
  let forecast = null;
  let doneOpen = false;
  let popping = null;      // timer while a ticked job is still on show
  let justSwapped = false; // true for a moment after one job takes another's place
  let focusPlace;          // the bed card to go back to after a tick
  let lastDone = null;     // jobs done at the last draw, to know which pips are new
  const showAll = { ready: false, coming: false };
  const getDay = () => day;

  const headBox = h('div', { class: 'week-head' });
  const weatherBox = h('div', { class: 'week-weather', 'aria-live': 'polite' });
  const welcomeBox = h('div');
  const viewButtons = ['plant', 'bed'].map((view) => h('button', { type: 'button', onclick: () => chooseView(view) }, `By ${view}`));
  const switchBox = h('div', { class: 'segmented week-switch', role: 'group', 'aria-label': 'Show jobs' }, viewButtons);
  const jobsBox = h('div', { class: 'week-jobs' });
  const doneBox = h('div');
  const pests = createPests({ store, getDay });
  const shopping = createShopping({ store });
  const print = createPrint({ store, getDay });

  const actions = { setDone, setManyDone, snooze, tickInGroup, tap };
  const sheets = createSheets({ store, actions, addShopping: shopping.add, onClosed });
  const cards = createCards({ actions, sheets, redraw: draw });

  mount(root,
    h('div', { class: 'week-screen' },
      headBox, weatherBox, welcomeBox, switchBox, jobsBox, doneBox, pests.el, shopping.el,
      h('div', { class: 'week-print-row' },
        h('button', { class: 'btn btn--quiet', type: 'button', onclick: () => { print.draw(); window.print(); } },
          'Print this month\'s checklist')),
    ),
    print.el,
  );

  draw();
  loadWeather();

  const unsubscribe = store.subscribe(onChange);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('beforeprint', print.draw);

  return () => {
    alive = false;
    clearTimeout(popping);
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('beforeprint', print.draw);
    sheets.close();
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

  // ---------- Drawing ----------

  function onChange(state) {
    if (popping) drawHead(upNext(day, state), state); // the list follows in a moment
    else draw();
  }

  function draw() {
    const scroll = window.scrollY;
    const state = store.getState();
    const plan = upNext(day, state);
    const hasPlants = state.myPlants.length > 0;
    const view = hasPlants && state.settings.upNextView === 'bed' ? 'bed' : 'plant';

    drawHead(plan, state);
    drawWeather();
    drawWelcome(state);
    switchBox.hidden = !hasPlants;
    viewButtons.forEach((button, i) => button.setAttribute('aria-pressed', String((i === 1) === (view === 'bed'))));
    if (view === 'bed') drawByBed(plan, state);
    else drawByPlant(plan, state);
    drawDone(plan, state);
    pests.draw(state);
    shopping.draw(state);

    if (window.scrollY !== scroll) window.scrollTo(0, scroll);
  }

  function drawHead(plan, state) {
    const done = plan.done.length;
    const fresh = lastDone !== null && done > lastDone ? lastDone : done; // pips from here on have just been filled
    mount(headBox,
      h('p', { class: 'week-date' }, fmtDate(day, 'long')),
      h('h1', null, 'Up next'),
      h('div', { class: 'week-progress' },
        h('p', null, plan.total ? `${done} of ${plan.total} done this week` : 'Nothing due this week'),
        plan.total > 0 && (plan.total <= MOST_PIPS
          ? h('span', { class: 'week-pips', 'aria-hidden': 'true' }, Array.from({ length: plan.total }, (_, i) =>
            h('i', { class: i >= done ? '' : i >= fresh ? 'is-on is-new' : 'is-on' })))
          : h('span', { class: 'week-bar', 'aria-hidden': 'true' }, h('i', {
            style: `width:${(done / plan.total) * 100}%;--from:${(fresh / plan.total) * 100}%`, class: fresh < done ? 'is-new' : '',
          })))),
      h('p', { class: 'week-season' }, seasonNote(day, state.settings)),
    );
    lastDone = done;
  }

  function drawWeather() {
    mount(weatherBox, weatherNotices(forecast, day, store.getState().settings));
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

  function chooseView(view) {
    if (popping) endPop();
    store.update((s) => { s.settings.upNextView = view; });
  }

  // ---------- By plant ----------

  function drawByPlant(plan, state) {
    const [first, ...rest] = groupJobs(plan.ready, state);
    mount(jobsBox,
      h('section', { class: 'week-section', 'aria-labelledby': 'week-next-title' },
        h('h2', { id: 'week-next-title', tabindex: '-1' }, 'Your next job'),
        first ? cards.hero(first, state, day) : cards.caughtUp(plan.coming[0], plan.total > 0 && plan.done.length === plan.total, state, day)),
      rest.length > 0 && h('section', { class: 'week-section', 'aria-labelledby': 'week-ready-title' },
        h('h2', { id: 'week-ready-title' }, 'Also ready ', h('small', null, `${rest.length} ${rest.length === 1 ? 'job' : 'jobs'}`)),
        longList('ready', rest, (job) => cards.readyRow(job, state, day))),
      plan.coming.length > 0 && h('section', { class: 'week-section', 'aria-labelledby': 'week-coming-title' },
        h('h2', { id: 'week-coming-title' }, 'Coming up'),
        h('p', { class: 'week-lead' }, 'The ring fills up as each job gets closer.'),
        longList('coming', plan.coming, (item) => cards.comingRow(item, state, day))),
    );
  }

  /** A list that stops at LIST_LIMIT rows until she asks for the rest. */
  function longList(name, items, row) {
    const open = showAll[name];
    const list = h('ul', { class: 'week-list', id: `week-list-${name}` }, (open ? items : items.slice(0, LIST_LIMIT)).map(row));
    return [list, items.length > LIST_LIMIT && h('button', {
      class: 'btn btn--quiet week-toggle', type: 'button', id: `week-toggle-${name}`, 'aria-expanded': String(open), 'aria-controls': list.id,
      onclick: () => {
        showAll[name] = !open;
        draw();
        const again = document.getElementById(`week-toggle-${name}`);
        again.focus({ preventScroll: true });
        if (open) again.scrollIntoView({ block: 'center' });
      },
    }, open ? 'Show fewer' : `Show all ${items.length}`)];
  }

  // ---------- By bed ----------

  function drawByBed(plan, state) {
    const all = bedsUpNext(plan, state);
    const beds = all.filter((c) => c.kind === 'bed');
    const others = all.filter((c) => c.kind !== 'bed');
    mount(jobsBox, h('section', { class: 'week-section', 'aria-labelledby': 'week-next-title' },
      h('h2', { id: 'week-next-title', tabindex: '-1' }, 'Your beds'),
      beds.length === 0 && h('p', { class: 'week-lead' },
        state.beds.length ? 'None of your plants are in a bed yet. Open a plant to choose its bed.' : 'You have not added any beds yet. ',
        !state.beds.length && h('a', { class: 'week-link', href: '#/yard' }, 'Mark your garden beds')),
      [...beds, ...others].map((card) => cards.bedCard(card, state, day))));
  }

  // ---------- Done this week ----------

  function drawDone(plan, state) {
    if (!plan.done.length) { mount(doneBox); return; }
    const details = h('details', { class: 'week-done', open: doneOpen },
      h('summary', null, `Done this week (${plan.done.length})`),
      h('ul', { class: 'week-list' }, groupJobs(plan.done.map((task) => ({ task })), state).map((job) => cards.doneRow(job, state))));
    details.addEventListener('toggle', () => { doneOpen = details.open; });
    mount(doneBox, details);
  }

  // ---------- Ticking things off ----------

  /**
   * Run a tick from a button on the screen. It is saved at once, but the card stays for a moment with its check
   * filled in, so she sees it land before the next job takes its place.
   */
  function tap(button, fn) {
    if (popping || (justSwapped && button.closest('.week-hero'))) return;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (button.classList.contains('check')) button.setAttribute('aria-pressed', 'true');
      button.classList.add('week-pop');
      popping = setTimeout(endPop, POP_MS);
    }
    fn();
    if (!popping) guardSwap();
  }

  function endPop() {
    clearTimeout(popping);
    popping = null;
    guardSwap();
    draw();
    refocus(focusPlace);
  }

  function guardSwap() {
    justSwapped = true;
    setTimeout(() => { justSwapped = false; }, SWAP_GUARD_MS);
  }

  /** The button she tapped is redrawn elsewhere, so give keyboard and VoiceOver users a place to carry on from. */
  function refocus(place) {
    focusPlace = place;
    if (popping) return;
    const card = place && document.getElementById(`week-place-${place}`);
    const target = (card && (card.querySelector('a') || card)) || document.getElementById('week-next-title');
    if (target) target.focus({ preventScroll: true });
  }

  /** A job ticked inside a sheet redraws the row that opened it, so the focus has nowhere to return to. */
  function onClosed() {
    setTimeout(() => { if (alive && document.activeElement === document.body) refocus(); });
  }

  /** @param {{ early?: boolean, place?: string }} [opts]  early: ticked from Coming up. place: the bed card she was on */
  function setDone(task, done, { early = false, place } = {}) {
    let moved = null;
    store.update((s) => { moved = mark(s, task, done); });
    toast(done ? [early ? 'Marked done. Nice and early' : 'Marked done', moved].filter(Boolean).join('. ') : moved || undoneMessage(task));
    refocus(place);
  }

  function setManyDone(tasks, done, { place } = {}) {
    const moved = [];
    store.update((s) => { for (const task of tasks) moved.push(mark(s, task, done)); });
    toast([done ? 'Marked done' : 'Back on your list', ...(done ? new Set(moved.filter(Boolean)) : [])].join('. '));
    refocus(place);
  }

  /** One job ticked inside an open group: no message, because the sheet is still in front. */
  function tickInGroup(task, done) {
    store.update((s) => { mark(s, task, done); });
  }

  /**
   * Record a tick, or take it back. A sowing or planting job also moves its plant on a stage, or back again.
   * Returns what to tell her about that, or null.
   */
  function mark(s, task, done) {
    const doneOn = s.tasks.done[task.key];
    if (done) s.tasks.done[task.key] = toISO(today());
    else delete s.tasks.done[task.key];
    const entry = task.plantUid && s.myPlants.find((p) => p.uid === task.plantUid);
    const status = entry && (done ? advanceStage(entry, task, toISO(today())) : undoStage(entry, task, doneOn));
    if (!status) return null;
    const plant = resolvePlant(entry.plantId, s.customPlants);
    const name = plant ? plant.name : 'This plant';
    return done ? `${name} is now ${STAGE_WORDS[status]}` : `Not done. ${name} is back to “${STAGE_BACK[status]}”`;
  }

  /** When a stage she set herself no longer matches the job she un-ticked, say so. */
  function undoneMessage(task) {
    const entry = task.plantUid && store.getState().myPlants.find((p) => p.uid === task.plantUid);
    if (entry && task.type === 'sow-indoors' && entry.status === 'started') return 'Not done. The plant is still marked as started indoors';
    if (entry && ['sow', 'plant'].includes(task.type) && entry.status === 'growing') return 'Not done. The plant is still marked as growing';
    return 'Back on your list';
  }

  function snooze(task) {
    const until = addDays(today(), SNOOZE_DAYS);
    store.update((s) => { s.tasks.snoozed[task.key] = toISO(until); });
    toast(`You will see this again ${fmtDate(until)}`);
    refocus();
  }
}

/** True when opened from the home screen icon rather than in the browser. */
function isHomeScreenApp() {
  return Boolean(navigator.standalone) || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
}
