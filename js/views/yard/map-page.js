// #/yard: the map, adding and moving beds, and the list of beds.

import { h, mount, plantIcon, toast } from '../../ui.js';
import { YARD } from '../../engine/recommend.js';
import { createMap, drawBed, plantsInBed, s } from './map.js';
import { findSpot, moveRect, resizeRect } from './geometry.js';
import { openBedSheet, newBedDefaults, deleteBed, saveDetails } from './bed-sheet.js';
import { SUN, KIND, SOIL } from './words.js';

const COMFORTABLE_HEIGHT = 300;   // pixels tall before zooming in
const NUDGE = 4;                  // map units per tap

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

  // ---------- Layout ----------

  const { svg, bedLayer } = createMap({ label: 'Map of the yard' });
  const pan = h('div', { class: 'yard-pan', tabindex: 0, role: 'region', 'aria-label': 'Yard map. Scroll to see more.' });
  pan.append(svg);
  const caption = h('p', { class: 'yard-caption' });
  const zoomOut = h('button', { class: 'btn yard-tool', type: 'button', onclick: () => zoomTo(memory.zoom - 1) }, 'Zoom out');
  const zoomIn = h('button', { class: 'btn yard-tool', type: 'button', onclick: () => zoomTo(memory.zoom + 1) }, 'Zoom in');
  const fit = h('button', { class: 'btn yard-tool', type: 'button', onclick: () => zoomTo(-1) }, 'Fit');
  const sunToggle = h('button', {
    class: 'chip chip--toggle yard-sun-toggle', type: 'button',
    onclick: () => { memory.showSun = !memory.showSun; showSun(); },
  }, 'Show sun and shade');
  const key = (level, text) => h('li', null, h('span', { class: `yard-key yard-key--${level}` }), text);
  const legend = h('div', { class: 'yard-legend' },
    h('ul', null, key('full', 'Full sun'), key('part', 'Part sun'), key('shade', 'Shade')),
    h('p', null, 'Estimated from the house and trees. It changes with the season.'));
  const actions = h('div', { class: 'yard-actions' });
  const list = h('section', { class: 'section' });
  const mapBlock = h('div', { class: 'yard-mapblock' },
    pan, caption,
    h('div', { class: 'yard-tools' }, h('div', { class: 'yard-zoom' }, zoomOut, zoomIn, fit), sunToggle),
    legend);

  mount(root,
    h('h1', { class: 'page-title' }, 'Your yard'),
    h('p', { class: 'page-lede' }, 'Mark your beds to see what would grow well in each one.'),
    mapBlock, actions, list);

  // ---------- Zoom and pan ----------

  // Zoom -1 shows the whole yard; 0 is the comfortable starting size; 1 and 2 are closer.
  function scaleFor(zoom) {
    const whole = pan.clientWidth / YARD.width;
    if (zoom < 0) return whole;
    return Math.max(whole, COMFORTABLE_HEIGHT / YARD.height) * [1, 1.5, 2.2][zoom];
  }
  const smallestZoom = () => (scaleFor(0) > scaleFor(-1) * 1.02 ? -1 : 0);

  function layout() {
    memory.zoom = Math.max(smallestZoom(), Math.min(2, memory.zoom));
    scale = scaleFor(memory.zoom);
    svg.style.width = `${YARD.width * scale}px`;
    svg.style.height = `${YARD.height * scale}px`;
    svg.style.setProperty('--yard-label', `${Math.min(16.5, 14 / scale)}px`);
    zoomOut.disabled = memory.zoom <= smallestZoom();
    zoomIn.disabled = memory.zoom >= 2;
    fit.disabled = zoomOut.disabled;
    const pans = YARD.width * scale > pan.clientWidth + 2;
    caption.textContent = `A simple sketch of the yard. North is up.${pans ? ' Swipe the map to see the rest.' : ''}`;
    drawBeds();
  }

  function visible() {
    return {
      x: pan.scrollLeft / scale,
      y: pan.scrollTop / scale,
      w: Math.min(YARD.width, pan.clientWidth / scale),
      h: Math.min(YARD.height, pan.clientHeight / scale),
    };
  }

  function zoomTo(zoom) {
    const v = visible();
    const centre = placing
      ? { x: placing.bed.x + placing.bed.w / 2, y: placing.bed.y + placing.bed.h / 2 }
      : { x: v.x + v.w / 2, y: v.y + v.h / 2 };
    memory.zoom = zoom;
    layout();
    pan.scrollLeft = centre.x * scale - pan.clientWidth / 2;
    pan.scrollTop = centre.y * scale - pan.clientHeight / 2;
  }

  /** Scroll the map just enough to show a bed. */
  function reveal(bed) {
    const margin = 36;
    const left = bed.x * scale - margin;
    const right = (bed.x + bed.w) * scale + margin - pan.clientWidth;
    const top = bed.y * scale - margin;
    const bottom = (bed.y + bed.h) * scale + margin - pan.clientHeight;
    if (pan.scrollLeft > left || right > left) pan.scrollLeft = left;
    else if (pan.scrollLeft < right) pan.scrollLeft = right;
    if (pan.scrollTop > top || bottom > top) pan.scrollTop = top;
    else if (pan.scrollTop < bottom) pan.scrollTop = bottom;
  }

  function showSun() {
    svg.classList.toggle('yard-map--sun', memory.showSun);
    sunToggle.setAttribute('aria-pressed', String(memory.showSun));
    legend.hidden = !memory.showSun;
  }

  pan.addEventListener('scroll', () => { memory.left = pan.scrollLeft; memory.top = pan.scrollTop; }, { passive: true });

  // ---------- Beds on the map ----------

  let moving = null;        // the parts of the bed being placed

  function drawBeds() {
    if (drag) return;
    const state = store.getState();
    bedLayer.replaceChildren();
    for (const bed of state.beds) {
      if (placing && placing.id === bed.id) continue;
      const g = drawBed(bed, { scale, plants: plantsInBed(state, bed.id) });
      if (placing) {
        g.classList.add('yard-bed--resting');
      } else {
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.setAttribute('aria-label', `${bed.name}. Open details.`);
        g.addEventListener('click', () => showDetails(bed.id));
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

  function drawMoving() {
    const { bed, id } = placing;
    const g = drawBed(bed, { scale, highlight: true, label: false, plants: id ? plantsInBed(store.getState(), id) : [] });
    const r = 15 / scale;
    const gx = bed.x + bed.w + r * 0.5;
    const gy = bed.y + bed.h + r * 0.5;
    const grip = s('g', { class: 'yard-grip' },
      s('circle', { class: 'yard-grip__dot', cx: gx, cy: gy, r }),
      s('path', {
        class: 'yard-grip__arrow',
        d: `M${gx - r * 0.45} ${gy - r * 0.45}L${gx + r * 0.45} ${gy + r * 0.45}M${gx - r * 0.45} ${gy}V${gy - r * 0.45}H${gx}M${gx + r * 0.45} ${gy}V${gy + r * 0.45}H${gx}`,
      }));
    moving.art.replaceChildren(g, grip);

    const reach = 48 / scale;
    const set = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); };
    const w = Math.max(bed.w, reach);
    const tall = Math.max(bed.h, reach);
    set(moving.body, { x: bed.x + (bed.w - w) / 2, y: bed.y + (bed.h - tall) / 2, width: w, height: tall });
    set(moving.grip, { cx: gx + r * 0.4, cy: gy + r * 0.4, r: reach / 2 });
  }

  // ---------- Dragging ----------

  function toMap(e) {
    const box = svg.getBoundingClientRect();
    return { x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale };
  }

  function startDrag(e) {
    if (drag || (e.button && e.button !== 0)) return;
    e.preventDefault();
    const at = toMap(e);
    const { bed } = placing;
    const resizing = e.target === moving.grip;
    drag = {
      pointer: e.pointerId, resizing, last: { clientX: e.clientX, clientY: e.clientY },
      dx: at.x - (resizing ? bed.w : bed.x),
      dy: at.y - (resizing ? bed.h : bed.y),
      frame: 0,
    };
    svg.classList.add('yard-map--dragging');
    window.addEventListener('pointermove', onDrag);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  function applyDrag() {
    const at = toMap(drag.last);
    const change = drag.resizing ? resizeRect : moveRect;
    placing.bed = change(placing.bed, at.x - drag.dx, at.y - drag.dy);
    drawMoving();
  }

  function onDrag(e) {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.last = { clientX: e.clientX, clientY: e.clientY };
    applyDrag();
  }

  /** While a bed is held near the edge of the window, pan the map that way. */
  function edgeScroll() {
    if (!drag) return;
    const box = pan.getBoundingClientRect();
    const pull = (pos, lo, hi) => (pos < lo + 28 ? -5 : pos > hi - 28 ? 5 : 0);
    const before = [pan.scrollLeft, pan.scrollTop];
    pan.scrollLeft += pull(drag.last.clientX, box.left, box.right);
    pan.scrollTop += pull(drag.last.clientY, box.top, box.bottom);
    if (pan.scrollLeft !== before[0] || pan.scrollTop !== before[1]) applyDrag();
    drag.frame = requestAnimationFrame(edgeScroll);
  }

  function endDrag(e) {
    if (e && drag && e.pointerId !== drag.pointer) return;
    if (drag) cancelAnimationFrame(drag.frame);
    drag = null;
    svg.classList.remove('yard-map--dragging');
    window.removeEventListener('pointermove', onDrag);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    if (placing) {
      const { x, y, w, h: tall } = placing.bed;
      Object.assign(placing.bed, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(tall) });
      drawMoving();
    }
  }

  // ---------- Adding and moving ----------

  function startPlacing(next) {
    placing = next;
    drawBeds();
    drawActions();
    reveal(placing.bed);
    mapBlock.scrollIntoView({ block: 'start' });
  }

  function addBed() {
    const rect = findSpot({ w: 40, h: 20 }, visible(), store.getState().beds);
    startPlacing({ id: null, bed: newBedDefaults(rect) });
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
    const guessed = newBedDefaults({ x: bed.x, y: bed.y, w: bed.w, h: bed.h });
    sheet = openBedSheet({
      bed: guessed,
      isNew: true,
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
      mount(actions, store.getState().beds.length
        ? h('button', { class: 'btn btn--primary btn--block', type: 'button', onclick: addBed }, 'Add a bed') : null);
      return;
    }
    const step = (label, spoken, fn) => h('button', {
      class: 'btn yard-step-btn', type: 'button', 'aria-label': spoken,
      onclick: () => { placing.bed = fn(placing.bed); drawMoving(); reveal(placing.bed); },
    }, label);
    const arrow = (path, spoken, dx, dy) => step(
      s('svg', { viewBox: '0 0 24 24', width: 26, height: 26, class: 'yard-arrow', 'aria-hidden': 'true' }, s('path', { d: path })),
      spoken, (b) => moveRect(b, b.x + dx * NUDGE, b.y + dy * NUDGE));
    mount(actions, h('div', { class: 'card yard-placing' },
      h('p', null, h('strong', null, 'Drag the bed into place.'), ' Pull the round handle to change its size, or use these buttons.'),
      h('div', { class: 'yard-placing__grid' },
        arrow('M15 5l-7 7 7 7', 'Move left', -1, 0),
        arrow('M5 15l7-7 7 7', 'Move up', 0, -1),
        arrow('M5 9l7 7 7-7', 'Move down', 0, 1),
        arrow('M9 5l7 7-7 7', 'Move right', 1, 0),
        step('Wider', null, (b) => resizeRect(b, b.w + NUDGE, b.h)),
        step('Narrower', null, (b) => resizeRect(b, b.w - NUDGE, b.h)),
        step('Longer', null, (b) => resizeRect(b, b.w, b.h + NUDGE)),
        step('Shorter', null, (b) => resizeRect(b, b.w, b.h - NUDGE))),
      h('div', { class: 'yard-placing__done' },
        h('button', { class: 'btn', type: 'button', onclick: stopPlacing }, 'Cancel'),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: donePlacing }, 'Done placing'))));
  }

  function drawList() {
    const state = store.getState();
    if (!state.beds.length) {
      mount(list, h('div', { class: 'empty' },
        plantIcon('_sprout', { size: 96 }),
        h('h2', null, 'No beds yet'),
        h('p', null, 'Mark each bed, border or group of pots on the map. Then Garden Helper can suggest what to plant where.'),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: addBed }, 'Add a bed')));
      return;
    }
    mount(list, h('h2', null, 'Your beds'), h('div', { class: 'stack' }, state.beds.map((bed) => {
      const plants = plantsInBed(state, bed.id);
      return h('a', { class: 'card card--link yard-bedcard', href: `#/yard/bed/${bed.id}` },
        h('h3', null, bed.name),
        bedChips(bed),
        h('div', { class: 'yard-bedcard__plants' },
          plants.length
            ? [plants.slice(0, 6).map((p) => plantIcon(p.id, { size: 40, category: p.category, alt: p.name })),
              plants.length > 6 && h('span', { class: 'small' }, `and ${plants.length - 6} more`)]
            : h('span', { class: 'muted' }, 'Nothing planted yet. See what could go here.')));
    })));
  }

  // ---------- Start ----------

  const { left, top } = memory;
  layout();
  pan.scrollLeft = left;
  pan.scrollTop = top;
  showSun();
  drawActions();
  drawList();

  if (memory.moveNext) {
    const bed = store.getState().beds.find((b) => b.id === memory.moveNext);
    memory.moveNext = null;
    if (bed) startPlacing({ id: bed.id, bed: { ...bed } });
  }

  const unsubscribe = store.subscribe(() => {
    if (placing && placing.id && !store.getState().beds.some((b) => b.id === placing.id)) { endDrag(); placing = null; }
    drawBeds();
    if (!placing) drawActions();
    drawList();
  });

  let lastWidth = pan.clientWidth;
  const onResize = () => {
    if (pan.clientWidth === lastWidth || drag) return;
    lastWidth = pan.clientWidth;
    zoomTo(memory.zoom);
  };
  window.addEventListener('resize', onResize);

  return () => {
    root.classList.remove('yard-is-placing');
    placing = null;
    endDrag();
    if (sheet) sheet.close();
    unsubscribe();
    window.removeEventListener('resize', onResize);
  };
}

export function bedChips(bed) {
  return h('div', { class: 'yard-chips' },
    SUN[bed.sun] && h('span', { class: `chip ${bed.sun === 'shade' ? 'chip--water' : 'chip--sun'}` }, SUN[bed.sun]),
    KIND[bed.kind] && h('span', { class: 'chip' }, KIND[bed.kind]),
    bed.soil && bed.soil !== 'unknown' && SOIL[bed.soil] && h('span', { class: 'chip chip--soil' }, SOIL[bed.soil]),
    bed.drainage === 'wet' && h('span', { class: 'chip chip--water' }, 'Stays wet'));
}
