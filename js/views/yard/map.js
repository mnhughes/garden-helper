// Draws the yard: a small illustrated plan as inline SVG, with the gardener's beds on top.

import { YARD, SUN_ZONES } from '../../engine/recommend.js';
import { resolvePlant } from '../../data/plants.js';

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

const TUFTS = [[70, 30], [92, 96], [74, 178], [150, 22], [262, 34], [290, 58], [392, 22], [500, 30], [536, 50],
  [176, 226], [290, 222], [352, 212], [444, 222], [330, 258], [410, 252], [140, 210], [404, 92], [446, 148], [30, 60], [28, 168]];
const PEBBLES = [[482, 200], [504, 214], [530, 198], [548, 222], [490, 236], [518, 244], [544, 254], [500, 260], [476, 256], [522, 222]];

function zoneShape({ rect, circle, level }) {
  return circle
    ? `<circle class="yard-zone--${level}" cx="${circle.cx}" cy="${circle.cy}" r="${circle.r}"/>`
    : box(rect, `yard-zone--${level}`);
}

function scenery() {
  const { street, sidewalk, house, patio, path, garage, outbuilding, drive, trees } = YARD;
  const doorY = house.y + house.h / 2;
  const fence = `M150 ${house.y + house.h}V236H470V${garage.y + garage.h}M${house.x + house.w} ${house.y}H${garage.x}`;
  const tuft = ([x, y]) => `<path d="M${x - 3} ${y - 3}l2 4M${x} ${y - 4.5}v5.5M${x + 3} ${y - 3}l-2 4"/>`;
  return `
    <rect class="yard-grass" width="${YARD.width}" height="${YARD.height}"/>
    <g class="yard-tufts">${TUFTS.map(tuft).join('')}</g>
    ${box(street, 'yard-street')}
    <path class="yard-street-line" d="M7 6V${YARD.height}"/>
    ${box(sidewalk, 'yard-paving')}
    <path class="yard-joints" d="${Array.from({ length: 14 }, (_, i) => `M${sidewalk.x} ${10 + i * 19}h${sidewalk.w}`).join('')}"/>
    ${box(drive, 'yard-gravel')}
    <g class="yard-pebbles">${PEBBLES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>
    ${box(path, 'yard-paving')}
    <path class="yard-joints" d="${[1, 2, 3, 4].map((i) => `M${path.x + i * 13.6} ${path.y}v${path.h}`).join('')}"/>
    <path class="yard-fence" d="${fence}"/>
    <g class="yard-zones" aria-hidden="true">
      <rect class="yard-zone--full" x="${street.w}" width="${YARD.width - street.w}" height="${YARD.height}"/>
      ${SUN_ZONES.map(zoneShape).join('')}
    </g>
    ${trees.map(tree).join('')}
    <rect class="yard-step" x="${house.x - 7}" y="${doorY - 8}" width="8" height="16" rx="1.5"/>
    ${roof(house, 54)}
    <rect class="yard-door" x="${house.x - 2}" y="${doorY - 5}" width="5" height="10" rx="1"/>
    <rect class="yard-chimney" x="292" y="112" width="12" height="12" rx="1.5"/>
    ${box(patio, 'yard-paving yard-paving--ink', 1)}
    <path class="yard-joints" d="M${patio.x + 14} ${patio.y}v${patio.h}M${patio.x} ${patio.y + 17}h${patio.w}M${patio.x} ${patio.y + 35}h${patio.w}"/>
    ${roof(garage, 38)}
    ${roof(outbuilding, 12)}`;
}

// Labels keep a steady size on screen, whatever the zoom: --yard-label is set in map units.
function labels() {
  const { house, garage } = YARD;
  return `<g class="yard-labels" aria-hidden="true">
    <text class="yard-label yard-label--roof" x="${house.x + 120}" y="${house.y + house.h / 2 - 9}">House</text>
    <text class="yard-label yard-label--roof" x="${garage.x + garage.w / 2}" y="${garage.y + garage.h / 2 + 22}">Garage</text>
    <text class="yard-label" x="80" y="92"><tspan x="80">Front</tspan><tspan x="80" dy="1.05em">yard</tspan></text>
    <text class="yard-label" x="421" y="98">Backyard</text>
    <text class="yard-label" x="28" y="128" transform="rotate(-90 28 128)" dominant-baseline="central">Street</text>
    <g class="yard-compass" transform="translate(536 24)">
      <circle r="15"/><path class="yard-compass__n" d="M0 -12L4.5 -1H-4.5Z"/><text y="10.5">N</text>
    </g>
  </g>`;
}

/**
 * The map. Draw beds into `bedLayer` with drawBed().
 * @param {{ label: string, viewBox?: number[] }} opts
 * @returns {{ svg: SVGSVGElement, bedLayer: SVGGElement }}
 */
export function createMap({ label, viewBox = [0, 0, YARD.width, YARD.height] }) {
  const svg = s('svg', { class: 'yard-map', viewBox: viewBox.join(' '), role: 'group', 'aria-label': label });
  svg.innerHTML = scenery() + labels();
  const bedLayer = s('g', { class: 'yard-beds' });
  svg.append(bedLayer);
  return { svg, bedLayer };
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
 * One bed. Returns a <g>. Call again and swap the element to redraw it.
 * @param {object} bed
 * @param {{ scale: number, plants?: object[], highlight?: boolean, label?: boolean }} opts  scale = screen pixels per map unit
 */
export function drawBed(bed, { scale, plants = [], highlight = false, label = true }) {
  const { x, y, w, h } = bed;
  const rx = Math.min(4, w / 4, h / 4);
  const g = s('g', { class: `yard-bed yard-bed--${bed.kind || 'in-ground'}${highlight ? ' yard-bed--picked' : ''}` });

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
    const size = Math.min(Math.min(w, h) * 0.92, long / shown.length, 30);
    shown.forEach((plant, i) => {
      const offset = (long * (i + 0.5)) / shown.length;
      const cx = along ? x + offset : x + w / 2;
      const cy = along ? y + h / 2 : y + offset;
      g.append(iconImage(plant, cx - size / 2, cy - size / 2, size));
    });
  }

  if (label && bed.name) {
    const em = 14 / scale;
    const below = y + h + em * 1.2 < YARD.height;
    const half = (shorten(bed.name).length * em * 0.27);
    const tx = Math.max(half + 2, Math.min(YARD.width - half - 2, x + w / 2));
    const text = s('text', { class: 'yard-bed__name', x: tx, y: below ? y + h + em * 0.98 : y - em * 0.35, 'font-size': em });
    text.textContent = shorten(bed.name);
    g.append(text);
  }
  return g;
}

/** A still picture of the part of the yard around one bed. */
export function miniMap(bed, state, width) {
  const vw = 320;
  const vh = 150;
  const vx = Math.max(0, Math.min(YARD.width - vw, bed.x + bed.w / 2 - vw / 2));
  const vy = Math.max(0, Math.min(YARD.height - vh, bed.y + bed.h / 2 - vh / 2));
  const scale = width / vw;
  const { svg, bedLayer } = createMap({ label: `Map showing where ${bed.name} is`, viewBox: [vx, vy, vw, vh] });
  svg.setAttribute('role', 'img');
  svg.classList.add('yard-map--mini');
  svg.style.setProperty('--yard-label', `${14 / scale}px`);
  for (const other of state.beds) {
    if (other.id !== bed.id) bedLayer.append(drawBed(other, { scale, label: false, plants: plantsInBed(state, other.id) }));
  }
  bedLayer.append(drawBed(bed, { scale, highlight: true, label: false, plants: plantsInBed(state, bed.id) }));
  return svg;
}
