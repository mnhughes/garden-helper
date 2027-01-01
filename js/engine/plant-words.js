// How to say a plant's name in the middle of a sentence. Pure: shared by the bed advice and the soil advice.

import { PLANTS } from '../data/plants.js';

// Names used like "basil": one word for any amount, so "basil needs", not "basils need".
const UNCOUNTED = new Set(['lettuce', 'spinach', 'kale', 'garlic', 'sweet-corn', 'broccoli', 'cabbage', 'basil',
  'parsley', 'cilantro', 'dill', 'mint', 'oregano', 'thyme', 'rosemary', 'sage', 'bee-balm', 'garden-phlox',
  'sedum', 'lavender', 'butterfly-weed', 'boxwood', 'clematis', 'zucchini', 'eggplant']);
// Words that are already plural. (Also the fallback for plants that have no `plural` of their own.)
const PLURALS = {
  tomato: 'tomatoes', potato: 'potatoes', radish: 'radishes', chives: 'chives', strawberry: 'strawberries',
  raspberry: 'raspberries', blueberry: 'blueberries', impatiens: 'impatiens', cosmos: 'cosmos', pansy: 'pansies',
  peony: 'peonies', daylily: 'daylilies', 'coral-bells': 'coral bells', 'bearded-iris': 'bearded irises', crocus: 'crocuses',
  'black-eyed-susan': 'black-eyed Susans', 'brussels-sprouts': 'Brussels sprouts',
};
export const LIBRARY_IDS = new Set(PLANTS.map((p) => p.id));

/** A name in the middle of a sentence: lower case, except for place names. */
export const midSentence = (name) => (/^(Japan|Swiss|Brussels|Shasta)/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));

/** { name, many }: how to say a plant in the middle of a sentence, and whether its verb is plural. */
export function inWords(plant) {
  // Her own plants can be called anything, so do not try to bend the name.
  if (!LIBRARY_IDS.has(plant.id)) return { name: 'this plant', many: false };
  const name = midSentence(plant.name);
  // The library's own plural comes first. The same word again ("okra") means one word for any amount.
  if (plant.plural) return { name: plant.plural, many: Boolean(PLURALS[plant.id]) || plant.plural.toLowerCase() !== name.toLowerCase() };
  if (PLURALS[plant.id]) return { name: PLURALS[plant.id], many: true };
  return UNCOUNTED.has(plant.id) ? { name, many: false } : { name: `${name}s`, many: true };
}

export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
