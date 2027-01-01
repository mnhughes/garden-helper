// Draws the yard: a small illustrated plan as inline SVG, with the gardener's beds on top.

import { YARD, sunZones } from '../../engine/recommend.js';
import { resolvePlant } from '../../data/plants.js';
import { isPlanned } from './words.js';
import { REMOVABLE, hiddenThings, isPortrait, mapToScreen, overlaps, screenSize } from './geometry.js';

const NS = 'http://www.w3.org/2000/svg';

/** Like h() in ui.js, but for SVG elements. */
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== false && value != null) el.setAttribute(key, value);
  }
  el.append(...children.filter((c) => c != null));
  return el;
}

const box = (r, cls, rx = 0) => `<rect class="${cls}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${rx}"/>`;

/** A roof seen from above: four slopes meeting at a ridge, each a slightly different tone. */
function roof({ x, y, w, h }, inset) {
  const r = x + w;
  const b = y + h;
  const wide = w >= h;
  const a = wide ? [x + inset, y + h / 2] : [x + w / 2, y + inset];
  const c = wide ? [r - inset, y + h / 2] : [x + w / 2, b - inset];
  const [n, e, so, we] = wide
    ? [[a, c], [c], [c, a], [a]]
    : [[a], [a, c], [c], [c, a]];
  const face = (cls, p1, p2, ridge) => `<polygon class="yard-roof yard-roof--${cls}" points="${[p1, p2, ...ridge.slice().reverse()].map((p) => p.join(',')).join(' ')}"/>`;
  return [
    face('n', [x, y], [r, y], n),
    face('e', [r, y], [r, b], e),
    face('s', [r, b], [x, b], so),
    face('w', [x, b], [x, y], we),
    `<rect class="yard-ink" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`,
  ].join('');
}

/** A tree from above: overlapping blobs with one ink outline around the whole crown. */
function tree({ cx, cy, r, kind }) {
  const lobes = kind === 'evergreen' ? 9 : kind === 'shrub' ? 5 : 7;
  const pts = Array.from({ length: lobes }, (_, i) => {
    const a = (i / lobes) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62];
  });
  const circles = (cls, extra) => pts.map(([x, y]) => `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.4 + extra).toFixed(1)}"/>`).join('');
  return `<g class="yard-tree yard-tree--${kind}">
    ${circles('yard-tree__edge', 0.8)}<circle class="yard-tree__edge" cx="${cx}" cy="${cy}" r="${r * 0.7}"/>
    ${circles('yard-tree__leaf', -0.6)}<circle class="yard-tree__leaf" cx="${cx}" cy="${cy}" r="${r * 0.72}"/>
    <circle class="yard-tree__light" cx="${cx - r * 0.2}" cy="${cy - r * 0.24}" r="${r * 0.42}"/>
  </g>`;
}

// Sizes of lettering on screen, in pixels, whatever the zoom.
const AREA_TEXT = 17;
const BED_TEXT = 15;

const TUFTS = [[70, 30], [92, 96], [74, 178], [150, 22], [262, 34], [290, 58], [392, 22], [500, 30], [536, 50],
  [176, 226], [290, 222], [352, 212], [444, 222], [330, 258], [410, 252], [140, 210], [404, 92], [446, 148], [30, 60], [28, 168]];
const PEBBLES = [[482, 200], [504, 214], [530, 198], [548, 222], [490, 236], [518, 244], [544, 254], [500, 260], [476, 256], [522, 222]];

function zoneShape({ rect, circle, level }) {
  return circle
    ? `<circle class="yard-zone--${level}" cx="${circle.cx}" cy="${circle.cy}" r="${circle.r}"/>`
    : box(rect, `yard-zone--${level}`);
}

const ROAD_EXTRA = 14;   // the turned map shows a little more road, to make room for its name

/**
 * Everything on the ground. Flat shapes are drawn north-up inside a turned group; trees and grass are placed by
 * hand, so their light and their blades still point the right way.
 */
function scenery(portrait, hidden) {
  const zones = sunZones(hidden);
  const { street, sidewalk, house, patio, path, garage, outbuilding, drive, trees } = YARD;
  const doorY = house.y + house.h / 2;
  const houseEast = house.x + house.w;
  const south = house.y + house.h;
  const turned = (inner) => (portrait ? `<g transform="translate(0 ${YARD.width}) rotate(-90)">${inner}</g>` : inner);
  // The fence: the strip south of the house and the ground between house and garage, as one area.
  const fence = `M150 ${south}V236H470V${garage.y + garage.h}M${houseEast} ${house.y}H${garage.x}`;
  const lawn = `M150 ${south}V236H470V${garage.y + garage.h}H${garage.x}V${house.y}H${houseEast}V${south}Z`;
  const tuft = ([mx, my]) => {
    const { x, y } = mapToScreen({ x: mx, y: my }, portrait);
    return `<path d="M${x - 3} ${y - 3}l2 4M${x} ${y - 4.5}v5.5M${x + 3} ${y - 3}l-2 4"/>`;
  };
  const standing = ({ cx, cy, ...rest }) => {
    const { x, y } = mapToScreen({ x: cx, y: cy }, portrait);
    return tree({ cx: x, cy: y, ...rest });
  };
  return turned(`<rect class="yard-grass" width="${YARD.width}" height="${YARD.height}"/><path class="yard-lawn" d="${lawn}"/>`)
    + `<g class="yard-tufts">${TUFTS.map(tuft).join('')}</g>`
    + turned(`
    ${box({ ...street, x: -ROAD_EXTRA, w: street.w + ROAD_EXTRA }, 'yard-street')}
    <path class="yard-street-line" d="M${portrait ? 0 : 7} 6V${YARD.height}"/>
    ${box(sidewalk, 'yard-paving')}
    <path class="yard-joints" d="${Array.from({ length: 14 }, (_, i) => `M${sidewalk.x} ${10 + i * 19}h${sidewalk.w}`).join('')}"/>
    ${box(drive, 'yard-gravel')}
    <g class="yard-pebbles">${PEBBLES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>
    ${box(path, 'yard-paving')}
    <path class="yard-joints" d="${[1, 2, 3, 4].map((i) => `M${path.x + i * 13.6} ${path.y}v${path.h}`).join('')}"/>
    <path class="yard-fence" d="${fence}"/>
    <g class="yard-zones" aria-hidden="true">
      <rect class="yard-zone--full" x="${street.w}" width="${YARD.width - street.w}" height="${YARD.height}"/>
      ${zones.map(zoneShape).join('')}
    </g>`)
    + trees.filter((_, i) => !hidden.includes(`tree-${i}`)).map(standing).join('')
    + turned(`
    <rect class="yard-step" x="${house.x - 7}" y="${doorY - 8}" width="8" height="16" rx="1.5"/>
    ${roof(house, 54)}
    <rect class="yard-door" x="${house.x - 2}" y="${doorY - 5}" width="5" height="10" rx="1"/>
    <rect class="yard-chimney" x="292" y="112" width="12" height="12" rx="1.5"/>
    ${box(patio, 'yard-paving yard-paving--ink', 1)}
    <path class="yard-joints" d="M${patio.x + 14} ${patio.y}v${patio.h}M${patio.x} ${patio.y + 17}h${patio.w}M${patio.x} ${patio.y + 35}h${patio.w}"/>
    <g class="yard-zones" aria-hidden="true">${zones.filter((z) => z.patio).map(zoneShape).join('')}</g>
    ${roof(garage, 38)}
    ${hidden.includes('outbuilding') ? '' : roof(outbuilding, 12)}`);
}

// Where each area's name can go, best spot first, in map units (north up). A name moves to its next spot when a
// bed is in the way.
const AREA_LABELS = {
  portrait: [
    { text: 'Street', at: [[0, 135]], cls: 'road' },
    { text: 'House', at: [[252, 137]], cls: 'roof' },
    { text: 'Garage', at: [[501, 117]], cls: 'roof' },
    { text: 'Backyard', at: [[398, 178], [449, 150], [398, 208], [398, 110]] },
    { text: 'Front yard', at: [[84, 104], [98, 180], [98, 110], [28, 80], [28, 200]] },
    { text: 'Side yard', at: [[262, 38], [290, 38], [365, 38], [236, 38]] },
  ],
  landscape: [
    { text: 'Street', at: [[28, 128]], turn: true },
    { text: 'House', at: [[238, 128]], cls: 'roof' },
    { text: 'Garage', at: [[501, 139]], cls: 'roof' },
    { text: 'Backyard', at: [[421, 94], [350, 217], [300, 217], [421, 150]] },
    { text: 'Front yard', at: [[86, 92], [86, 186], [86, 30]], lines: ['Front', 'yard'] },
    { text: 'Side yard', at: [[262, 30], [165, 16], [235, 16]] },
  ],
};

/** The compass. Its needle always points to true north; the letter stays upright. */
function compass(x, y, portrait) {
  const needle = portrait ? 'M-13 0L0 -5.5V5.5Z' : 'M0 -13L5.5 0H-5.5Z';
  const letter = portrait ? 'x="6.5" y="4.6"' : 'y="11.5"';
  return `<g class="yard-compass" transform="translate(${x} ${y})" aria-hidden="true">
    <circle r="16.5"/><path class="yard-compass__n" d="${needle}"/><text ${letter}>N</text></g>`;
}

/**
 * The map. Draw beds into `bedLayer` with drawBed(), then call placeLabels() so area names keep clear of them.
 * @param {{ label: string, portrait?: boolean, hidden?: string[], view?: {x,y,w,h}, compassAt?: number[] }} opts
 *   hidden: ids taken off the map (see REMOVABLE in geometry.js); view: the part to show, as it appears on screen (default: everything)
 * @returns {{ svg: SVGSVGElement, thingLayer: SVGGElement, bedLayer: SVGGElement, height: number, placeLabels(beds: object[], scale: number): void }}
 */
export function createMap({ label, portrait = false, hidden = [], view, compassAt = portrait ? [22, 24] : [537, 24] }) {
  const size = screenSize(portrait);
  const height = size.h + (portrait ? ROAD_EXTRA : 0);
  const shown = view || { x: 0, y: 0, w: size.w, h: height };
  const svg = s('svg', { class: 'yard-map', viewBox: `${shown.x} ${shown.y} ${shown.w} ${shown.h}`, role: 'group', 'aria-label': label });
  svg.innerHTML = scenery(portrait, hidden);
  const names = s('g', { class: 'yard-labels', 'aria-hidden': 'true' });
  const thingLayer = s('g', { class: 'yard-things' });
  const bedLayer = s('g', { class: 'yard-beds' });
  svg.append(names, thingLayer, bedLayer);
  svg.insertAdjacentHTML('beforeend', compass(...compassAt, portrait));

  function placeLabels(beds, scale) {
    const em = AREA_TEXT / scale;
    const bedNames = view ? new Map() : nameBoxes(beds, scale, portrait);
    const taken = beds.flatMap((bed) => {
      const r = mapToScreen(bed, portrait);
      return [{ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, bedNames.get(bed.id)].filter(Boolean);
    });
    names.replaceChildren(...AREA_LABELS[portrait ? 'portrait' : 'landscape'].map(({ text, at, cls, turn, lines = [text] }) => {
      const w = Math.max(...lines.map((l) => l.length)) * em * 0.54;
      const tall = lines.length * em * 1.05;
      const spots = at.map(([x, y]) => mapToScreen({ x, y }, portrait));
      const inView = (p) => p.x - w / 2 >= shown.x && p.x + w / 2 <= shown.x + shown.w
        && p.y - tall / 2 >= shown.y && p.y + tall / 2 <= shown.y + shown.h;
      const clear = (p) => !taken.some((t) => overlaps({ x: p.x - w / 2, y: p.y - tall / 2, w, h: tall }, t));
      const spot = spots.find((p) => inView(p) && clear(p));
      // With every spot covered by beds, a name on the grass would only add clutter.
      const p = spot || (cls || turn ? spots[0] : null);
      if (!p || (view && !inView(p))) return s('g');
      const el = s('text', {
        class: `yard-label${cls ? ` yard-label--${cls}` : ''}`, x: p.x, y: p.y, 'font-size': em,
        transform: turn && `rotate(-90 ${p.x} ${p.y})`,
      });
      lines.forEach((line, i) => {
        const row = s('tspan', { x: p.x, y: p.y + em * (0.33 + (i - (lines.length - 1) / 2) * 1.05) });
        row.textContent = line;
        el.append(row);
      });
      return el;
    }));
  }
  return { svg, thingLayer, bedLayer, height, placeLabels };
}

/** See-through targets over the trees and the small building, so she can tap one to take it off the map. */
export function thingTargets(hidden, scale, portrait) {
  const least = 32 / scale;
  return REMOVABLE.filter((thing) => !hidden.includes(thing.id)).map((thing) => {
    const { x, y, w, h } = mapToScreen(thing.rect, portrait);
    const wide = Math.max(w, least);
    const tall = Math.max(h, least);
    const el = s('rect', {
      class: 'yard-thing', x: x + (w - wide) / 2, y: y + (h - tall) / 2, width: wide, height: tall, rx: thing.round ? wide / 2 : 2,
      role: 'button', tabindex: 0, 'aria-label': `${thing.label}. Tap to remove it from the map.`,
    });
    el.dataset.thing = thing.id;
    return el;
  });
}

/** A plant icon as an SVG image, with the same fallbacks as plantIcon() in ui.js. */
function iconImage(plant, x, y, size) {
  const custom = String(plant.id).startsWith('custom-');
  const sources = [
    !custom && `icons/plants/${plant.id}.svg`,
    plant.category && `icons/plants/_${plant.category}.svg`,
    'icons/plants/_sprout.svg',
  ].filter(Boolean);
  const img = s('image', { href: sources.shift(), x, y, width: size, height: size });
  img.addEventListener('error', () => { if (sources.length) img.setAttribute('href', sources.shift()); });
  return img;
}

/** The plants to show for a bed: one of each kind, leaving out finished ones. */
export function plantsInBed(state, bedId) {
  const ids = state.myPlants.filter((p) => p.bedId === bedId && p.status !== 'done').map((p) => p.plantId);
  return [...new Set(ids)].map((id) => resolvePlant(id, state.customPlants)).filter(Boolean);
}

const shorten = (name) => (name.length > 18 ? `${name.slice(0, 17).trimEnd()}…` : name);

/**
 * Where each bed's name goes, by bed id: under the bed, or above it when another name is already there or the map ends.
 * @returns {Map<string, { em: number, x: number, y: number, w: number, h: number }>}
 */
export function nameBoxes(beds, scale, portrait) {
  const size = screenSize(portrait);
  const em = BED_TEXT / scale;
  const boxes = new Map();
  for (const bed of beds) {
    if (!bed.name) continue;
    const { x, y, w, h } = mapToScreen(bed, portrait);
    const wide = shorten(bed.name).length * em * 0.54;
    const middle = Math.max(wide / 2 + 2, Math.min(size.w - wide / 2 - 2, x + w / 2));
    const at = (top) => ({ em, x: middle - wide / 2, y: top, w: wide, h: em * 1.2 });
    const below = at(y + h);
    const above = at(y - em * 1.33);
    const clear = (box) => box.y >= 0 && box.y + box.h < size.h && ![...boxes.values()].some((b) => overlaps(box, b));
    const fallback = below.y + below.h < size.h ? below : above;
    boxes.set(bed.id, [below, above].find(clear) || fallback);
  }
  return boxes;
}

/**
 * One bed. Returns a <g>. Call again and swap the element to redraw it.
 * @param {object} bed  in saved map units
 * @param {{ scale: number, portrait?: boolean, plants?: object[], highlight?: boolean, nameAt?: object }} opts  nameAt = from nameBoxes(), or leave it out for no name; scale = screen pixels per map unit
 */
export function drawBed(bed, { scale, portrait = false, plants = [], highlight = false, nameAt = null }) {
  const { x, y, w, h } = mapToScreen(bed, portrait);
  const rx = Math.min(4, w / 4, h / 4);
  const g = s('g', { class: `yard-bed yard-bed--${bed.kind || 'in-ground'}${isPlanned(bed) ? ' yard-bed--planned' : ''}${highlight ? ' yard-bed--picked' : ''}` });

  // An invisible, finger-sized target around small beds.
  const reach = 48 / scale;
  const hitW = Math.max(w, reach);
  const hitH = Math.max(h, reach);
  g.append(s('rect', { class: 'yard-bed__hit', x: x + (w - hitW) / 2, y: y + (h - hitH) / 2, width: hitW, height: hitH }));

  if (highlight) g.append(s('rect', { class: 'yard-bed__ring', x: x - 4, y: y - 4, width: w + 8, height: h + 8, rx: rx + 4 }));
  g.append(s('rect', { class: 'yard-bed__soil', x, y, width: w, height: h, rx }));

  // Furrows along the longer side
  const along = w >= h;
  const rows = Math.max(1, Math.floor((along ? h : w) / 7));
  let d = '';
  for (let i = 1; i <= rows; i++) {
    const at = ((along ? h : w) * i) / (rows + 1);
    d += along ? `M${x + 4} ${y + at}H${x + w - 4}` : `M${x + at} ${y + 4}V${y + h - 4}`;
  }
  if (Math.max(w, h) > 10) g.append(s('path', { class: 'yard-bed__rows', d }));

  const shown = plants.slice(0, 3);
  if (shown.length) {
    const long = Math.max(w, h);
    const icon = Math.min(Math.min(w, h) * 0.92, long / shown.length, 30);
    shown.forEach((plant, i) => {
      const offset = (long * (i + 0.5)) / shown.length;
      const cx = along ? x + offset : x + w / 2;
      const cy = along ? y + h / 2 : y + offset;
      g.append(iconImage(plant, cx - icon / 2, cy - icon / 2, icon));
    });
  }

  if (nameAt) {
    const text = s('text', { class: 'yard-bed__name', x: nameAt.x + nameAt.w / 2, y: nameAt.y + nameAt.em * 0.98, 'font-size': nameAt.em });
    text.textContent = shorten(bed.name);
    g.append(text);
  }
  return g;
}

/** A still picture of the part of the yard around one bed, turned the same way as the big map. */
export function miniMap(bed, state, width) {
  const portrait = isPortrait(width);
  const size = screenSize(portrait);
  const at = mapToScreen(bed, portrait);
  const vw = portrait ? size.w : 320;
  const vh = portrait ? 170 : 150;
  const vx = Math.max(0, Math.min(size.w - vw, at.x + at.w / 2 - vw / 2));
  const vy = Math.max(0, Math.min(size.h - vh, at.y + at.h / 2 - vh / 2));
  const scale = width / vw;
  // Keep the compass in the corner away from the bed.
  const bedOnLeft = at.x + at.w / 2 < vx + vw / 2;
  const { svg, bedLayer, placeLabels } = createMap({
    label: `Map showing where ${bed.name} is`, portrait, hidden: hiddenThings(state), view: { x: vx, y: vy, w: vw, h: vh },
    compassAt: [bedOnLeft ? vx + vw - 22 : vx + 22, vy + 22],
  });
  svg.setAttribute('role', 'img');
  svg.classList.add('yard-map--mini');
  for (const other of state.beds) {
    if (other.id !== bed.id) bedLayer.append(drawBed(other, { scale, portrait, plants: plantsInBed(state, other.id) }));
  }
  bedLayer.append(drawBed(bed, { scale, portrait, highlight: true, plants: plantsInBed(state, bed.id) }));
  placeLabels(state.beds, scale);
  return svg;
}
