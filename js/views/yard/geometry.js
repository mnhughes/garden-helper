// Turning the yard drawing for narrow screens, and moving and sizing beds. Pure: no DOM, so the tests can import it.
//
// Beds are always saved in map units with north up. On a phone the drawing is turned a quarter turn, so the
// street runs along the bottom: east is up, north is to the left. "Screen" here means the drawing as she sees it,
// still in map units (multiply by the scale for pixels). Everything that turns the drawing goes through these.

import { YARD, guessSun } from '../../engine/recommend.js';

export const MIN_SIZE = 6;
// The patio is cut into the east end of the house, so the house blocks beds as three pieces around it:
// pots belong on a patio.
const { house, patio } = YARD;
const south = house.y + house.h;
const BUILDINGS = [
  { x: house.x, y: house.y, w: patio.x - house.x, h: house.h },
  { x: patio.x, y: house.y, w: house.x + house.w - patio.x, h: patio.y - house.y },
  { x: patio.x, y: patio.y + patio.h, w: house.x + house.w - patio.x, h: south - patio.y - patio.h },
  YARD.garage,
];

/**
 * Things on the sketch that came from an old photo, so she can take them off the map. The ids are what
 * state.settings.yardHidden holds: 'outbuilding', and 'tree-0', 'tree-1' … by place in YARD.trees.
 */
export const REMOVABLE = [
  { id: 'outbuilding', what: 'small building', label: 'Small building', rect: YARD.outbuilding },
  ...[
    ['tree', 'Evergreen tree by the front corner of the house'],
    ['shrub', 'Large shrub in the side yard'],
    ['shrub', 'Small shrub in the side yard'],
    ['tree', 'Tree in the side yard'],
    ['tree', 'Tree by the garage'],
    ['tree', 'Big tree by the street'],
    ['tree', 'Small tree in the front yard'],
    ['tree', 'Tree by the backyard fence'],
  ].map(([what, label], i) => {
    const { cx, cy, r } = YARD.trees[i];
    return { id: `tree-${i}`, what, label, round: true, rect: { x: cx - r, y: cy - r, w: r * 2, h: r * 2 } };
  }),
];

/** The ids she has taken off the map. Older saves have no list. */
export const hiddenThings = (state) => (Array.isArray(state.settings && state.settings.yardHidden) ? state.settings.yardHidden : []);

const buildings = (hidden = []) => (hidden.includes('outbuilding') ? BUILDINGS : [...BUILDINGS, YARD.outbuilding]);
const LEFT_EDGE = YARD.street.x + YARD.street.w;   // no beds in the road

const PORTRAIT_BELOW = 620;   // pixels of room; narrower than this, the sideways map is too small to use

/** Should the map be drawn with the street along the bottom? @param {number} width pixels available */
export const isPortrait = (width) => width < PORTRAIT_BELOW;

/** How wide and tall the drawing is, in map units. */
export const screenSize = (portrait) => (portrait ? { w: YARD.height, h: YARD.width } : { w: YARD.width, h: YARD.height });

/** A rectangle (or a point, with no w and h) from saved map units to the drawing. */
export function mapToScreen({ x, y, w = 0, h = 0 }, portrait) {
  return portrait ? { x: y, y: YARD.width - x - w, w: h, h: w } : { x, y, w, h };
}

/** The reverse: from the drawing back to saved map units. */
export function screenToMap({ x, y, w = 0, h = 0 }, portrait) {
  return portrait ? { x: YARD.width - y - h, y: x, w: h, h: w } : { x, y, w, h };
}

/** A movement on screen (right, down) as a movement in map units. */
export const screenDeltaToMap = (dx, dy, portrait) => (portrait ? { dx: -dy || 0, dy: dx } : { dx, dy });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const hitsBuilding = (rect, hidden) => buildings(hidden).some((b) => overlaps(rect, b));

function keepInside(rect) {
  return {
    ...rect,
    x: clamp(rect.x, LEFT_EDGE, YARD.width - rect.w),
    y: clamp(rect.y, 0, YARD.height - rect.h),
  };
}

/** Move a bed to (x, y), or to the nearest open ground: it stays on the map and slides along building walls. */
export function moveRect(rect, x, y, hidden) {
  const next = keepInside({ ...rect, x, y });
  if (!hitsBuilding(next, hidden)) return next;
  // The nearest free spot always touches a wall or lines up with where she is pointing.
  const xs = [next.x, ...buildings(hidden).flatMap((b) => [b.x - rect.w, b.x + b.w])];
  const ys = [next.y, ...buildings(hidden).flatMap((b) => [b.y - rect.h, b.y + b.h])];
  let best = null;
  for (const tx of xs) {
    for (const ty of ys) {
      const way = keepInside({ ...rect, x: tx, y: ty });
      const far = Math.hypot(way.x - next.x, way.y - next.y);
      if ((!best || far < best.far) && !hitsBuilding(way, hidden)) best = { far, way };
    }
  }
  return best ? best.way : rect;
}

/**
 * Change a bed's size, stopping at the map edge and at buildings. The north side stays put, and so does the
 * west side, or the east side when the drawing is turned (that is the bed's top-left corner on screen either way).
 */
export function resizeRect(rect, w, h, portrait = false, hidden = []) {
  const right = rect.x + rect.w;
  const sized = (width, height) => ({ ...rect, x: portrait ? right - width : rect.x, w: width, h: height });
  let next = sized(
    clamp(w, MIN_SIZE, portrait ? right - LEFT_EDGE : YARD.width - rect.x),
    clamp(h, MIN_SIZE, YARD.height - rect.y),
  );
  for (const wall of buildings(hidden)) {
    if (!overlaps(next, wall)) continue;
    const fitW = portrait ? right - (wall.x + wall.w) : wall.x - rect.x;
    const fitH = wall.y - rect.y;
    const canW = fitW >= MIN_SIZE;
    const canH = fitH >= MIN_SIZE;
    if (canW && (!canH || next.w - fitW <= next.h - fitH)) next = sized(fitW, next.h);
    else if (canH) next = sized(next.w, fitH);
    else return rect;
  }
  return next;
}

/** Move a bed right and down as seen on screen. */
export function moveOnScreen(rect, right, down, portrait, hidden) {
  const { dx, dy } = screenDeltaToMap(right, down, portrait);
  return moveRect(rect, rect.x + dx, rect.y + dy, hidden);
}

/** Make a bed wider and taller as seen on screen. */
export function resizeOnScreen(rect, wider, taller, portrait, hidden) {
  return portrait
    ? resizeRect(rect, rect.w + taller, rect.h + wider, true, hidden)
    : resizeRect(rect, rect.w + wider, rect.h + taller, false, hidden);
}

/** The corner with the resize handle, in map units: bottom right on screen. */
export const gripCorner = (rect, portrait) => ({ x: portrait ? rect.x : rect.x + rect.w, y: rect.y + rect.h });

/** Resize so that the handle's corner follows a point in map units. */
export function resizeToCorner(rect, { x, y }, portrait, hidden) {
  return resizeRect(rect, portrait ? rect.x + rect.w - x : x - rect.x, y - rect.y, portrait, hidden);
}

/** Whole map units. Rounds the edges, not the size, so a bed resting against a wall still touches it. */
export function roundRect(rect) {
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  return { ...rect, x, y, w: Math.round(rect.x + rect.w) - x, h: Math.round(rect.y + rect.h) - y };
}

/** An open spot for a new bed, as near as possible to the middle of what she is looking at. */
export function findSpot(size, view, beds, hidden) {
  const midX = view.x + view.w / 2;
  const midY = view.y + view.h / 2;
  let best = null;
  for (let y = 4; y <= YARD.height - size.h - 4; y += 4) {
    for (let x = LEFT_EDGE + 4; x <= YARD.width - size.w - 4; x += 4) {
      const rect = { x, y, ...size };
      if (hitsBuilding(rect, hidden)) continue;
      const cx = x + size.w / 2;
      const cy = y + size.h / 2;
      let cost = Math.hypot(cx - midX, cy - midY);
      if (x < view.x || x + size.w > view.x + view.w || y < view.y || y + size.h > view.y + view.h) cost += 400;
      if (beds.some((b) => overlaps(rect, { x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 }))) cost += 200;
      if (guessSun(x, y, size.w, size.h, hidden) === 'shade') cost += 60;
      if ([YARD.sidewalk, YARD.drive, YARD.patio, YARD.path].some((p) => overlaps(rect, p))) cost += 60;
      if (!best || cost < best.cost) best = { cost, rect };
    }
  }
  return best.rect;
}

/** 'front' | 'back' | 'side' from where the bed sits. */
export function guessArea({ x, y, w, h }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (cx < house.x) return 'front';
  // North of the house is a side strip; the strip south of the house is inside the backyard fence.
  if (cx <= house.x + house.w && cy < house.y) return 'side';
  return 'back';
}

/** Is the middle of this bed on the patio? Then it is almost certainly pots. */
export const onPatio = ({ x, y, w, h }) => overlaps({ x: x + w / 2, y: y + h / 2, w: 0, h: 0 }, patio);
