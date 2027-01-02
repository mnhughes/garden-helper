// Pictures for the Up next screen: a plant's icon, a drawing for jobs that are not about one plant, and the ring.

import { h, plantIcon } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';

export function taskIcon(task, state, size) {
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

export function svg(inner) {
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

export const ARROW = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

export const WEATHER_ICONS = {
  frost: '<path d="M32 8v48M11 20l42 24M53 20L11 44"/><path d="M25 12l7 7 7-7M25 52l7-7 7 7M11 30l9-4-1-10M53 34l-9 4 1 10M53 30l-9-4 1-10M11 34l9 4-1 10"/>',
  rain: '<path d="M18 38c-8 0-12-5-12-11s5-10 11-10c3-7 9-10 16-10 9 0 15 6 16 13 6 0 9 4 9 9s-4 9-10 9z" fill="#FFFFFF"/><path d="M20 46l-3 9M33 46l-3 9M46 46l-3 9"/>',
  heat: '<circle cx="32" cy="32" r="12" fill="#F2B632"/><path d="M32 7v6M32 51v6M7 32h6M51 32h6M14 14l5 5M45 45l5 5M50 14l-5 5M19 45l-5 5"/>',
};

export const CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

const RING_DAYS = 56;

/** How full a countdown ring is: empty eight weeks out, full on the day. Always a sliver, so it reads as a ring. */
export const ringFill = (days) => Math.max(0.06, 1 - Math.min(Math.max(days, 0), RING_DAYS) / RING_DAYS);

/**
 * A picture inside a countdown ring. Only for show: the same thing is always said in words beside it.
 * @param {Node} picture  @param {{ tone?: 'soon'|'ready'|'late', fill?: number, size?: 'big'|'small' }} [opts]
 */
export function ring(picture, { tone = 'soon', fill = 1, size } = {}) {
  return h('span', {
    class: `week-ring week-ring--${tone}${size ? ` week-ring--${size}` : ''}`, style: `--p:${fill.toFixed(2)}`, 'aria-hidden': 'true',
  }, h('span', null, picture));
}
