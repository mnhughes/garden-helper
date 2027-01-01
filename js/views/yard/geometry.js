// Moving and sizing beds on the yard map. Pure: no DOM, so the tests can import it.

import { YARD, guessSun } from '../../engine/recommend.js';

export const MIN_SIZE = 6;
const BUILDINGS = [YARD.house, YARD.garage, YARD.outbuilding];
const LEFT_EDGE = YARD.street.x + YARD.street.w;   // no beds in the road

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const hitsBuilding = (rect) => BUILDINGS.some((b) => overlaps(rect, b));

function keepInside(rect) {
  return {
    ...rect,
    x: clamp(rect.x, LEFT_EDGE, YARD.width - rect.w),
    y: clamp(rect.y, 0, YARD.height - rect.h),
  };
}

/** Move a bed to (x, y). It stays on the map and slides along building walls; if there is no room it stays put. */
export function moveRect(rect, x, y) {
  let next = keepInside({ ...rect, x, y });
  for (let i = 0; i < 3 && hitsBuilding(next); i++) {
    const wall = BUILDINGS.find((b) => overlaps(next, b));
    const ways = [
      { ...next, x: wall.x - next.w },
      { ...next, x: wall.x + wall.w },
      { ...next, y: wall.y - next.h },
      { ...next, y: wall.y + wall.h },
    ].map(keepInside).filter((way) => !overlaps(way, wall));
    const far = (way) => Math.abs(way.x - next.x) + Math.abs(way.y - next.y);
    ways.sort((a, b) => far(a) - far(b));
    if (!ways.length) return rect;
    next = ways[0];
  }
  return hitsBuilding(next) ? rect : next;
}

/** Change a bed's size from its top-left corner, stopping at the map edge and at buildings. */
export function resizeRect(rect, w, h) {
  const next = {
    ...rect,
    w: clamp(w, MIN_SIZE, YARD.width - rect.x),
    h: clamp(h, MIN_SIZE, YARD.height - rect.y),
  };
  for (const wall of BUILDINGS) {
    if (!overlaps(next, wall)) continue;
    const fitW = wall.x - next.x;
    const fitH = wall.y - next.y;
    const canW = fitW >= MIN_SIZE;
    const canH = fitH >= MIN_SIZE;
    if (canW && (!canH || next.w - fitW <= next.h - fitH)) next.w = fitW;
    else if (canH) next.h = fitH;
    else return rect;
  }
  return next;
}

/** An open spot for a new bed, as near as possible to the middle of what she is looking at. */
export function findSpot(size, view, beds) {
  const midX = view.x + view.w / 2;
  const midY = view.y + view.h / 2;
  let best = null;
  for (let y = 4; y <= YARD.height - size.h - 4; y += 4) {
    for (let x = LEFT_EDGE + 4; x <= YARD.width - size.w - 4; x += 4) {
      const rect = { x, y, ...size };
      if (hitsBuilding(rect)) continue;
      const cx = x + size.w / 2;
      const cy = y + size.h / 2;
      let cost = Math.hypot(cx - midX, cy - midY);
      if (x < view.x || x + size.w > view.x + view.w || y < view.y || y + size.h > view.y + view.h) cost += 400;
      if (beds.some((b) => overlaps(rect, { x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 }))) cost += 200;
      if (guessSun(x, y, size.w, size.h) === 'shade') cost += 60;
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
  const { house } = YARD;
  if (cx < house.x) return 'front';
  // North of the house is a side strip; the strip south of the house is inside the backyard fence.
  if (cx <= house.x + house.w && cy < house.y) return 'side';
  return 'back';
}
