// Garden Helper: matches plants to beds, and guesses how much sun a spot in the yard gets.
// Pure functions: no DOM and no saved-data access, so Node can import this for tests and scripts.

import { PLANTS, resolvePlant } from '../data/plants.js';
import { LIBRARY_IDS, capital, inWords, midSentence } from './plant-words.js';
import { effectiveSoil, fmtPh, lovesAcid, phFit, phGap } from './soil.js';

// ---------- The yard ----------

/** Fixed features of the yard map, in map units (see "Yard map" in docs/ARCHITECTURE.md). North is up. */
export const YARD = {
  width: 560,
  height: 270,
  street: { x: 0, y: 0, w: 14, h: 270 },
  sidewalk: { x: 42, y: 0, w: 12, h: 270 },
  house: { x: 118, y: 76, w: 268, h: 122 },
  patio: { x: 360, y: 88, w: 28, h: 52 },
  path: { x: 388, y: 108, w: 68, h: 12 },
  garage: { x: 456, y: 68, w: 90, h: 98 },
  outbuilding: { x: 410, y: 174, w: 30, h: 32 },
  drive: { x: 470, y: 186, w: 90, h: 84 },
  trees: [
    { cx: 112, cy: 52, r: 22, kind: 'evergreen' },
    { cx: 180, cy: 50, r: 14, kind: 'shrub' },
    { cx: 205, cy: 52, r: 10, kind: 'shrub' },
    { cx: 330, cy: 24, r: 26, kind: 'tree' },
    { cx: 440, cy: 38, r: 28, kind: 'tree' },
    { cx: 50, cy: 240, r: 34, kind: 'tree' },
    { cx: 95, cy: 250, r: 22, kind: 'tree' },
    { cx: 230, cy: 252, r: 26, kind: 'tree' },
  ],
};

const { house, garage } = YARD;
const houseEast = house.x + house.w;
const TREE_MARGIN = 6;

/**
 * Estimated light across the yard. Later zones win where they overlap; anywhere outside them is full sun.
 * The map's "sun and shade" overlay draws these same shapes, so the picture and the guess always agree.
 */
export const SUN_ZONES = [
  // West wall: afternoon sun only.
  { level: 'part', rect: { x: house.x - 30, y: house.y, w: 30, h: house.h } },
  // East of the house, across to the garage: morning sun, then shadow.
  { level: 'part', rect: { x: houseEast, y: house.y - 8, w: garage.x - houseEast, h: house.h + 16 } },
  // The patio is cut into the east end of the house, so it gets the same morning sun.
  { level: 'part', patio: true, rect: { x: 360, y: 88, w: 26, h: 52 } },
  // The edge of the house's shadow on the north side, then the deep shadow by the wall.
  { level: 'part', rect: { x: house.x, y: house.y - 38, w: house.w, h: 13 } },
  { level: 'shade', rect: { x: house.x, y: house.y - 25, w: house.w, h: 25 } },
  ...YARD.trees.map((t, i) => ({ level: 'shade', id: `tree-${i}`, circle: { cx: t.cx, cy: t.cy, r: t.r + TREE_MARGIN } })),
];

/** The zones that apply when some things are off the map. hidden = state.settings.yardHidden */
export const sunZones = (hidden = []) => SUN_ZONES.filter((zone) => !hidden.includes(zone.id));

function inZone(zone, px, py) {
  if (zone.circle) return Math.hypot(px - zone.circle.cx, py - zone.circle.cy) <= zone.circle.r;
  const { x, y, w, h } = zone.rect;
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

/**
 * A first guess at a bed's light from where it sits on the map. Trees she has taken off the map cast no shade.
 * @returns 'full'|'part'|'shade'
 */
export function guessSun(x, y, w = 0, h = 0, hidden = []) {
  const px = x + w / 2;
  const py = y + h / 2;
  let level = 'full';
  for (const zone of sunZones(hidden)) if (inZone(zone, px, py)) level = zone.level;
  return level;
}

// ---------- Scoring ----------

const LIGHT_WORDS = { full: 'full sun', part: 'part sun', shade: 'shade' };
const ROOT_CROPS = new Set(['carrot', 'radish', 'beet', 'sweet-potato']);
// Rot quickly in heavy soil: need sharp drainage.
const SHARP_DRAINAGE = new Set(['lavender', 'rosemary', 'thyme', 'sedum', 'sage', 'butterfly-bush', 'catmint']);
// Dislike heavy clay but usually manage with compost: bulbs, tubers and shallow-rooted plants, mostly.
const DISLIKES_CLAY = new Set(['oregano', 'butterfly-weed', 'bearded-iris', 'tulip', 'hyacinth', 'crocus', 'allium',
  'dahlia', 'garlic', 'onion', 'potato', 'coral-bells', 'azalea', 'blueberry', 'watermelon', 'asparagus', 'japanese-maple', 'rhubarb',
  'gladiolus', 'lily', 'shasta-daisy', 'salvia', 'mum', 'bleeding-heart', 'peach', 'cherry']);
const HANDLES_CLAY = new Set(['daylily', 'black-eyed-susan', 'coneflower', 'bee-balm', 'garden-phlox', 'hosta',
  'hydrangea-panicle', 'daffodil', 'rose', 'forsythia', 'spirea', 'viburnum', 'crabapple', 'red-maple', 'river-birch',
  'arborvitae', 'pear', 'apple', 'redbud', 'serviceberry', 'oak', 'swiss-chard']);
const SPRAWLING = new Set(['pumpkin', 'sweet-corn', 'watermelon', 'cantaloupe', 'winter-squash']);
const ACID_LOVERS = new Set(['blueberry', 'azalea']);
const ORNAMENTAL = new Set(['annual', 'perennial', 'bulb', 'shrub', 'tree']);

// ---------- Trees ----------

const ROOMY_BED = 24;   // map units on the short side before trees join the general suggestions

const tallest = (plant) => Math.max(0, ...[].concat(plant.heightIn || 0).filter(Number.isFinite));

/** Shade and flowering trees, and fruit that grows on a tree. Vines such as grapes are not trees. */
function isTree(plant) {
  if (plant.category === 'tree') return true;
  return plant.category === 'fruit' && plant.id !== 'grape'
    && (/\btree$/i.test(plant.name || '') || tallest(plant) >= 120);
}

/**
 * How far a tree should stand from buildings and wires, in feet. For a tree, spacingIn is how wide it spreads, so
 * half of that keeps its branches off the roof; the biggest shade trees need more for their roots.
 */
function treeClearance(plant) {
  const spread = (plant.spacingIn > 0 ? plant.spacingIn : 240) / 12;
  return Math.round(Math.max(5, spread / 2, spread - 10));
}

/** The nearer of the house and garage to the middle of a bed: { what, feet }, or null if it is not on the map. */
function nearestBuilding(bed) {
  if (![bed.x, bed.y, bed.w, bed.h].every(Number.isFinite)) return null;
  const px = bed.x + bed.w / 2;
  const py = bed.y + bed.h / 2;
  const away = (b) => Math.hypot(Math.max(b.x - px, 0, px - b.x - b.w), Math.max(b.y - py, 0, py - b.y - b.h));
  const [toHouse, toGarage] = [away(house), away(garage)];
  return toHouse <= toGarage ? { what: 'house', feet: toHouse } : { what: 'garage', feet: toGarage };
}

/** "A red maple grows 40 to 60 feet tall. Plant it at least 20 feet from the house, garage and wires." */
function treeSizeWarning(plant) {
  const name = midSentence(plant.name || '');
  const subject = LIBRARY_IDS.has(plant.id) ? `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name}` : 'This plant';
  const feet = [].concat(plant.heightIn || []).filter((n) => n > 0).map((inches) => Math.round(inches / 12));
  const where = `at least ${treeClearance(plant)} feet from the house, garage and wires.`;
  if (!feet.length) return `Plant trees ${where}`;
  const low = Math.min(...feet);
  const high = Math.max(...feet);
  return `${subject} grows ${low < high ? `${low} to ${high}` : `about ${high}`} feet tall. Plant it ${where}`;
}

const GREW_HERE = {
  nightshade: 'Tomatoes or their relatives',
  cucurbit: 'Squash, cucumbers or their relatives',
  brassica: 'Cabbage or its relatives',
  legume: 'Beans or peas',
  allium: 'Onions, garlic or their relatives',
  root: 'Carrots, beets or their relatives',
  leafy: 'Lettuce or other leafy greens',
  corn: 'Corn',
};

/** Starting score from light alone, and the most the plant can score in that light. */
function lightMatch(plant, bed) {
  const likes = Array.isArray(plant.sun) ? plant.sun : [];
  if (!likes.length || !LIGHT_WORDS[bed.sun]) return { fit: 'unknown', base: 62, cap: 100 };
  const place = likes.indexOf(bed.sun);
  if (place === 0) return { fit: 'best', base: 74, cap: 100 };
  if (place > 0) return { fit: 'fine', base: 62, cap: 100 };
  // Two steps away (sun plant in shade, or shade plant in sun) is hopeless; one step is merely poor.
  const order = ['full', 'part', 'shade'];
  const steps = Math.min(...likes.map((l) => Math.abs(order.indexOf(l) - order.indexOf(bed.sun))));
  return steps >= 2 ? { fit: 'poor', base: 12, cap: 22 } : { fit: 'poor', base: 32, cap: 40 };
}

/**
 * How well a plant suits a bed.
 * @param {object} plant   library or custom plant; missing details count as neutral
 * @param {object} bed
 * @param {{ bedPlants?: object[], lastYearFamilies?: string[], soil?: object }} [context]  from bedContext();
 *   soil is effectiveSoil(bed, state). Without it, only the bed's own soil test counts.
 * @returns {{ score: number, reasons: string[], warnings: string[] }} score 0 to 100; strongest reason first
 */
export function scorePlantForBed(plant, givenBed, context = {}) {
  const known = (context && context.soil) || effectiveSoil(givenBed, null);
  const bed = { ...givenBed, soil: known.soil, drainage: known.drainage };
  const ph = known.test ? known.test.ph : null;
  const bedPlants = (context && context.bedPlants) || [];
  const lastYearFamilies = (context && context.lastYearFamilies) || [];
  const reasons = [];   // { weight, text }
  const warnings = [];
  const because = (weight, text) => reasons.push({ weight, text });

  const { name, many } = inWords(plant);
  const Name = capital(name);
  const verb = (base) => (many ? base : `${base}s`);
  const edible = plant.category === 'vegetable';
  const potted = bed.kind === 'container';
  const bagged = potted || bed.kind === 'raised';   // not growing in the native soil
  const isRoot = ROOT_CROPS.has(plant.id) || plant.family === 'root';
  const sharp = SHARP_DRAINAGE.has(plant.id);
  const aTree = isTree(plant);

  // Light
  const light = lightMatch(plant, bed);
  let score = light.base;
  if (light.fit === 'best') {
    because(bed.sun === 'full' ? 2 : 4, `Gets the ${LIGHT_WORDS[bed.sun]} ${name} ${verb('need')}.`);
  } else if (light.fit === 'fine') {
    because(1, `${Name} can grow in ${LIGHT_WORDS[bed.sun]}.`);
  } else if (light.fit === 'poor') {
    const wants = plant.sun.map((l) => LIGHT_WORDS[l]).filter(Boolean).slice(0, 2).join(' or ');
    warnings.push(`${Name} ${verb('need')} ${wants}, and this bed is in ${LIGHT_WORDS[bed.sun]}.`);
  }

  // Drainage
  const soggyRoots = bed.drainage === 'wet' && plant.drainage === 'well';
  if (bed.drainage === 'wet') {
    if (plant.drainage === 'well' || sharp) {
      score -= sharp ? 42 : 30;
      warnings.push(`${Name} ${verb('need')} soil that drains well, and this bed stays wet after rain.`);
    } else if (plant.drainage === 'wet-ok') {
      score += 12;
      because(5, `${Name} ${many ? 'do' : 'does'} not mind soil that stays wet.`);
    } else if (plant.drainage === 'average') {
      score -= 12;
    }
  } else if (bed.drainage === 'well') {
    if (plant.drainage === 'well') {
      score += 6;
      because(2.5, `${Name} ${verb('like')} the good drainage here.`);
    } else if (plant.water === 'high') {
      score -= 4;
    }
  }

  // Soil
  if (bed.soil === 'clay' && !bagged) {
    if (isRoot) {
      score -= 18;
      warnings.push(`${Name} ${verb('need')} loose, deep soil. Heavy clay makes the roots small and crooked.`);
    } else if (sharp) {
      score -= 28;
      // When the bed is also wet, the drainage warning above already says it.
      if (bed.drainage !== 'wet') warnings.push(`${Name} ${verb('need')} light soil that dries out. Heavy clay can rot the roots.`);
    } else if (DISLIKES_CLAY.has(plant.id)) {
      score -= 8;
      warnings.push(`Mix in plenty of compost first. ${Name} can rot in heavy clay.`);
    } else if (HANDLES_CLAY.has(plant.id) && !soggyRoots) {
      score += 6;
      because(4, `${Name} ${verb('handle')} heavy clay better than most.`);
    } else if (edible) {
      score -= 4;
    }
  } else if (bed.soil === 'loam' || bed.soil === 'raised-mix') {
    if (isRoot) {
      score += potted ? 3 : 7;
      because(4, `Loose soil lets ${name} grow straight and full.`);
    } else if (edible) {
      score += 5;
      because(1.5, `${Name} ${many ? 'do' : 'does'} best in rich, loose soil like this.`);
    } else if (sharp && bagged) {
      score += 4;
    } else if (plant.category === 'annual' || plant.category === 'fruit' || plant.category === 'herb') {
      score += 2;
    }
  } else if (bed.soil === 'sandy') {
    if (sharp || isRoot) {
      score += 7;
      because(4, `${Name} ${verb('like')} light, sandy soil.`);
    } else if (plant.water === 'high') {
      score -= 8;
      warnings.push(`Sandy soil dries out fast, and ${name} ${verb('need')} steady water.`);
    }
  }

  // In the ground, raised or potted
  let treeCap = 100;
  if (aTree) {
    // A tree is in the ground for good, so the wrong place rules it out whatever else suits it.
    if (potted) {
      treeCap = 20;
      warnings.push(`${Name} ${verb('get')} too big for a pot.`);
    } else if (bed.kind === 'raised') {
      treeCap = 30;
      warnings.push(`${Name} ${verb('need')} open ground, not a raised bed.`);
    } else {
      // The bed marks the spot, so its size does not matter here, but how close it is to a building does.
      const near = nearestBuilding(bed);
      if (near && near.feet < treeClearance(plant)) {
        treeCap = 45;
        warnings.unshift(near.feet < 3 ? `This spot is right beside the ${near.what}, which is too close.`
          : `This spot is only about ${Math.round(near.feet)} feet from the ${near.what}, which is too close.`);
      }
    }
    warnings.push(treeSizeWarning(plant));
  } else if (potted) {
    if (plant.container === true) {
      score += plant.category === 'shrub' ? 0 : 8;   // a potted shrub can be done, but it is more work
      because(3, `${Name} ${verb('grow')} well in a pot.`);
    } else if (plant.container === false || SPRAWLING.has(plant.id) || plant.category === 'shrub'
      || plant.spacingIn >= 60 || tallest(plant) >= 120) {
      score -= 38;
      warnings.push(`${Name} ${verb('get')} too big for a pot.`);
    }
  } else if (bed.kind === 'raised') {
    if (SPRAWLING.has(plant.id)) {
      score -= 12;
      warnings.push(`${Name} ${verb('need')} a lot of room and can take over a raised bed.`);
    } else if (plant.category === 'shrub') {
      score -= 12;
    } else if (edible || sharp) {
      score += 3;
    }
  }

  // Room for at least one plant (map units are about a foot)
  if (!potted && !aTree && plant.spacingIn > 0 && bed.w > 0 && bed.h > 0 && plant.spacingIn > 12 * Math.max(bed.w, bed.h)) {
    score -= 20;
    warnings.push(`${Name} ${verb('need')} more room than this bed has.`);
  }

  // Front or back: only a nudge
  if (bed.area === 'front') {
    if (ORNAMENTAL.has(plant.category)) score += 3;
    else if (plant.category === 'herb') score += 1;
    else if (edible) score -= 3;
  } else if (bed.area === 'back' && edible) {
    score += 2;
  }

  const others = bedPlants.filter((p) => p && p.id !== plant.id);

  // Thirst: a bed can only be watered one way
  const thirst = { low: 0, medium: 1, high: 2 };
  const clash = others.find((p) => Math.abs(thirst[p.water] - thirst[plant.water]) === 2);
  if (clash) {
    score -= 6;
    warnings.push(plant.water === 'low'
      ? `${Name} ${verb('like')} drier soil than the ${listNames([clash])} in this bed.`
      : `${Name} ${verb('need')} much more water than the ${listNames([clash])} in this bed.`);
  }

  // Neighbours already in the bed. Lists are often one-sided, so look both ways. Much of this is
  // garden tradition, so it only nudges the score.
  const lists = (a, key, b) => Array.isArray(a[key]) && a[key].includes(b.id);
  const foes = unique(others.filter((p) => p !== clash && (lists(plant, 'avoid', p) || lists(p, 'avoid', plant))));
  const friends = unique(others.filter((p) => !foes.includes(p)
    && (lists(plant, 'companions', p) || lists(p, 'companions', plant))));
  if (friends.length) {
    score += Math.min(6, 3 * friends.length);
    because(6, `Grows well beside the ${listNames(friends)} in this bed.`);
  }
  if (foes.length) {
    score -= 8;
    warnings.push(`Many gardeners keep ${name} apart from the ${listNames(foes)} in this bed.`);
  }

  // Mint takes over anywhere it is not contained
  if (plant.id === 'mint' && !potted) {
    score -= 12;
    warnings.push('Mint spreads fast and can take over a bed. It is easier to manage in a pot.');
  }

  // Rosemary dies in a zone 6 winter unless it can come indoors
  if (plant.id === 'rosemary' && !potted) {
    score -= 6;
    warnings.push('Rosemary rarely lives through winter outside here. In a pot, you can bring it indoors.');
  }

  // Crop rotation
  if (plant.family && lastYearFamilies.includes(plant.family)) {
    score -= 12;
    const before = GREW_HERE[plant.family] || 'Plants from the same family';
    warnings.push(`${before} grew here last year. Move them if you can to avoid disease.`);
  }

  // Soil acidity. With a test we can say how it fits; without one it is worth knowing, not a reason to rule a plant out.
  const acidity = phFit(plant, ph);
  if (acidity === 'good') {
    score += 2;
    because(lovesAcid(plant) ? 5 : 1.2, `Your soil pH of ${fmtPh(ph)} suits ${name}.`);
  } else if (acidity !== 'unknown') {
    score -= Math.min(40, 4 + 20 * phGap(plant, ph));
    const line = `Your soil pH of ${fmtPh(ph)} is ${acidity === 'high' ? 'higher' : 'lower'} than ${name} ${verb('like')}.`;
    if (acidity === 'high' && lovesAcid(plant)) warnings.unshift(`${line} Grow ${many ? 'them' : 'it'} in a pot of acidic mix instead.`);
    else warnings.push(line);
  } else if (ACID_LOVERS.has(plant.id)) {
    warnings.push(bagged
      ? `${Name} need acid soil. Fill this ${potted ? 'pot' : 'bed'} with a mix made for acid-loving plants.`
      : `${Name} need acid soil, and Indiana soil usually is not. Test it first and add sulfur if needed.`);
  }
  if (plant.id === 'hydrangea-bigleaf') {
    if (ph == null) warnings.push('Flowers usually turn pink in Indiana soil. For blue ones, add a soil acidifier.');
    else if (ph <= 5.5) because(3, `Flowers should be blue at a soil pH of ${fmtPh(ph)}.`);
    else warnings.push(ph < 6.5 ? 'Flowers may be pink, purple or a mix in your soil.' : 'Flowers will be pink in your soil. For blue ones, grow it in a pot of acidic mix.');
  }

  score = Math.round(Math.max(0, Math.min(light.cap, treeCap, score)));
  reasons.sort((a, b) => b.weight - a.weight);
  return { score, reasons: reasons.map((r) => r.text), warnings };
}

const unique = (list) => [...new Map(list.map((p) => [p.id, p])).values()];

function listNames(plants) {
  const names = plants.slice(0, 2).map((p) => {
    const words = inWords(p);
    return words.name === 'this plant' ? p.name : words.name;
  });
  return names.join(' and ');
}

/** What the scoring needs to know about a bed: what grows there now, and which crop families grew there before. */
export function bedContext(bed, state, { exceptUid = null } = {}) {
  const inBed = ((state && state.myPlants) || []).filter((mp) => mp.bedId === bed.id && mp.uid !== exceptUid);
  const plantsFor = (entries) => entries
    .map((mp) => resolvePlant(mp.plantId, state.customPlants || []))
    .filter(Boolean);
  return {
    soil: effectiveSoil(bed, state),
    bedPlants: plantsFor(inBed.filter((mp) => mp.status !== 'done')),
    lastYearFamilies: [...new Set(plantsFor(inBed.filter((mp) => mp.status === 'done')).map((p) => p.family).filter(Boolean))],
  };
}

/**
 * Best library plants for a bed, leaving out poor matches (under 50) and plants already growing in it.
 * Plants whose light needs are not known are left out. Trees only join the general list for a big bed, two at most.
 * With no category chosen, no single category fills more than a third of the list while others have good matches.
 * @param {{ limit?: number, category?: string|string[]|null, plants?: object[] }} [opts]  plants: for tests
 * @returns {{ plant: object, score: number, reasons: string[], warnings: string[] }[]} best first
 */
export function suggestPlantsForBed(bed, state, { limit = 12, category = null, plants = PLANTS } = {}) {
  const context = bedContext(bed, state);
  const already = new Set(context.bedPlants.map((p) => p.id));
  const wanted = category ? [].concat(category) : null;

  const ranked = mixTies(plants
    .filter((plant) => Array.isArray(plant.sun) && plant.sun.length > 0)
    .filter((plant) => !already.has(plant.id) && (!wanted || wanted.includes(plant.category)))
    .map((plant) => ({ plant, ...scorePlantForBed(plant, bed, context) }))
    .filter((match) => match.score >= 50));
  if (wanted) return limitTrees(ranked, Math.ceil(limit / 2), limit, true);

  const roomy = Math.min(bed.w || 0, bed.h || 0) >= ROOMY_BED;
  const mixed = limitTrees(ranked, roomy ? 2 : 0, ranked.length, false);
  const share = Math.ceil(limit / 3);
  const counts = {};
  const picked = new Set();
  for (const match of mixed) {
    if (picked.size >= limit) break;
    const cat = match.plant.category;
    if ((counts[cat] || 0) >= share) continue;
    counts[cat] = (counts[cat] || 0) + 1;
    picked.add(match);
  }
  for (const match of mixed) {
    if (picked.size >= limit) break;
    picked.add(match);
  }
  return mixed.filter((match) => picked.has(match));
}

/** The first `limit` matches with at most `most` trees; `fill` lets more trees in when there is space left over. */
function limitTrees(matches, most, limit, fill) {
  let trees = 0;
  const keep = new Set();
  for (const m of matches) {
    if (keep.size >= limit) break;
    if (isTree(m.plant)) {
      if (trees >= most) continue;
      trees += 1;
    }
    keep.add(m);
  }
  if (fill) for (const m of matches) if (keep.size < limit) keep.add(m);
  return matches.filter((m) => keep.has(m));
}

/** Sort best first. Equal scores: fewer warnings first, then take turns between categories. */
function mixTies(matches) {
  const seen = {};
  const turn = new Map();
  for (const m of matches) {
    const key = `${m.score}/${m.warnings.length}/${m.plant.category}`;
    seen[key] = (seen[key] || 0) + 1;
    turn.set(m, seen[key]);
  }
  return [...matches].sort((a, b) => b.score - a.score
    || a.warnings.length - b.warnings.length
    || turn.get(a) - turn.get(b));
}

/** Every one of the gardener's beds scored for a plant. @returns [{ bed, score, reasons, warnings }] best first */
export function suggestBedsForPlant(plant, state) {
  return ((state && state.beds) || [])
    .map((bed) => ({ bed, ...scorePlantForBed(plant, bed, bedContext(bed, state)) }))
    .sort((a, b) => b.score - a.score);
}
