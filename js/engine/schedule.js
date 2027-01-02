// The schedule engine: turns plants, frost dates and seasonal jobs into dated tasks.
// Pure functions only (no DOM, no storage), so the browser, the tests and the email scripts can all use it.
//
// Every public function takes an optional `inject` object, used by the tests:
//   inject.lookup(id, customPlants) -> plant | undefined     default: resolvePlant from js/data/plants.js
//   inject.seasonal                 -> seasonal job list      default: SEASONAL from js/data/seasonal.js
// tasksBetween and generalTasksBetween read them from their options object; weekPlan and plantingCalendar
// take `inject` as their last parameter.

import { resolvePlant } from '../data/plants.js';
import { SEASONAL } from '../data/seasonal.js';
import { lastFrostDate, firstFrostDate } from '../location.js';

/** Common plants the weekly email covers, since it cannot see the gardener's own list. */
export const GENERAL_PLANTS = [
  'tomato', 'pepper', 'cucumber', 'zucchini', 'green-bean', 'pea', 'lettuce', 'spinach', 'carrot', 'radish',
  'garlic', 'onion', 'potato',
  'basil', 'parsley', 'cilantro',
  'strawberry',
  'marigold', 'zinnia', 'petunia', 'pansy',
  'daylily', 'hosta', 'peony', 'coneflower',
  'tulip', 'daffodil', 'dahlia',
  'hydrangea-bigleaf', 'hydrangea-panicle', 'rose', 'lilac',
];

/** Windows longer than this many days only appear in their first and last weeks. */
const LONG_WINDOW_DAYS = 21;

/** Garlic and fruit take most of a year or more; their harvest jobs come from `care`, not from a day count. */
const MAX_HARVEST_DAYS = 150;

// ---------------------------------------------------------------------------------------------------------
// Dates. Everything is local midnight; days are added with setDate so daylight-saving changes cannot shift them.

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function addDays(date, n) {
  const d = midnight(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function addWeeks(date, n) {
  return addDays(date, Math.round(n * 7));
}

/** Local calendar date as 'YYYY-MM-DD'. */
export function isoDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Sunday on or before a date. */
export function startOfWeek(date) {
  return addDays(date, -date.getDay());
}

/** Whole calendar days from a to b, unaffected by daylight-saving. */
function daysBetween(a, b) {
  const utc = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((utc(b) - utc(a)) / 86400000);
}

function parseDay(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

const overlaps = (win, start, end) => win.start <= end && win.end >= start;
const within = (d, start, end) => d >= start && d <= end;
const isLong = (win) => daysBetween(win.start, win.end) > LONG_WINDOW_DAYS;

/** Average frost dates for a year. An override that is not a real 'MM-DD' is ignored. */
export function frostDates(year, settings) {
  const valid = (v) => {
    const m = /^(\d{2})-(\d{2})$/.exec(v || '');
    return m && m[1] >= 1 && m[1] <= 12 && m[2] >= 1 && m[2] <= 31 ? v : null;
  };
  const clean = { lastFrost: valid(settings?.lastFrost), firstFrost: valid(settings?.firstFrost) };
  return { lastFrost: lastFrostDate(year, clean), firstFrost: firstFrostDate(year, clean) };
}

// ---------------------------------------------------------------------------------------------------------
// `when` -> windows

/** [a, b] weeks around a date. Returns null for anything that is not a pair of numbers. */
function relWindow(anchor, weeks) {
  if (!Array.isArray(weeks) || !weeks.length || !weeks.every(Number.isFinite)) return null;
  const a = weeks[0];
  const b = weeks[1] ?? a;
  const start = addWeeks(anchor, Math.min(a, b));
  // [3, 3] means "in week 3": give it a full week rather than a single day.
  const end = a === b ? addDays(start, 6) : addWeeks(anchor, Math.max(a, b));
  return { start, end };
}

/** Group months into unbroken runs, wrapping over New Year: [11, 12, 1, 4] -> [{11, 3 long}, {4, 1 long}]. */
function monthRuns(months) {
  const set = new Set((Array.isArray(months) ? months : []).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12));
  if (set.size === 12) return [{ first: 1, length: 12 }];
  const prev = (m) => (m === 1 ? 12 : m - 1);
  const next = (m) => (m === 12 ? 1 : m + 1);
  const runs = [];
  for (const m of set) {
    if (set.has(prev(m))) continue;
    let length = 1;
    for (let n = next(m); set.has(n); n = next(n)) length += 1;
    runs.push({ first: m, length });
  }
  return runs;
}

/**
 * Sunday-to-Saturday weeks inside a span. A week counts when its Wednesday is in the span, and is clipped to
 * it, so tasks line up with the This week screen and never stray outside their months.
 */
function weeksIn(spanStart, spanEnd) {
  const weeks = [];
  for (let sun = startOfWeek(spanStart); sun <= spanEnd; sun = addDays(sun, 7)) {
    if (!within(addDays(sun, 3), spanStart, spanEnd)) continue;
    const sat = addDays(sun, 6);
    weeks.push({ start: sun < spanStart ? spanStart : sun, end: sat > spanEnd ? spanEnd : sat });
  }
  return weeks;
}

const monthStart = (year, month) => new Date(year, month - 1, 1);

/** First week of a calendar month. */
const firstWeekOf = (year, month) => weeksIn(monthStart(year, month), new Date(year, month, 0))[0];

/**
 * Every window a `when` produces in one year. Month runs that wrap over New Year belong to the year they start in.
 * 'once' windows also carry `latest`, the last day of the listed months, so a late planting can push them back.
 * Repeating ones carry `runStart`, so a job that began in the fall can carry on past New Year.
 */
function windowsFor(when, year, settings) {
  if (!when) return [];
  if (when.rel) {
    const anchor = frostDates(year, settings)[when.rel];
    const win = anchor && relWindow(anchor, when.weeks);
    return win ? [win] : [];
  }
  const runs = monthRuns(when.months);
  if (!runs.length) return [];
  const every = when.every || 'once';
  if (every === 'once') {
    // The first listed month, or the start of its run: [1, 2, 12] is one winter that begins in December.
    const firstListed = when.months.find((m) => Number.isInteger(m) && m >= 1 && m <= 12);
    const run = runs.find((r) => (firstListed - r.first + 12) % 12 < r.length);
    return [{ ...firstWeekOf(year, run.first), latest: new Date(year, run.first - 1 + run.length, 0) }];
  }
  return runs.flatMap(({ first, length }) => {
    const runStart = monthStart(year, first);
    let weeks;
    if (every === 'month') {
      weeks = Array.from({ length }, (_, i) => firstWeekOf(year, first + i)); // month 13 rolls into next year
    } else {
      weeks = weeksIn(runStart, new Date(year, first - 1 + length, 0));
      if (every === '2weeks') weeks = weeks.filter((_, i) => i % 2 === 0);
    }
    return weeks.map((week) => ({ ...week, runStart }));
  });
}

function yearsAround(start, end) {
  const years = [];
  // One extra year each side: windows can begin in one year and end in the next.
  for (let y = start.getFullYear() - 1; y <= end.getFullYear() + 1; y += 1) years.push(y);
  return years;
}

// ---------------------------------------------------------------------------------------------------------
// Words

/** Lower-case a name for use mid-sentence, keeping place names: "Japanese beetles" stays as it is. */
function midSentence(name) {
  const text = String(name || 'plant');
  const proper = /^(Japan|Colorado|Mexic|Asia|Asiatic|Europe|Septoria|Botrytis|Fusarium|Verticillium|Phytophthora|Cercospora|Alternaria|Swiss|Brussels|Shasta|Four-lined [A-Z]|[A-Z]{2})/;
  return proper.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

/** One plant's name mid-sentence. Her own plants can be called anything, so those stay exactly as she typed them. */
function nameOf(plant) {
  // "Swiss chard": a plural that keeps its capital means the name does too.
  return plant.custom || /^[A-Z]/.test(plant.plural || '') ? plant.name : midSentence(plant.name);
}

// Names that read better left as they are ("Plant lettuce outside", not "lettuces").
const NO_PLURAL = new Set([
  'lettuce', 'spinach', 'kale', 'garlic', 'sweet-corn', 'broccoli', 'cabbage', 'eggplant', 'basil', 'parsley',
  'cilantro', 'dill', 'chives', 'mint', 'oregano', 'thyme', 'rosemary', 'sage', 'impatiens', 'cosmos', 'bee-balm',
  'garden-phlox', 'sedum', 'coral-bells', 'lavender', 'butterfly-weed', 'boxwood', 'clematis', 'zucchini',
  'okra', 'swiss-chard', 'cauliflower', 'asparagus', 'rhubarb', 'brussels-sprouts', 'alyssum', 'coleus', 'coreopsis', 'catmint',
]);

function plural(plant) {
  if (plant.custom) return plant.name;
  if (plant.plural) return plant.plural;
  const name = midSentence(plant.name);
  if (NO_PLURAL.has(plant.id)) return name;
  if (/(o|s|x|ch|sh)$/.test(name)) return `${name}es`;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  return `${name}s`;
}

/** What actually goes in the ground: cloves, bulbs, seed potatoes … */
function plantingNoun(plant) {
  if (plant.custom) return plant.name;
  const special = {
    garlic: 'garlic cloves', potato: 'seed potatoes', onion: 'onion sets', dahlia: 'dahlia tubers', gladiolus: 'gladiolus corms',
    asparagus: 'asparagus crowns', rhubarb: 'rhubarb crowns', 'sweet-potato': 'sweet potato slips', grape: 'grape vines',
  };
  if (special[plant.id]) return special[plant.id];
  return plant.category === 'bulb' ? `${nameOf(plant)} bulbs` : plural(plant);
}

/** A tree by category, or a fruit tree from the library: "Apple tree". */
const isTree = (plant) => plant.category === 'tree' || (!plant.custom && / tree$/i.test(plant.name));

/** "Plant tomatoes outside", or "Plant your redbud": trees and shrubs go in one at a time, and only ever outside. */
function plantingTitle(plant, where = '') {
  const single = !plant.custom && (isTree(plant) || plant.category === 'shrub');
  return single ? `Plant your ${nameOf(plant)}` : `Plant ${plantingNoun(plant)}${where}`;
}

/** The name in front of "seeds": "tomato", "Brussels sprout". */
const seedName = (plant) => (plant.custom ? plant.name : nameOf(plant).replace(/ sprouts$/, ' sprout'));

function spacingSentence(plant) {
  const n = plant.spacingIn;
  if (!Number.isFinite(n) || n <= 0) return '';
  // For a big tree, spacing is the distance to keep from anything else. Arborvitae's 4 feet is for a hedge.
  if (plant.category === 'tree' && n >= 120) return `Keep it about ${Math.round(n / 12)} feet from buildings and other trees.`;
  if (n >= 36) return `Leave about ${Math.round((n / 12) * 2) / 2} feet between plants.`.replace('.5 feet', '½ feet');
  return `Leave about ${n} ${n === 1 ? 'inch' : 'inches'} between plants.`;
}

/** Brussels sprouts and the like go out in summer, when frost is no worry but heat is. */
const isSummer = (win) => Boolean(win) && win.start.getMonth() >= 5 && win.start.getMonth() <= 7;

/** Spacing and frost caution together, to keep the detail to two sentences. */
function plantingSentence(plant, win) {
  const caution = !isSummer(win) && {
    tender: 'wait if frost is in the forecast, because it will kill them',
    'half-hardy': 'cover them if a hard freeze is forecast',
  }[plant.frost];
  const spacing = spacingSentence(plant);
  if (!caution) return spacing;
  return spacing ? `${spacing.slice(0, -1)}, and ${caution}.` : `${caution.charAt(0).toUpperCase()}${caution.slice(1)}.`;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December'];
const dayWords = (d) => `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
const spanWords = (win) => `${dayWords(win.start)} to ${dayWords(win.end)}`;

function soilSentence(plant) {
  const likes = typeof plant.soil?.likes === 'string' ? plant.soil.likes.trim() : '';
  if (!likes) return '';
  const first = /^.*?[.!?](?=\s|$)/.exec(likes)?.[0] || `${likes}.`;
  return `Best soil: ${first.charAt(0).toLowerCase()}${first.slice(1)}`;
}

/** At most two sentences, skipping any we have no data for. */
const sentences = (...parts) => parts.filter(Boolean).slice(0, 2).join(' ');

// ---------------------------------------------------------------------------------------------------------
// Raw jobs for one plant. A raw job is { jobId, title, detail, type, priority, start, end }.

// startIndoors then transplant is a sequence. directSow is an alternative to both, and so is buying young plants,
// so each detail names the other ways to do it, with dates. `w` holds that year's windows, null where not used.

const PLANTING_JOBS = [
  {
    field: 'startIndoors', rel: 'lastFrost', jobId: 'start-indoors', type: 'sow-indoors',
    title: (p) => `Start ${seedName(p)} seeds indoors`,
    detail: (p, w) => {
      const others = [
        w.directSow && `sow seeds outside ${spanWords(w.directSow)}`,
        w.transplant && `buy ${p.id === 'onion' ? 'onion sets' : 'young plants'} and set them out ${spanWords(w.transplant)}`,
      ].filter(Boolean);
      return sentences(
        isSummer(w.transplant)
          ? 'Sow in small pots, and keep them damp in a bright spot out of the hottest sun.'
          : 'Use damp seed-starting mix, with a bright light close above the seedlings.',
        others.length ? `Or skip this and ${others.join(', or ')}.` : '',
      );
    },
  },
  {
    field: 'directSow', rel: 'lastFrost', jobId: 'direct-sow', type: 'sow',
    title: (p) => `Sow ${seedName(p)} seeds outside`,
    detail: (p, w) => sentences(
      plantingSentence(p, w.directSow),
      w.transplant ? `Or set out young plants instead, ${spanWords(w.transplant)}.` : 'Keep the soil damp until they come up.',
    ),
  },
  {
    field: 'transplant', rel: 'lastFrost', jobId: 'transplant', type: 'plant',
    title: (p) => plantingTitle(p, ' outside'),
    detail: (p, w) => {
      let second = soilSentence(p) || 'Water them in well after planting.';
      if (w.directSow) second = `Use young plants, or sow seeds outside instead, ${spanWords(w.directSow)}.`;
      else if (p.id === 'onion') second = 'Use sets from the garden center, or seedlings you started indoors.';
      else if (isSummer(w.transplant) && w.startIndoors) second = 'Use the seedlings you started, and water every day for the first week because summer sun is hard on them.';
      else if (w.startIndoors) second = 'Use seedlings you started indoors, or buy young plants.';
      return sentences(plantingSentence(p, w.transplant), second);
    },
  },
  {
    field: 'fallSow', rel: 'firstFrost', jobId: 'fall-sow', type: 'sow',
    title: (p) => `Sow a fall crop of ${plural(p)}`,
    detail: (p) => {
      // These go into pots first, then into the bed about five weeks later.
      if (['broccoli', 'cabbage', 'cauliflower'].includes(p.id)) {
        return 'Sow in pots in a bright spot out of the hottest sun, and keep them damp. Move the young plants to the garden about 5 weeks later.';
      }
      return sentences(
        'Late summer soil dries out fast, so water every day until the seedlings are up.',
        p.frost === 'tender' ? 'They need to finish before the first frost, so do not leave it late.' : spacingSentence(p),
      );
    },
  },
  {
    field: 'fallPlant', rel: 'firstFrost', jobId: 'fall-plant', type: 'plant',
    title: (p) => plantingTitle(p),
    detail: (p) => {
      if (p.category === 'bulb' || p.id === 'garlic') {
        return sentences('Set them pointed end up and water once after planting.', spacingSentence(p));
      }
      if (isTree(p) || ['shrub', 'perennial'].includes(p.category)) {
        return sentences('Cool fall weather helps roots settle in, so water weekly until the ground freezes.', spacingSentence(p));
      }
      return sentences(spacingSentence(p), soilSentence(p));
    },
  },
];

/** This year's window for each planting method, or null. */
function plantingWindows(plant, year, settings) {
  const frost = frostDates(year, settings);
  return Object.fromEntries(PLANTING_JOBS.map(({ field, rel }) => [field, relWindow(frost[rel], plant.timing?.[field])]));
}

function plantingJobs(plant, year, settings) {
  const windows = plantingWindows(plant, year, settings);
  return PLANTING_JOBS.filter((job) => windows[job.field]).map((job) => ({
    jobId: job.jobId, title: job.title(plant), detail: job.detail(plant, windows), type: job.type, priority: 1, year, ...windows[job.field],
  }));
}

/**
 * True when a planting job is no longer needed because she ticked off another way of doing it.
 * `ticked` is the entry's finished planting jobs: [{ jobId, year }].
 */
function alreadyPlanted(job, ticked, plant) {
  const did = (ids, sameYear = true) => ticked.some((t) => ids.includes(t.jobId) && (sameYear ? t.year === job.year : t.year <= job.year));
  if (ticked.some((t) => t.jobId === job.jobId && t.year === job.year)) return false; // itself: stays, struck through
  // A perennial goes in once, in whichever season.
  if (isLongLived(plant) && did(['direct-sow', 'transplant', 'fall-plant'], false)) return true;
  switch (job.jobId) {
    case 'start-indoors': return did(['direct-sow', 'transplant']);
    case 'direct-sow': return did(['start-indoors', 'transplant']);
    case 'transplant': return did(['direct-sow']);   // still needed after starting seeds indoors
    default: return false;                           // a fall crop is a second crop, not an alternative
  }
}

function carePriority(care) {
  if (care.priority) return care.priority;
  if (care.type === 'protect' && /frost|freez|cold night/i.test(`${care.title} ${care.detail}`)) return 1;
  return care.type === 'divide' ? 3 : 2;
}

/**
 * A reminder she writes mid-month would miss that month's turn (the first week), and not be seen for a month or a
 * year. Reminders carry the day they were written in `addedOn`, and the turn they just missed moves to that day.
 */
function fromDayWritten(win, care) {
  const written = ['once', 'month'].includes(care.when.every || 'once') ? parseDay(care.addedOn) : null;
  if (!written || win.end >= written || isoDate(win.start).slice(0, 7) !== isoDate(written).slice(0, 7)) return win;
  return { ...win, start: written, end: addDays(written, 6) };
}

/** Dated jobs for a list of care jobs: a plant's own `care`, or the reminders she added to one of her plants. */
function careJobs(list, year, settings) {
  return (Array.isArray(list) ? list : []).flatMap((care) => windowsFor(care?.when, year, settings).map((win) => ({
    jobId: care.id, title: care.title, detail: care.detail || '', type: care.type, priority: carePriority(care), ...fromDayWritten(win, care),
  })));
}

/** "aphids", "aphids and black spot", "aphids, black spot and thrips" */
function listWords(words) {
  if (words.length < 2) return words.join('');
  // "birds and rabbits" is one item, so the list needs an extra comma to stay readable.
  const comma = words.some((w) => w.includes(' and ')) ? ',' : '';
  return `${words.slice(0, -1).join(', ')}${comma} and ${words.at(-1)}`;
}

/**
 * One look over the plant per month, in the first week, covering everything that is likely that month.
 * One task per pest would bury her: in May a dozen plants can have twenty pests between them.
 */
function pestJobs(plant, year) {
  const byDay = new Map();
  for (const pest of Array.isArray(plant.pests) ? plant.pests : []) {
    for (const win of windowsFor({ months: pest.months, every: 'month' }, year)) {
      const day = isoDate(win.start);
      if (!byDay.has(day)) byDay.set(day, { win, pests: [] });
      byDay.get(day).pests.push(pest);
    }
  }
  return [...byDay.values()].map(({ win, pests }) => ({
    jobId: 'check-pests',
    title: `Check ${plural(plant)} for ${listWords(pests.map((p) => midSentence(p.name)))}`,
    detail: pests.map((p) => {
      const advice = [p.signs, p.action].filter(Boolean).join(' ');
      return pests.length > 1 ? `${p.name}: ${advice}` : advice;
    }).join(' '),
    type: 'pest', priority: 2, start: win.start, end: win.end,
  }));
}

// ---------------------------------------------------------------------------------------------------------
// Which jobs apply to one of her plants right now

/**
 * Stays in the ground year after year, so once it is growing it never needs planting again. Decided by lifecycle,
 * not category: tulips are permanent, but dahlias are lifted each fall and replanted each spring ('annual').
 * Category is only a fallback for plants with no lifecycle on record.
 */
export const isLongLived = (plant) => (plant.lifecycle
  ? plant.lifecycle === 'perennial'
  : ['perennial', 'shrub', 'bulb', 'tree', 'fruit'].includes(plant.category));

/** Two years in the ground: past the young-plant stage. She can also say so herself, with `established`. */
const ESTABLISHED_DAYS = 730;

/** Has one of her plants been in the ground for two years by a given day? */
export function isEstablished(entry, day) {
  if (entry.status !== 'growing') return false;
  const plantedOn = parseDay(entry.plantedOn);
  return Boolean(entry.established) || (Boolean(plantedOn) && daysBetween(plantedOn, day) > ESTABLISHED_DAYS);
}

/**
 * Jobs only a young plant needs, which the plant data says in the title: "Water young apple trees", "Put a guard
 * around your young oak", "Water new coneflowers in dry weather". "New" counts only for watering, because other
 * jobs use it for other things (new leaves, new bagworms). "Young or potted" plants need the job at any age.
 */
const isForYoungPlants = (job) => (job.type === 'water' ? /\b(young|new|first-year)\b/i : /\b(young(?! or)|first-year)\b/i).test(job.title);

/** These give nothing worth picking in their first year, so their picking jobs wait. */
const SLOW_TO_CROP = new Set(['asparagus', 'rhubarb', 'grape', 'apple', 'peach', 'cherry', 'pear']);

/** True when a care job does not suit the age of the plant: too old for it, or too young. */
function wrongAge(entry, plant, job) {
  const old = isEstablished(entry, job.start);
  if (isForYoungPlants(job)) return old && isLongLived(plant);
  if (job.type !== 'harvest' || !SLOW_TO_CROP.has(plant.id) || old) return false;
  const plantedOn = parseDay(entry.plantedOn);
  return entry.status !== 'growing' || (Boolean(plantedOn) && daysBetween(plantedOn, job.start) < 365);
}

/** When the plant can first go in the ground outside in a year, one date per planting season. */
function outdoorStarts(plant, year, settings) {
  return plantingJobs(plant, year, settings).filter((j) => j.jobId !== 'start-indoors').map((j) => j.start).sort((a, b) => a - b);
}

/**
 * Last day an annual planted on `from` is still around. Spring plantings end with the year; fall plantings of
 * overwintering crops (garlic, pansies) carry on into the next summer.
 */
function seasonEnd(plant, from) {
  if (plant.timing?.fallPlant && from.getMonth() >= 7) return addDays(from, 300);
  return new Date(from.getFullYear(), 11, 31);
}

/**
 * Describe one myPlants entry: does a planting job, a care window or a pest check apply to it?
 *
 * Planting: skipped once it is growing this season. Growing long-lived plants are never planted again.
 * Started (seedlings indoors): this season's seed sowing is behind her, but planting outside is still to come.
 *                 Care is the same as for planned, since nothing is in the garden yet.
 * Care, growing:  long-lived plants get all of it from the day they were planted. Annuals get it from planting
 *                 until the season ends; after that they count as planned for the next season.
 * Care, planned:  nothing until a planting season has opened since she added the plant, because there is nothing
 *                 in the ground yet. The exceptions are jobs that come before planting: soil preparation and
 *                 hardening off, in the six weeks before.
 */
function entryRules(entry, plant, settings) {
  const growing = entry.status === 'growing';
  const longLived = isLongLived(plant);
  const plantedOn = growing ? parseDay(entry.plantedOn) : null;
  const addedOn = parseDay(entry.addedOn);
  // "Growing" with no planting date: the day she added it is the best guess we have.
  const since = plantedOn || (growing ? addedOn : null);
  // The planting season her seedlings belong to. Seeds started in November or December are for next spring.
  const sownOn = entry.status === 'started' ? parseDay(entry.startedOn) || addedOn : null;
  const seedlingYear = sownOn && sownOn.getFullYear() + (sownOn.getMonth() >= 10 ? 1 : 0);

  const startsNear = (win) => [win.start.getFullYear() - 1, win.start.getFullYear(), win.start.getFullYear() + 1]
    .flatMap((y) => outdoorStarts(plant, y, settings));

  function plannedCare(win, job) {
    const starts = startsNear(win);
    if (!starts.length) return true; // no planting dates on record, so nothing to wait for
    const preparation = job.type === 'soil' || /harden/i.test(`${job.jobId} ${job.title}`);
    if (preparation && starts.some((s) => s >= win.start && s <= addDays(win.start, 42))) return true;
    return starts.some((s) => (
      win.start >= addDays(s, -14) && win.end > s                               // the season has opened
      && (!addedOn || s.getFullYear() >= addedOn.getFullYear())                  // since she added the plant
      && (longLived || (win.runStart || win.start) <= seasonEnd(plant, s))                         // and the crop is not over
    ));
  }

  return {
    growing,
    plantedOn,
    planting(job) {
      if (entry.status === 'started' && ['start-indoors', 'direct-sow'].includes(job.jobId)) {
        return Boolean(seedlingYear) && job.year !== seedlingYear;
      }
      if (!growing) return true;
      if (longLived || !since) return false;
      if (since.getFullYear() === job.year) return false;
      // Garlic or pansies planted last fall are still this season's plants.
      return !(plant.timing.fallPlant && since < job.start && daysBetween(since, job.start) < 240);
    },
    care(win, job) {
      if (!growing) return plannedCare(win, job);
      if (since && win.end < since) return false;
      if (longLived) return true;
      // Judged by when the job's run of months began, so winter care of a potted rosemary lasts through March.
      if (!since || (win.runStart || win.start) > seasonEnd(plant, since)) return plannedCare(win, job);
      // A date well before outdoor planting time means seeds indoors (or a guess): hold outdoor care until spring.
      const firstOut = outdoorStarts(plant, since.getFullYear(), settings)[0];
      return !firstOut || win.start >= addDays(firstOut, -14);
    },
    pest(win) {
      if (!growing) return false;
      if (since && win.end < since) return false;
      return longLived || !since || win.start <= seasonEnd(plant, since);
    },
    /** A 'once' job whose week passed before the plant went in moves to planting week, if still in its months. */
    shift(win) {
      if (!win.latest || !plantedOn || win.end >= plantedOn || plantedOn > win.latest) return win;
      return { ...win, start: plantedOn, end: addDays(plantedOn, 6) };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------
// Tasks

/** The stable id for one occurrence of a task. `owner` is a myPlants uid, a plant id, or 'general'. */
export function taskKey(owner, jobId, start) {
  return `${owner}:${jobId}:${isoDate(start)}`;
}

function makeTask(job, { owner, plantId = null, plantUid = null, bedId = null, source }, saved) {
  const key = taskKey(owner, job.jobId, job.start);
  return {
    key,
    title: job.title,
    detail: job.detail || '',
    type: job.type,
    plantId, plantUid, bedId,
    start: job.start, end: job.end,
    source,
    priority: job.priority || 2,
    done: Boolean(saved?.done?.[key]),
    snoozedUntil: saved?.snoozed?.[key] || null,
  };
}

function compareTasks(a, b) {
  return a.priority - b.priority || a.start - b.start || a.title.localeCompare(b.title) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}

/** Keep the first task for each key, so a key always points at one thing. */
function uniqueByKey(tasks) {
  const seen = new Set();
  return tasks.filter((t) => !seen.has(t.key) && seen.add(t.key));
}

function seasonalTasks(jobs, years, settings, categories, saved) {
  return (jobs || [])
    .filter((job) => !job.categories || !categories || job.categories.some((c) => categories.has(c)))
    .flatMap((job) => years.flatMap((year) => windowsFor(job.when, year, settings).map((win) => makeTask(
      { ...job, jobId: job.id, ...win }, { owner: 'general', source: 'seasonal' }, saved,
    ))));
}

/**
 * Move one of her plants on a stage when she ticks off the job that does it: sowing indoors makes a planned plant
 * 'started', and planting or sowing outside makes it 'growing'. Edits the entry; returns the new status, or null.
 * @param {object} entry  a myPlants entry   @param {{ type: string }} task   @param {string} day  'YYYY-MM-DD'
 */
export function advanceStage(entry, task, day) {
  if (task.type === 'sow-indoors' && entry.status === 'planned') {
    entry.status = 'started';
    entry.startedOn = day;
  } else if (['sow', 'plant'].includes(task.type) && ['planned', 'started'].includes(entry.status)) {
    entry.status = 'growing';
    entry.plantedOn = day;
  } else {
    return null;
  }
  return entry.status;
}

/**
 * The other way: when she un-ticks that job, put the plant back where it was. Only if the stage still carries the
 * date the job was ticked, so a stage or date she set herself is left alone. Edits the entry; returns the status, or null.
 * @param {string} doneOn  the day the job was ticked off, 'YYYY-MM-DD'
 */
export function undoStage(entry, task, doneOn) {
  if (task.type === 'sow-indoors' && entry.status === 'started' && entry.startedOn === doneOn) {
    entry.status = 'planned';
    entry.startedOn = null;
  } else if (['sow', 'plant'].includes(task.type) && entry.status === 'growing' && entry.plantedOn === doneOn) {
    entry.status = entry.startedOn ? 'started' : 'planned';
    entry.plantedOn = null;
  } else {
    return null;
  }
  return entry.status;
}

/**
 * Every task whose window touches [start, end], for the gardener's own plants plus seasonal jobs.
 * Done and snoozed tasks are included, flagged.
 * @param {{ start: Date, end: Date, state: object, includeSeasonal?: boolean, lookup?: Function, seasonal?: object[] }} opts
 */
export function tasksBetween({ start, end, state, includeSeasonal = true, lookup = resolvePlant, seasonal = SEASONAL }) {
  const from = midnight(start);
  const to = midnight(end);
  const years = yearsAround(from, to);
  const settings = state?.settings;
  const saved = state?.tasks;
  const tasks = [];
  const categories = new Set();
  const pestsSeen = new Map(); // one pest check per kind of plant, however many beds it grows in

  for (const entry of state?.myPlants || []) {
    const plant = lookup(entry.plantId, state.customPlants || []);
    if (!plant) continue;
    categories.add(plant.category);
    if (entry.status === 'done') continue;

    const rules = entryRules(entry, plant, settings);
    const owner = { owner: entry.uid, plantId: entry.plantId, plantUid: entry.uid, bedId: entry.bedId || null, source: 'plant' };
    const add = (job) => tasks.push(makeTask(job, owner, saved));
    // Ticking off a planting job moves the plant on a stage, which can make the job itself no longer apply.
    // Anything she ticked stays, so she still sees it struck through and can undo it.
    const isTicked = (job) => Boolean(saved?.done?.[taskKey(entry.uid, job.jobId, job.start)]);
    const prefix = `${entry.uid}:`;
    const ticked = Object.keys(saved?.done || {}).filter((key) => key.startsWith(prefix)).map((key) => {
      const [jobId, date] = key.slice(prefix.length).split(':');
      return { jobId, year: Number((date || '').slice(0, 4)) };
    });

    for (const year of years) {
      for (const job of plantingJobs(plant, year, settings)) {
        if (isTicked(job) || (rules.planting(job) && !alreadyPlanted(job, ticked, plant))) add(job);
      }
      for (const raw of careJobs(plant.care, year, settings)) {
        const job = rules.shift(raw);
        if (isTicked(job) || (rules.care(job, job) && !wrongAge(entry, plant, job))) add(job);
      }
      // Reminders she wrote for this one plant always come up: she chose the months herself.
      for (const job of careJobs(entry.extraCare, year, settings)) add({ ...job, jobId: `own-${job.jobId}` });
      for (const job of pestJobs(plant, year)) {
        if (!rules.pest(job)) continue;
        const id = `${plant.id}:${job.jobId}:${isoDate(job.start)}`;
        const earlier = pestsSeen.get(id);
        if (!earlier) {
          add(job);
          pestsSeen.set(id, tasks[tasks.length - 1]);
        } else if (earlier.bedId !== owner.bedId) {
          earlier.bedId = null; // covers several beds, so it does not belong to any one of them
        }
      }
    }

    const days = plant.timing?.daysToHarvest;
    // Plants with their own picking job in `care` already remind her to harvest, so they skip the day count.
    const hasPickingJob = (plant.care || []).some((job) => job.type === 'harvest');
    if (rules.growing && rules.plantedOn && !hasPickingJob && Array.isArray(days) && days.length && days.every(Number.isFinite)
      && days[0] <= MAX_HARVEST_DAYS) {
      add({
        jobId: 'check-harvest',
        title: `Start checking ${plural(plant)} for harvest`,
        detail: `They are usually ready ${days[0] === days.at(-1) ? `about ${days[0]}` : `${days[0]} to ${days.at(-1)}`} days after planting. Look them over every few days from now on.`,
        type: 'harvest', priority: 2,
        start: addDays(rules.plantedOn, days[0]), end: addDays(rules.plantedOn, days.at(-1) + 14),
      });
    }
  }

  if (includeSeasonal) tasks.push(...seasonalTasks(seasonal, years, settings, categories, saved));
  return uniqueByKey(tasks.filter((t) => overlaps(t, from, to))).sort(compareTasks);
}

/**
 * This week (Sunday to Saturday) and the three weeks after it.
 *
 * Long windows (over three weeks) show around their first and last weeks only. Snoozing brings a task back in the
 * week the snooze ends, even if its window has closed by then, so nothing she put off is silently lost.
 * Coming up lists each repeating job once (its next turn), and leaves it out if it is already in this week.
 */
export function weekPlan(date, state, inject = {}) {
  const today = midnight(date);
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const tasks = tasksBetween({ ...inject, start: addDays(weekStart, -35), end: addDays(weekEnd, 21), state });
  const inWeek = (d) => Boolean(d) && within(d, weekStart, weekEnd);
  const hidden = (t) => { const d = parseDay(t.snoozedUntil); return Boolean(d) && d > today; };

  // A window that opens on Thursday to Saturday, or closes on Sunday to Tuesday, would get only a day or three
  // of notice, so it also shows in the calendar week next door.
  const inFirstWeek = (t) => inWeek(t.start) || (t.start.getDay() >= 4 && inWeek(addDays(t.start, 7)));
  const inFinalWeek = (t) => inWeek(t.end) || (t.end.getDay() <= 2 && inWeek(addDays(t.end, -7)));

  const thisWeek = tasks.filter((t) => {
    if (hidden(t)) return false;
    if (!t.done && inWeek(parseDay(t.snoozedUntil))) return true;
    if (!overlaps(t, weekStart, weekEnd)) return false;
    if (!isLong(t) || inFirstWeek(t)) return true;
    // Final week: a last reminder, unless she did it in an earlier week.
    return inFinalWeek(t) && (!t.done || inWeek(parseDay(state.tasks.done[t.key])));
  });

  const listed = new Set(thisWeek.map(jobOf));
  const comingUp = [...tasks]
    .sort((a, b) => a.start - b.start)
    // One she ticked off early stays, flagged, without using up the job's place: its next turn is listed too.
    .filter((t) => t.start > weekEnd && !hidden(t) && (t.done || (!listed.has(jobOf(t)) && listed.add(jobOf(t)))))
    .sort(compareTasks);

  // Plants with nothing to do this week or in the next three: their next job, however far off it is.
  // A tomato she wants to grow, added in January, still shows "Start tomato seeds indoors" with its date.
  const busy = new Set([...thisWeek, ...comingUp].filter((t) => t.plantUid && !t.done).map((t) => t.plantUid));
  const later = [];
  const far = tasksBetween({ ...inject, start: addDays(weekEnd, 22), end: addDays(weekEnd, LOOK_AHEAD_DAYS), state, includeSeasonal: false });
  for (const t of far.sort((x, y) => x.start - y.start)) {
    if (!t.plantUid || t.done || hidden(t) || busy.has(t.plantUid) || t.start <= addDays(weekEnd, 21)) continue;
    busy.add(t.plantUid);
    later.push(t);
  }

  return { thisWeek, comingUp, later, weekStart, weekEnd };
}

/** What the same job has in common from one turn to the next: its key without the date. */
const jobOf = (task) => task.key.slice(0, -11);

/** Checks made from a plant's pest list. They have a section of their own, so they stay out of the job lists. */
export function isPestCheck(task) {
  return task.type === 'pest' && task.source === 'plant' && /:(check-pests|pest-)/.test(task.key);
}

/** A missed job stays on the list, marked late, for this long after its last day. Then it is let go. */
export const LATE_DAYS = 14;

/** "Best done by" is only worth saying when that day is this close. */
const DO_BY_DAYS = 10;

/**
 * Where an open job stands on a day: { late: 0 or days late, doBy: Date | null }.
 *
 * A job is late only once its last day has gone by. A job she put off, or one that was already over when she added
 * the plant, counts from the day it came back or the day she added it, so nothing is late the moment she sees it.
 * @param {string|null} [addedOn]  'YYYY-MM-DD': when she added the plant the job is for
 */
export function dueStatus(task, date, addedOn = null) {
  const today = midnight(date);
  const due = [task.end, parseDay(task.snoozedUntil), parseDay(addedOn)].filter(Boolean).reduce((a, b) => (b > a ? b : a));
  const left = daysBetween(today, task.end);
  return { late: Math.max(0, daysBetween(due, today)), doBy: left >= 0 && left <= DO_BY_DAYS ? task.end : null };
}

/**
 * Everything the "Up next" screen shows, without the plants' pest checks.
 *   ready   open now: [{ task, late, doBy }], late ones first, then by priority
 *   coming  still to come: [{ task, at, snoozed }] soonest first, one per job. `at` is the day it starts, or the
 *           day it comes back if she put it off
 *   done    tasks she ticked off this week, whenever they were due
 *   future  every open turn of every job over the next year, soonest first (for bedsUpNext)
 *   total   jobs in this week's count: ready, starting later this week, and done
 *
 * Jobs she missed in an earlier week stay in `ready` for LATE_DAYS, apart from those not worth chasing: watering,
 * picking, jobs that come round every week or two, nice-to-do jobs, and seasonal ones not tied to a plant.
 */
export function upNext(date, state, inject = {}) {
  const today = midnight(date);
  const plan = weekPlan(today, state, inject);
  const { weekStart, weekEnd } = plan;
  const savedDone = state?.tasks?.done || {};
  const addedOn = new Map((state?.myPlants || []).map((p) => [p.uid, p.addedOn]));
  const all = tasksBetween({ ...inject, start: addDays(weekStart, -35), end: addDays(weekEnd, LOOK_AHEAD_DAYS), state })
    .filter((t) => !isPestCheck(t));
  const putOffUntil = (t) => { const d = parseDay(t.snoozedUntil); return d && d > today ? d : null; };

  const turns = new Map(); // job -> start dates
  for (const t of all) {
    if (!turns.has(jobOf(t))) turns.set(jobOf(t), []);
    turns.get(jobOf(t)).push(t.start);
  }
  /** Comes round every week or two, or its next turn is here or nearly so: nothing to chase. */
  const comesRound = (t) => turns.get(jobOf(t)).some((s) => (s > t.start && s <= addDays(today, 7))
    || (s.getTime() !== t.start.getTime() && Math.abs(daysBetween(s, t.start)) <= 14));

  const week = plan.thisWeek.filter((t) => !t.done && !isPestCheck(t));
  const inWeek = new Set(week.map((t) => t.key));
  const missed = all.filter((t) => {
    if (t.done || inWeek.has(t.key) || !t.plantUid || t.end >= weekStart || putOffUntil(t)) return false;
    if (t.priority === 3 || ['harvest', 'water'].includes(t.type) || comesRound(t)) return false;
    const added = parseDay(addedOn.get(t.plantUid));
    return !(added && t.end < added) && dueStatus(t, today).late <= LATE_DAYS;
  });
  const ready = [...week.filter((t) => t.start <= today), ...missed]
    .map((task) => ({ task, ...dueStatus(task, today, addedOn.get(task.plantUid)) }))
    .sort((a, b) => (b.late > 0) - (a.late > 0) || compareTasks(a.task, b.task));

  const done = all.filter((t) => { const d = parseDay(savedDone[t.key]); return d && within(d, weekStart, weekEnd); });

  const restOfWeek = week.filter((t) => t.start > today);
  const bySoonest = (a, b) => a.at - b.at || compareTasks(a.task, b.task);
  const starting = (task) => ({ task, at: task.start, snoozed: false });
  const putOff = all.filter((t) => !t.done && putOffUntil(t)).map((task) => ({ task, at: putOffUntil(task), snoozed: true }));
  const coming = [
    ...[...restOfWeek, ...plan.comingUp, ...plan.later].filter((t) => !t.done && !isPestCheck(t)).map(starting),
    ...putOff,
  ].sort(bySoonest);
  const future = [
    ...all.filter((t) => !t.done && t.start > today && !putOffUntil(t)).map(starting),
    ...putOff,
  ].sort(bySoonest);

  return { weekStart, weekEnd, ready, coming, done, future, total: ready.length + restOfWeek.length + done.length };
}

/**
 * The same jobs sorted by place, for the "By bed" view: one card per bed with plants in it, then plants without a
 * bed ('none'), then jobs not tied to a plant ('yard').
 * @param {ReturnType<typeof upNext>} plan
 * @returns {{ kind: 'bed'|'none'|'yard', bed: object|null, plants: object[], ready: object[], coming: object[], doneCount: number }[]}
 *          `coming` lists each job once, soonest first, leaving out jobs already in `ready`. Beds with late jobs come
 *          first, then beds with ready jobs, then by soonest job. 'none' and 'yard' only appear if needed.
 */
export function bedsUpNext(plan, state) {
  const beds = state?.beds || [];
  const known = new Set(beds.map((b) => b.id));
  const placeOf = (bedId) => (known.has(bedId) ? bedId : 'none');

  const card = (kind, bed) => {
    const place = bed ? bed.id : kind;
    const isHere = (t) => (t.plantUid ? placeOf(t.bedId) : 'yard') === place;
    const ready = plan.ready.filter((r) => isHere(r.task));
    const listed = new Set(ready.map((r) => jobOf(r.task)));
    return {
      kind, bed, ready,
      plants: kind === 'yard' ? [] : (state?.myPlants || []).filter((p) => placeOf(p.bedId) === place),
      coming: plan.future.filter(({ task }) => isHere(task) && !listed.has(jobOf(task)) && listed.add(jobOf(task))),
      doneCount: plan.done.filter(isHere).length,
    };
  };
  const rank = (c) => (c.ready.some((r) => r.late) ? 0 : c.ready.length ? 1 : 2);
  const soonest = (c) => (c.coming.length ? c.coming[0].at.getTime() : Number.MAX_SAFE_INTEGER);

  const cards = beds.map((bed) => card('bed', bed)).filter((c) => c.plants.length)
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? soonest(a) - soonest(b) : 0));
  const loose = card('none', null);
  const yard = card('yard', null);
  if (loose.plants.length) cards.push(loose);
  if (yard.ready.length || yard.coming.length || yard.doneCount) cards.push(yard);
  return cards;
}

/** How far ahead to look for a plant's next job: a little over a year, so every yearly job is found. */
const LOOK_AHEAD_DAYS = 371;

/**
 * The next job for one of her plants: one that is open now, or else the first one still to come.
 * nextJobFor('mp-1', new Date(), state) → a task, or null if the plant has nothing in the next year.
 */
export function nextJobFor(uid, date, state, inject = {}) {
  const today = midnight(date);
  const tasks = tasksBetween({ ...inject, start: addDays(today, -35), end: addDays(today, LOOK_AHEAD_DAYS), state, includeSeasonal: false })
    .filter((t) => t.plantUid === uid && !t.done && t.end >= today)
    .sort((x, y) => x.start - y.start);
  return tasks[0] || null;
}

/**
 * How long until a date, in the plainest unit.
 * countdown(today, start) → { n: 7, unit: 'weeks', text: 'in 7 weeks' }; a date that has come gives
 * { n: 0, unit: '', text: 'ready now' }.
 */
export function countdown(from, to) {
  const days = Math.round((midnight(to) - midnight(from)) / 86400000);
  if (days <= 0) return { n: 0, unit: '', text: 'ready now', days };
  const make = (n, one, many) => ({ n, unit: n === 1 ? one : many, text: `in ${n} ${n === 1 ? one : many}`, days });
  if (days < 14) return make(days, 'day', 'days');
  if (days < 63) return make(Math.round(days / 7), 'week', 'weeks');
  return make(Math.round(days / 30.4), 'month', 'months');
}

/**
 * Timely jobs for a gardener whose plant list we cannot see: seasonal jobs, plus planting windows and one-off
 * care for GENERAL_PLANTS. Only what begins in the range, or a long window that closes in it.
 * @param {{ start: Date, end: Date, settings?: object, plantIds?: string[], lookup?: Function, seasonal?: object[] }} opts
 */
export function generalTasksBetween({ start, end, settings, plantIds = GENERAL_PLANTS, lookup = resolvePlant, seasonal = SEASONAL }) {
  const from = midnight(start);
  const to = midnight(end);
  const years = yearsAround(from, to);
  const tasks = seasonalTasks(seasonal, years, settings, null, null);

  for (const id of plantIds) {
    const plant = lookup(id, []);
    if (!plant) continue;
    const onceOnly = {
      ...plant,
      care: (Array.isArray(plant.care) ? plant.care : []).filter((c) => c.when && (c.when.rel || (c.when.every || 'once') === 'once')),
    };
    for (const year of years) {
      for (const job of [...plantingJobs(plant, year, settings), ...careJobs(onceOnly.care, year, settings)]) {
        tasks.push(makeTask(job, { owner: id, plantId: id, source: 'plant' }, null));
      }
    }
  }

  return uniqueByKey(tasks.filter((t) => within(t.start, from, to) || (isLong(t) && within(t.end, from, to)))).sort(compareTasks);
}

/**
 * Real planting dates for a year, one row per plant. Windows that do not apply are null. Unknown ids are skipped.
 * Only library plants are known by default: to include her own, pass a lookup that knows them, such as
 * { lookup: (id) => resolvePlant(id, state.customPlants) }.
 * @returns {{ plant, startIndoors, directSow, transplant, fallSow, fallPlant }[]} each window { start, end } or null
 */
export function plantingCalendar(year, plantIds, settings, { lookup = resolvePlant } = {}) {
  return (plantIds || []).map((id) => lookup(id, [])).filter(Boolean)
    .map((plant) => ({ plant, ...plantingWindows(plant, year, settings) }));
}
