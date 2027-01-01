// #/yard: the map, adding and moving beds, and the list of beds.

import { h, mount, openSheet, plantIcon, toast } from '../../ui.js';
import { clashPairs } from '../../engine/companions.js';
import { soilSummary } from '../../engine/soil.js';
import { createMap, nameBoxes, drawBed, eachPlantInBed, s, thingTargets } from './map.js';
import {
  REMOVABLE, findSpot, gripCorner, hiddenThings, isPortrait, mapToScreen, moveOnScreen, moveRect, resizeOnScreen, resizeToCorner, roundRect,
  screenSize, screenToMap,
} from './geometry.js';
import { openBedSheet, newBedDefaults, deleteBed, saveDetails } from './bed-sheet.js';
import { SUN, KIND, SOIL, isPlanned } from './words.js';

const ZOOMS = [1, 1.6, 2.4];      // 1 = the whole yard fits
const WIDEST_PORTRAIT = 460;      // pixels; any wider and the turned map gets too tall
const NUDGE = 4;                  // map units per tap
const EDGE = 36;                  // pixels to keep clear around a bed when scrolling it into view

// Remembered while the app is open, so coming back to the map finds it as she left it.
const memory = { zoom: 0, left: 0, top: 0, showSun: false, moveNext: null };

/** Open the map with this bed ready to move. */
export function moveBedOnMap(bedId, navigate) {
  memory.moveNext = bedId;
  navigate('#/yard');
}

export function renderMapPage(root, { store, navigate }) {
  let scale = 1;
  let placing = null;       // { id: string|null, bed: working copy }
  let drag = null;
  let sheet = null;
  let portrait = null;      // street along the bottom? Decided by the width available
  let hidden = [];          // what she has taken off the map
  let map = null;           // { svg, bedLayer, height, placeLabels } for the current orientation

  // ---------- Layout ----------

  const pan = h('div', { class: 'yard-pan', role: 'region', 'aria-label': 'Yard map' });
  const caption = h('p', { class: 'yard-caption' });
  const zoomOut = h('button', { class: 'btn yard-tool', type: 'button', onclick: () => zoomTo(memory.zoom - 1) }, 'Zoom out');
  const zoomIn = h('button', { class: 'btn yard-tool', type: 'button', onclick: () => zoomTo(memory.zoom + 1) }, 'Zoom in');
  const fit = h('button', { class: 'btn yard-tool', type: 'button', onclick: () => zoomTo(0) }, 'Fit');
  const sunToggle = h('button', {
    class: 'chip chip--toggle yard-sun-toggle', type: 'button',
    onclick: () => { memory.showSun = !memory.showSun; showSun(); },
  }, 'Show sun and shade');
  const key = (level, text) => h('li', null, h('span', { class: `yard-key yard-key--${level}` }), text);
  const legend = h('div', { class: 'yard-legend' },
    h('ul', null, key('full', 'Full sun'), key('part', 'Part sun'), key('shade', 'Shade')),
    h('p', null, 'Estimated from the house and trees. It changes with the season.'));
  const plannedKey = h('p', { class: 'yard-planned-key' },
    h('span', { class: 'yard-key yard-key--planned' }), 'Dashed = planned');
  const things = h('div', { class: 'yard-removed' });
  const actions = h('div', { class: 'yard-actions' });
  const list = h('section', { class: 'section' });
  const mapBlock = h('div', { class: 'yard-mapblock' },
    pan, caption, things, plannedKey,
    h('div', { class: 'yard-tools' }, h('div', { class: 'yard-zoom' }, zoomOut, zoomIn, fit), sunToggle),
    legend);

  const lede = h('p', { class: 'page-lede' }, 'Mark your beds to see what would grow well in each one.');
  const soilLine = h('p', null);
  const soilCard = h('a', { class: 'card card--link yard-soilcard', href: '#/yard/soil' }, h('h2', null, 'Your soil'), soilLine);
  const addButton = h('button', { class: 'btn btn--primary yard-add', type: 'button', onclick: addBed }, 'Add a bed');
  mount(root,
    h('div', { class: 'yard-top' }, h('h1', { class: 'page-title' }, 'Your yard'), addButton),
    lede,
    mapBlock, actions, soilCard, list);

  // ---------- Zoom and pan ----------

  const roomFor = (turned) => Math.min(mapBlock.clientWidth, turned ? WIDEST_PORTRAIT : Infinity) - 4;   // less the border

  function layout() {
    const turn = isPortrait(mapBlock.clientWidth);
    const off = hiddenThings(store.getState());
    if (turn !== portrait || off.join() !== hidden.join()) {
      portrait = turn;
      hidden = [...off];
      map = createMap({ label: 'Map of the yard', portrait, hidden });
      pan.replaceChildren(map.svg);
      pan.classList.toggle('yard-pan--portrait', portrait);
      showSun();
    }
    memory.zoom = Math.max(0, Math.min(ZOOMS.length - 1, memory.zoom));
    const size = screenSize(portrait);
    const whole = roomFor(portrait) / size.w;
    scale = whole * ZOOMS[memory.zoom];
    map.svg.style.width = `${size.w * scale}px`;
    map.svg.style.height = `${map.height * scale}px`;
    pan.style.height = `${map.height * whole + 4}px`;   // the frame stays one size, so the buttons below never jump
    const zoomed = memory.zoom > 0;
    pan.classList.toggle('yard-pan--fit', !zoomed);
    if (zoomed) pan.setAttribute('tabindex', '0');
    else pan.removeAttribute('tabindex');
    zoomOut.disabled = !zoomed;
    fit.disabled = !zoomed;
    zoomIn.disabled = memory.zoom >= ZOOMS.length - 1;
    caption.textContent = `A simple sketch of the yard. ${portrait ? 'The street is at the bottom.' : 'North is up.'}${zoomed ? ' Swipe the map to see the rest.' : ''}`;
    drawBeds();
  }

  /** The part of the map in the frame, in map units. */
  function visible() {
    const size = screenSize(portrait);
    return screenToMap({
      x: pan.scrollLeft / scale,
      y: pan.scrollTop / scale,
      w: Math.min(size.w, pan.clientWidth / scale),
      h: Math.min(size.h, pan.clientHeight / scale),
    }, portrait);
  }

  /** Lay the map out again around what she was looking at, or the bed she is placing. */
  function relayout() {
    const v = placing ? placing.bed : visible();
    const middle = { x: v.x + v.w / 2, y: v.y + v.h / 2 };
    layout();
    const at = mapToScreen(middle, portrait);
    pan.scrollLeft = at.x * scale - pan.clientWidth / 2;
    pan.scrollTop = at.y * scale - pan.clientHeight / 2;
  }

  function zoomTo(zoom) {
    memory.zoom = zoom;
    relayout();
  }

  /** The part of the window between the header and whatever covers the bottom (the tabs, or the placing buttons). */
  function clearBand() {
    const header = document.querySelector('.app-header');
    const tabs = document.querySelector('.tabbar');
    const top = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    let bottom = tabs ? tabs.getBoundingClientRect().top : window.innerHeight;
    if (placing) bottom = Math.min(bottom, actions.getBoundingClientRect().top);
    return bottom - top > 120 ? { top, bottom } : { top: 0, bottom: window.innerHeight };
  }

  /** Scroll the map, then the page, just enough to show a bed. */
  function reveal(bed) {
    const at = mapToScreen(bed, portrait);
    const left = at.x * scale - EDGE;
    const right = (at.x + at.w) * scale + EDGE - pan.clientWidth;
    const top = at.y * scale - EDGE;
    const bottom = (at.y + at.h) * scale + EDGE - pan.clientHeight;
    if (pan.scrollLeft > left || right > left) pan.scrollLeft = left;
    else if (pan.scrollLeft < right) pan.scrollLeft = right;
    if (pan.scrollTop > top || bottom > top) pan.scrollTop = top;
    else if (pan.scrollTop < bottom) pan.scrollTop = bottom;

    const band = clearBand();
    const box = map.svg.getBoundingClientRect();
    const above = box.top + at.y * scale - EDGE - band.top;
    const below = box.top + (at.y + at.h) * scale + EDGE - band.bottom;
    if (above < 0 || below > above) window.scrollBy(0, above);
    else if (below > 0) window.scrollBy(0, below);
  }

  function showSun() {
    map.svg.classList.toggle('yard-map--sun', memory.showSun);
    sunToggle.setAttribute('aria-pressed', String(memory.showSun));
    legend.hidden = !memory.showSun;
  }

  pan.addEventListener('scroll', () => { memory.left = pan.scrollLeft; memory.top = pan.scrollTop; }, { passive: true });

  // ---------- Beds on the map ----------

  let moving = null;        // the parts of the bed being placed

  function drawBeds() {
    if (drag) return;
    const state = store.getState();
    const { bedLayer, thingLayer } = map;
    drawThings();
    thingLayer.replaceChildren(...(placing ? [] : thingTargets(hidden, scale, portrait)));
    for (const el of thingLayer.children) {
      el.addEventListener('click', () => askAbout(el.dataset.thing));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); askAbout(el.dataset.thing); }
      });
    }
    bedLayer.replaceChildren();
    plannedKey.hidden = !state.beds.some(isPlanned);
    const others = state.beds.filter((b) => !placing || b.id !== placing.id);
    const names = nameBoxes(others, scale, portrait);
    map.placeLabels(others, scale);
    for (const bed of others) {
      const g = drawBed(bed, { scale, portrait, nameAt: names.get(bed.id), plants: eachPlantInBed(state, bed.id) });
      if (placing) {
        g.classList.add('yard-bed--resting');
      } else {
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.setAttribute('aria-label', `${bed.name}. Open details.`);
        g.dataset.bed = bed.id;
        g.addEventListener('click', (e) => openTouched(e, bed.id));
        g.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetails(bed.id); }
        });
      }
      bedLayer.append(g);
    }
    if (placing) {
      // The pictures are redrawn as she drags; the two touch targets on top stay put,
      // because a touch is lost if the thing being touched is removed.
      moving = {
        art: s('g', { class: 'yard-moving__art' }),
        body: s('rect', { class: 'yard-bed__hit' }),
        grip: s('circle', { class: 'yard-grip__hit' }),
      };
      const group = s('g', { class: 'yard-moving' }, moving.art, moving.body, moving.grip);
      bedLayer.append(group);
      drawMoving();
      group.addEventListener('pointerdown', startDrag);
      // Older iPhones ignore touch-action inside an SVG, so stop the page from panning here too.
      group.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    }
  }

  /** Touch targets are bigger than small beds and can overlap a neighbor, so open what was actually touched. */
  function openTouched(e, bedId) {
    const under = document.elementsFromPoint(e.clientX, e.clientY);
    const soil = under.find((el) => el.classList.contains('yard-bed__soil'));
    const thing = under.find((el) => el.classList.contains('yard-thing'));
    if (!soil && thing) askAbout(thing.dataset.thing);
    else showDetails(soil ? soil.parentNode.dataset.bed : bedId);
  }

  // ---------- Taking things off the map ----------

  function drawThings() {
    const { yardHintSeen } = store.getState().settings;
    mount(things, hidden.length
      ? [h('p', null, hidden.length === 1 ? 'You took one thing off the map.' : `You took ${hidden.length} things off the map.`),
        h('button', { class: 'btn btn--small yard-putback', type: 'button', onclick: putBack }, 'Put back what I removed')]
      : !yardHintSeen && h('p', null, 'Something on the map that is not in your yard? Tap it to take it off.'));
  }

  function askAbout(id) {
    const thing = REMOVABLE.find((t) => t.id === id);
    const answer = (gone) => () => {
      sheet.close();
      const ok = store.update((st) => {
        st.settings.yardHintSeen = true;
        if (gone) st.settings.yardHidden = [...new Set([...hiddenThings(st), id])];
      });
      if (gone) toast(ok ? 'Taken off the map' : 'This phone is out of space, so that was not saved');
    };
    sheet = openSheet({
      title: 'Is this still in your yard?',
      content: h('p', null, `This ${thing.what} was in the photo the map was drawn from. If it is gone, take it off the map. You can put it back later.`),
      footer: [
        h('button', { class: 'btn', type: 'button', onclick: answer(false) }, 'Keep it'),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: answer(true) }, 'Take it off the map'),
      ],
    });
  }

  function putBack() {
    const ok = store.update((st) => { st.settings.yardHidden = []; });
    toast(ok ? 'Everything is back on the map' : 'This phone is out of space, so that was not saved');
  }

  function drawMoving() {
    const { bed, id } = placing;
    const g = drawBed(bed, { scale, portrait, highlight: true, plants: id ? eachPlantInBed(store.getState(), id) : [] });
    const r = 15 / scale;
    const at = mapToScreen(bed, portrait);
    const gx = at.x + at.w + r * 0.5;
    const gy = at.y + at.h + r * 0.5;
    const grip = s('g', { class: 'yard-grip' },
      s('circle', { class: 'yard-grip__dot', cx: gx, cy: gy, r }),
      s('path', {
        class: 'yard-grip__arrow',
        d: `M${gx - r * 0.45} ${gy - r * 0.45}L${gx + r * 0.45} ${gy + r * 0.45}M${gx - r * 0.45} ${gy}V${gy - r * 0.45}H${gx}M${gx + r * 0.45} ${gy}V${gy + r * 0.45}H${gx}`,
      }));
    moving.art.replaceChildren(g, grip);

    const reach = 48 / scale;
    const set = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); };
    const w = Math.max(at.w, reach);
    const tall = Math.max(at.h, reach);
    set(moving.body, { x: at.x + (at.w - w) / 2, y: at.y + (at.h - tall) / 2, width: w, height: tall });
    set(moving.grip, { cx: gx + r * 0.4, cy: gy + r * 0.4, r: reach / 2 });
  }

  // ---------- Dragging ----------

  function toMap(e) {
    const box = map.svg.getBoundingClientRect();
    return screenToMap({ x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale }, portrait);
  }

  function startDrag(e) {
    if (drag || (e.button && e.button !== 0)) return;
    e.preventDefault();
    const at = toMap(e);
    const { bed } = placing;
    const resizing = e.target === moving.grip;
    const held = resizing ? gripCorner(bed, portrait) : bed;
    const start = { clientX: e.clientX, clientY: e.clientY };
    drag = { pointer: e.pointerId, resizing, start, last: start, moved: false, dx: at.x - held.x, dy: at.y - held.y, frame: 0 };
    map.svg.classList.add('yard-map--dragging');
    window.addEventListener('pointermove', onDrag);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  function applyDrag() {
    const at = toMap(drag.last);
    const to = { x: at.x - drag.dx, y: at.y - drag.dy };
    placing.bed = drag.resizing ? resizeToCorner(placing.bed, to, portrait, hidden) : moveRect(placing.bed, to.x, to.y, hidden);
    drawMoving();
  }

  function onDrag(e) {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.last = { clientX: e.clientX, clientY: e.clientY };
    if (Math.hypot(e.clientX - drag.start.clientX, e.clientY - drag.start.clientY) > 8) drag.moved = true;
    applyDrag();
  }

  /** While a bed is held near the edge of what she can see, move the map (or the page) that way. */
  function edgeScroll() {
    if (!drag) return;
    if (drag.moved) {
      const box = pan.getBoundingClientRect();
      const band = clearBand();
      const pull = (pos, lo, hi) => (pos < lo + 28 ? -5 : pos > hi - 28 ? 5 : 0);
      const down = pull(drag.last.clientY, Math.max(box.top, band.top), Math.min(box.bottom, band.bottom));
      const before = [pan.scrollLeft, pan.scrollTop, window.scrollY];
      pan.scrollLeft += pull(drag.last.clientX, box.left, box.right);
      pan.scrollTop += down;
      // The frame has no more to give, so move the page, but only while some of the map is out of sight that way.
      if (pan.scrollTop === before[1] && ((down < 0 && box.top < band.top) || (down > 0 && box.bottom > band.bottom))) window.scrollBy(0, down);
      if (pan.scrollLeft !== before[0] || pan.scrollTop !== before[1] || window.scrollY !== before[2]) applyDrag();
    }
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  function endDrag(e) {
    if (e && drag && e.pointerId !== drag.pointer) return;
    if (drag) cancelAnimationFrame(drag.frame);
    drag = null;
    map.svg.classList.remove('yard-map--dragging');
    window.removeEventListener('pointermove', onDrag);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    if (placing) {
      placing.bed = roundRect(placing.bed);
      drawMoving();
    }
  }

  // ---------- Adding and moving ----------

  function startPlacing(next) {
    placing = next;
    drawBeds();
    drawActions();
    centre(placing.bed);
  }

  /** Bring a bed to the middle of the space she can see. */
  function centre(bed) {
    reveal(bed);
    const at = mapToScreen(bed, portrait);
    const band = clearBand();
    const middle = map.svg.getBoundingClientRect().top + (at.y + at.h / 2) * scale;
    window.scrollBy(0, middle - (band.top + band.bottom) / 2);
  }

  function addBed() {
    const rect = findSpot({ w: 40, h: 20 }, visible(), store.getState().beds, hidden);
    startPlacing({ id: null, bed: newBedDefaults(rect, store.getState()) });
  }

  function stopPlacing() {
    placing = null;
    drawBeds();
    drawActions();
  }

  function donePlacing() {
    const { id, bed } = placing;
    if (id) {
      store.update((st) => {
        const saved = st.beds.find((b) => b.id === id);
        if (saved) Object.assign(saved, { x: bed.x, y: bed.y, w: bed.w, h: bed.h });
      });
      stopPlacing();
      showDetails(id, bed);
      return;
    }
    // A new bed: fill in the guesses from where it ended up. Closing the sheet goes back to placing it.
    const guessed = newBedDefaults({ x: bed.x, y: bed.y, w: bed.w, h: bed.h }, store.getState());
    sheet = openBedSheet({
      bed: guessed,
      isNew: true,
      state: store.getState(),
      onSave(values) {
        const beds = store.getState().beds;
        const saved = { id: store.uid('bed'), ...values, name: values.name || nextName(beds) };
        placing = null;
        const ok = store.update((st) => { st.beds.push(saved); });
        drawBeds();
        drawActions();
        toast(ok ? `${saved.name} is on the map` : 'This phone is out of space, so the bed was not saved');
      },
    });
  }

  function nextName(beds) {
    let n = beds.length + 1;
    while (beds.some((b) => b.name === `Bed ${n}`)) n += 1;
    return `Bed ${n}`;
  }

  function showDetails(id, draft) {
    const bed = store.getState().beds.find((b) => b.id === id);
    if (!bed) return;
    sheet = openBedSheet({
      bed: { ...bed, ...draft },
      isNew: false,
      state: store.getState(),
      onOpenPage(values) { saveDetails(store, id, values); navigate(`#/yard/bed/${id}`); },
      onSave(values) { saveDetails(store, id, values); toast('Bed saved'); },
      onMove(values) { startPlacing({ id, bed: { ...values, name: values.name || bed.name } }); },
      async onDelete(values) { if (!(await deleteBed(store, bed)) && root.contains(pan)) showDetails(id, values); },
    });
  }

  // ---------- Below the map ----------

  function drawActions() {
    root.classList.toggle('yard-is-placing', Boolean(placing));
    if (!placing) {
      mount(actions);
      return;
    }
    const step = (label, spoken, fn) => h('button', {
      class: 'btn yard-step-btn', type: 'button', 'aria-label': spoken,
      onclick: () => { placing.bed = fn(placing.bed); drawMoving(); reveal(placing.bed); },
    }, label);
    const arrow = (path, spoken, dx, dy) => step(
      s('svg', { viewBox: '0 0 24 24', width: 26, height: 26, class: 'yard-arrow', 'aria-hidden': 'true' }, s('path', { d: path })),
      spoken, (b) => moveOnScreen(b, dx * NUDGE, dy * NUDGE, portrait, hidden));
    mount(actions, h('div', { class: 'card yard-placing' },
      h('p', null, h('strong', null, 'Drag the bed into place.'), ' Pull the round handle to resize it.'),
      h('div', { class: 'yard-placing__grid' },
        arrow('M15 5l-7 7 7 7', 'Move left', -1, 0),
        arrow('M5 15l7-7 7 7', 'Move up', 0, -1),
        arrow('M5 9l7 7 7-7', 'Move down', 0, 1),
        arrow('M9 5l7 7-7 7', 'Move right', 1, 0),
        step('Wider', null, (b) => resizeOnScreen(b, NUDGE, 0, portrait, hidden)),
        step('Narrower', null, (b) => resizeOnScreen(b, -NUDGE, 0, portrait, hidden)),
        step('Longer', null, (b) => resizeOnScreen(b, 0, NUDGE, portrait, hidden)),
        step('Shorter', null, (b) => resizeOnScreen(b, 0, -NUDGE, portrait, hidden))),
      h('div', { class: 'yard-placing__done' },
        h('button', { class: 'btn', type: 'button', onclick: stopPlacing }, 'Cancel'),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: donePlacing }, 'Done placing'))));
  }

  function drawList() {
    const state = store.getState();
    soilLine.textContent = soilSummary(state.soilTest) || 'Done a soil test? Note the results here and the advice will fit your yard.';
    lede.hidden = state.beds.length > 0;   // once she has beds, the map itself matters more
    if (!state.beds.length) {
      mount(list, h('div', { class: 'empty' },
        plantIcon('_sprout', { size: 96 }),
        h('h2', null, 'No beds yet'),
        h('p', null, 'Mark each bed, border or group of pots you have, or would like to add. Then Garden Helper can suggest what to plant where.'),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: addBed }, 'Add a bed')));
      return;
    }
    const card = (bed) => {
      const plants = eachPlantInBed(state, bed.id);
      return h('a', { class: 'card card--link yard-bedcard', href: `#/yard/bed/${bed.id}` },
        h('h3', null, bed.name),
        bedChips(bed, clashPairs(bed.id, state).length > 0),
        h('div', { class: 'yard-bedcard__plants' },
          plants.length
            ? [plants.slice(0, 12).map((p) => plantIcon(p.id, { size: 36, category: p.category, alt: p.name })),
              plants.length > 12 && h('span', { class: 'small' }, `and ${plants.length - 12} more`)]
            : h('span', { class: 'muted' }, 'Nothing planted yet. See what could go here.')));
    };
    const group = (title, beds) => beds.length > 0 && h('div', { class: 'yard-bedgroup' },
      h('h2', null, title), h('div', { class: 'stack' }, beds.map(card)));
    mount(list,
      group('Your beds', state.beds.filter((b) => !isPlanned(b))),
      group('Beds you are planning', state.beds.filter(isPlanned)));
  }

  // ---------- Start ----------

  const { left, top } = memory;
  layout();
  pan.scrollLeft = left;
  pan.scrollTop = top;
  drawActions();
  drawList();

  if (memory.moveNext) {
    const bed = store.getState().beds.find((b) => b.id === memory.moveNext);
    memory.moveNext = null;
    if (bed) startPlacing({ id: bed.id, bed: { ...bed } });
  }

  const unsubscribe = store.subscribe(() => {
    if (placing && placing.id && !store.getState().beds.some((b) => b.id === placing.id)) { endDrag(); placing = null; }
    if (hiddenThings(store.getState()).join() !== hidden.join()) { endDrag(); layout(); }
    else drawBeds();
    if (!placing) drawActions();
    drawList();
  });

  // Turning the phone redraws the map the other way round. A bed being placed keeps its spot in the yard.
  let lastWidth = mapBlock.clientWidth;
  const watcher = new ResizeObserver(() => {
    const width = mapBlock.clientWidth;
    if (!width || width === lastWidth) return;
    lastWidth = width;
    endDrag();
    relayout();
    if (placing) centre(placing.bed);
  });
  watcher.observe(mapBlock);

  return () => {
    root.classList.remove('yard-is-placing');
    placing = null;
    endDrag();
    if (sheet) sheet.close();
    unsubscribe();
    watcher.disconnect();
  };
}

export function bedChips(bed, clash = false) {
  return h('div', { class: 'yard-chips' },
    isPlanned(bed) && h('span', { class: 'chip yard-chip--planned' }, 'Planned'),
    SUN[bed.sun] && h('span', { class: `chip ${bed.sun === 'shade' ? 'chip--water' : 'chip--sun'}` }, SUN[bed.sun]),
    KIND[bed.kind] && h('span', { class: 'chip' }, KIND[bed.kind]),
    bed.soil && bed.soil !== 'unknown' && SOIL[bed.soil] && h('span', { class: 'chip chip--soil' }, SOIL[bed.soil]),
    bed.drainage === 'wet' && h('span', { class: 'chip chip--water' }, 'Stays wet'),
    clash && h('span', { class: 'chip chip--alert' }, 'Not good neighbors'));
}
