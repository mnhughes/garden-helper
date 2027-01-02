// Words for the Up next screen: plant names, beds, dates and the line about frost. No DOM in here.

import { toISO, fmtDate, fmtRange } from '../../ui.js';
import { frostDates } from '../../engine/schedule.js';

const DAY = 86400000;

export function whenText(task) {
  return toISO(task.start) === toISO(task.end) ? fmtDate(task.start) : fmtRange(task.start, task.end);
}

export function bedName(task, state) {
  const bed = task.bedId && state.beds.find((b) => b.id === task.bedId);
  return bed ? bed.name : null;
}

/** Where an open job is: its bed, or the nearest thing to one. */
export function whereText(task, state) {
  return bedName(task, state) || (task.plantUid ? 'Not in a bed yet' : 'Around the yard');
}

/** "stake the tomatoes", for use after "Then". Reminders she wrote herself stay exactly as she typed them. */
export function midSentence(task) {
  const own = /:own-/.test(task.key);
  return own || !/^[A-Z][a-z]/.test(task.title) ? task.title : task.title.charAt(0).toLowerCase() + task.title.slice(1);
}

function weeksText(days) {
  if (days <= 1) return days === 1 ? '1 day' : 'Today';
  if (days < 11) return days < 7 ? `${days} days` : 'About 1 week';
  return `About ${Math.round(days / 7)} weeks`;
}

export function seasonNote(day, settings) {
  const { lastFrost, firstFrost } = frostDates(day.getFullYear(), settings);
  const toLast = Math.round((lastFrost - day) / DAY);
  const toFirst = Math.round((firstFrost - day) / DAY);
  if (toLast === 0) return 'Today is the average last frost date. Cold nights can still happen for a few weeks.';
  if (toLast > 0) return `${weeksText(toLast)} until the average last frost (${fmtDate(lastFrost)}).`;
  if (toLast >= -21) return `The average last frost (${fmtDate(lastFrost)}) has passed, but a late one can still happen. Keep a cover handy for tender plants.`;
  if (toFirst > 56) return 'Frost season is over. Tender plants are safe outside.';
  if (toFirst > 0) return `${weeksText(toFirst)} until the average first fall frost (${fmtDate(firstFrost)}).`;
  if (toFirst >= -42) return `The average first fall frost (${fmtDate(firstFrost)}) has passed. Expect frosty nights from now on.`;
  const next = frostDates(day.getFullYear() + 1, settings).lastFrost;
  return `The garden is resting. ${weeksText(Math.round((next - day) / DAY))} until the average last frost (${fmtDate(next)}).`;
}

export function joinWords(words) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

const SAME_IN_PLURAL = new Set([
  'zucchini', 'lettuce', 'spinach', 'kale', 'garlic', 'sweet-corn', 'broccoli', 'cabbage',
  'basil', 'parsley', 'cilantro', 'dill', 'mint', 'oregano', 'thyme', 'rosemary', 'sage',
  'bee-balm', 'garden-phlox', 'sedum', 'lavender', 'butterfly-weed', 'boxwood',
  'okra', 'swiss-chard', 'cauliflower', 'rhubarb', 'alyssum', 'catmint',
]);

/** "tomatoes", "basil", "black-eyed Susans": for links such as "About tomatoes". */
export function plural(plant) {
  if (plant.custom) return plant.name;
  if (plant.plural) return plant.plural;
  const name = plant.id === 'black-eyed-susan' ? 'black-eyed Susan' : plant.name.toLowerCase();
  if (SAME_IN_PLURAL.has(plant.id) || /s$/.test(name)) return name;
  if (/(tomato|potato|sh|ch|x)$/.test(name)) return `${name}es`;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  return `${name}s`;
}

/** A first guess at what to buy for a job. She can change it before adding. */
export function shoppingGuess(task, plant) {
  const name = plant ? plant.name : '';
  switch (task.type) {
    case 'sow': case 'sow-indoors': return name ? `${name} seeds` : 'Seeds';
    case 'plant':
      if (!name) return '';
      if (plant.custom) return name;
      if (plant.category === 'bulb') return `${name} bulbs`;
      // Trees, shrubs and vines are bought one at a time: "Apple tree", "Lilac", not "Apple tree plants".
      if (['tree', 'shrub'].includes(plant.category) || / tree$/i.test(name)) return name;
      return ({ garlic: 'Garlic cloves', potato: 'Seed potatoes', onion: 'Onion sets', dahlia: 'Dahlia tubers', gladiolus: 'Gladiolus corms',
        asparagus: 'Asparagus crowns', rhubarb: 'Rhubarb crowns', 'sweet-potato': 'Sweet potato slips', grape: 'Grape vine' })[plant.id] || `${name} plants`;
    case 'feed': return name ? `Plant food for ${plural(plant)}` : 'Plant food';
    case 'support': return 'Garden stakes';
    case 'protect': return 'Frost cloth';
    case 'mulch': return 'Mulch';
    case 'soil': return 'Compost';
    case 'lawn': return 'Grass seed';
    default: return '';
  }
}
