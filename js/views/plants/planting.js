// "When do you plant it?" for her own plants: turns the dates she picks into the library's `timing` (weeks from the
// frost dates) and back again. No page code here, so the tests can use it.

import { addWeeks, frostDates, plantingCalendar } from '../../engine/schedule.js';

const DAY = 86400000;
const START_DAY = [1, 11, 21];
const END_DAY = [10, 20, null]; // null: the last day of the month

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The 36 parts of a year, in order: part 0 is "Early January", part 35 is "Late December". */
export const PARTS = MONTHS.flatMap((month) => ['Early', 'Mid', 'Late'].map((part) => `${part} ${month}`));

const partOf = (date) => date.getMonth() * 3 + (date.getDate() <= 10 ? 0 : date.getDate() <= 20 ? 1 : 2);
const startOfPart = (year, part) => new Date(year, Math.floor(part / 3), START_DAY[part % 3]);
function endOfPart(year, part) {
  const month = Math.floor(part / 3);
  const day = END_DAY[part % 3];
  return day ? new Date(year, month, day) : new Date(year, month + 1, 0);
}

/** Ready-made planting times, tied to the frost dates. */
export const QUICK_TIMES = [
  { id: 'after-frost', label: 'After the last frost', rel: 'lastFrost', weeks: [2, 4] },
  { id: 'early-spring', label: 'Early spring', rel: 'lastFrost', weeks: [-4, -1] },
  { id: 'fall', label: 'Fall', rel: 'firstFrost', weeks: [-3, 2] },
];

export function quickWindow(quick, year, settings) {
  const frost = frostDates(year, settings)[quick.rel];
  return { start: addWeeks(frost, quick.weeks[0]), end: addWeeks(frost, quick.weeks[1]) };
}

export const partsWindow = (from, to, year) => ({ start: startOfPart(year, from), end: endOfPart(year, to) });

/** Weeks from a date, kept fine enough to land on the same day again. Rounding removes daylight-saving hours. */
const weeksFrom = (anchor, date) => Math.round((Math.round((date - anchor) / DAY) / 7) * 100) / 100;

/**
 * The library's `timing` for a planting window.
 * @param {{ start: Date, end: Date }} win
 * @param {'plants'|'indoors'|'outside'} how  young plants or bulbs, seeds started indoors, or seeds sown outside
 */
export function toTiming(win, how, settings) {
  const { lastFrost, firstFrost } = frostDates(win.start.getFullYear(), settings);
  const weeks = (anchor) => [weeksFrom(anchor, win.start), weeksFrom(anchor, win.end)];
  if (how === 'outside') return { directSow: weeks(lastFrost) };
  const timing = win.start.getMonth() >= 7 ? { fallPlant: weeks(firstFrost) } : { transplant: weeks(lastFrost) };
  if (how === 'indoors') {
    const [first] = weeks(lastFrost);
    timing.startIndoors = [Math.round((first - 8) * 100) / 100, Math.round((first - 6) * 100) / 100];
  }
  return timing;
}

/** What she chose, read back from a plant's `timing`: { win, how, quick, from, to }, or null when she has not. */
export function readTiming(plant, year, settings) {
  if (!plant.timing) return null;
  const [row] = plantingCalendar(year, [plant.id], settings, { lookup: () => plant });
  const win = row.transplant || row.fallPlant || row.directSow;
  if (!win) return null;
  const quick = QUICK_TIMES.find((q) => {
    const w = quickWindow(q, year, settings);
    return +w.start === +win.start && +w.end === +win.end;
  });
  return {
    win,
    how: row.startIndoors ? 'indoors' : row.transplant || row.fallPlant ? 'plants' : 'outside',
    quick: quick ? quick.id : null,
    from: partOf(win.start),
    to: partOf(win.end),
  };
}
