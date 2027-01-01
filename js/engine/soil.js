// What a soil test says, in plain words, and what it means for her beds and plants.
// Pure functions: no DOM and no saved-data access, so Node can test them.
//
// A test is { ph, texture, drainageTest, organic, phosphorus, potassium, source, testedOn, notes }. Every field can
// be null, because she may only know one thing. state.soilTest is for the whole yard; bed.soilTest is for one bed.

import { capital, inWords } from './plant-words.js';

const CHOICES = {
  texture: ['clay', 'clay-loam', 'loam', 'sandy-loam', 'sand'],
  drainageTest: ['fast', 'good', 'slow'],
  organic: ['low', 'medium', 'high'],
  phosphorus: ['low', 'ok', 'high'],
  potassium: ['low', 'ok', 'high'],
  source: ['home', 'lab'],
};
const RESULTS = ['ph', 'texture', 'drainageTest', 'organic', 'phosphorus', 'potassium'];
const PH_TOLERANCE = 0.3;      // home kits and real gardens are not exact
const RETEST_YEARS = 3;

/** A number she could really have measured, to one decimal place, or null. */
export function cleanPh(value) {
  const ph = value === '' || value == null ? NaN : Number(value);
  return ph >= 4 && ph <= 9 ? Math.round(ph * 10) / 10 : null;
}

/** A full test with only sensible values, whatever was saved. */
export function cleanTest(test) {
  const from = test && typeof test === 'object' ? test : {};
  const clean = { ph: cleanPh(from.ph) };
  for (const [key, allowed] of Object.entries(CHOICES)) clean[key] = allowed.includes(from[key]) ? from[key] : null;
  clean.testedOn = /^\d{4}-\d{2}-\d{2}$/.test(from.testedOn || '') ? from.testedOn : null;
  clean.notes = typeof from.notes === 'string' ? from.notes : '';
  return clean;
}

/** Does it say anything about the soil (not just a date or a note)? */
export function hasResults(test) {
  const t = cleanTest(test);
  return RESULTS.some((key) => t[key] != null);
}

/** What to save: null when every answer is still blank. */
export function testToSave(test) {
  const t = cleanTest(test);
  return hasResults(t) || t.source || t.testedOn || t.notes.trim() ? t : null;
}

const textureToSoil = (texture) => ({
  clay: 'clay', 'clay-loam': 'clay', loam: 'loam', 'sandy-loam': 'sandy', sand: 'sandy',
}[texture] || null);
const testToDrainage = (drainageTest) => ({ fast: 'well', good: 'average', slow: 'wet' }[drainageTest] || null);

/** Is this bed filled with bought mix, so the yard's soil does not come into it? */
const isBagged = (bed) => Boolean(bed) && (bed.kind === 'container'
  || (bed.kind === 'raised' && !['clay', 'sandy'].includes(bed.soil)));

/**
 * What is known about the soil in one bed: its own test where it has one, filled in from the whole-yard test.
 * @param {object|null} bed  null for the yard in general
 * @returns {{ test: object|null, soil: string, drainage: string, note: string|null }}
 *   test: the merged results that apply here, or null · soil, drainage: in the same words as bed.soil and bed.drainage
 *   note: a sentence to show when the yard's test was left out
 */
export function effectiveSoil(bed, state) {
  const own = bed && hasResults(bed.soilTest) ? cleanTest(bed.soilTest) : null;
  const yard = state && hasResults(state.soilTest) ? cleanTest(state.soilTest) : null;
  const bagged = isBagged(bed);
  const usable = bagged ? null : yard;

  let test = own || usable;
  if (own && usable) {
    test = { ...own };
    for (const key of RESULTS) if (test[key] == null) test[key] = usable[key];
  }

  // What she measured in this bed comes first, then what she told us about it, then the yard's test.
  // A bed with no soil type chosen has usually been left at "average" drainage too.
  let soil = (bed && bed.soil) || 'unknown';
  let drainage = (bed && bed.drainage) || 'average';
  if (usable && soil === 'unknown') {
    soil = textureToSoil(usable.texture) || soil;
    if (drainage === 'average') drainage = testToDrainage(usable.drainageTest) || drainage;
  }
  if (own) {
    soil = textureToSoil(own.texture) || soil;
    drainage = testToDrainage(own.drainageTest) || drainage;
  }

  const note = bagged && yard && !own
    ? `${bed.kind === 'container' ? 'Pots use' : 'This raised bed uses'} bagged mix, so your yard soil test does not apply here.` : null;
  return { test, soil, drainage, note };
}

// ---------- pH and plants ----------

/** The plant's preferred pH range as [min, max], or null. */
function phRange(plant) {
  const range = plant && plant.soil && plant.soil.ph;
  return Array.isArray(range) && range.length === 2 && range.every(Number.isFinite) ? range : null;
}

/** How a soil's pH suits a plant. 'low' = the soil is too acidic, 'high' = too alkaline. @returns 'good'|'low'|'high'|'unknown' */
export function phFit(plant, ph) {
  const range = phRange(plant);
  const value = cleanPh(ph);
  if (!range || value == null) return 'unknown';
  // Rounded, so 7.3 against a top of 7.0 does not fail on a stray 0.0000001.
  if (Math.round((range[0] - value) * 10) / 10 > PH_TOLERANCE) return 'low';
  if (Math.round((value - range[1]) * 10) / 10 > PH_TOLERANCE) return 'high';
  return 'good';
}

/** How far outside the plant's range the soil is, past the tolerance, in pH points. */
export function phGap(plant, ph) {
  const fit = phFit(plant, ph);
  if (fit === 'low') return phRange(plant)[0] - ph - PH_TOLERANCE;
  if (fit === 'high') return ph - phRange(plant)[1] - PH_TOLERANCE;
  return 0;
}

/** Plants that need truly acidic soil, such as blueberries and azaleas. */
export function lovesAcid(plant) {
  const range = phRange(plant);
  return Boolean(range) && range[1] <= 6;
}

export const fmtPh = (ph) => Number(ph).toFixed(1);

/**
 * One sentence about a plant and her soil, or null when they suit each other or nothing is known.
 * Pass the test that applies where it grows: plantSoilNote(plant, effectiveSoil(bed, state).test).
 */
export function plantSoilNote(plant, test) {
  if (!plant || !hasResults(test)) return null;
  const { ph, drainageTest } = cleanTest(test);
  const { name, many } = inWords(plant);
  const Name = capital(name);
  const verb = (base) => (many ? base : `${base}s`);
  const fit = phFit(plant, ph);

  if (fit === 'low' || fit === 'high') {
    const [low, high] = phRange(plant);
    const range = `${fmtPh(low)} to ${fmtPh(high)}`;
    const wants = lovesAcid(plant) ? `${Name} ${verb('need')} acidic soil, pH ${range}.` : `${Name} ${verb('like')} a pH of ${range}.`;
    const yours = `${wants} Yours tested ${fmtPh(ph)}, so`;
    if (fit === 'low') return `${yours} ask your soil lab whether to add lime.`;
    if (lovesAcid(plant)) return `${yours} grow ${many ? 'them' : 'it'} in a large pot of acidic mix or a bed you have acidified well ahead.`;
    if (plant.category === 'tree') return `${yours} the leaves may turn yellow, and another tree may be a better choice.`;
    if (plant.id === 'potato') return `${yours} scab, which makes rough patches on the skins, is more likely.`;
    return `${yours} watch for yellow leaves with green veins, and do not add lime.`;
  }
  if (drainageTest === 'slow' && plant.drainage === 'well') {
    return `${Name} ${verb('need')} soil that drains well, and yours drains slowly, so plant in a raised bed or on a low mound.`;
  }
  return null;
}

// ---------- Advice ----------

/** Whole years since a test, or null. */
function yearsSince(testedOn, today) {
  if (!testedOn) return null;
  const [y, m, d] = testedOn.split('-').map(Number);
  const before = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  return today.getFullYear() - y - (before ? 1 : 0);
}

function phAdvice({ ph, source }) {
  const shown = fmtPh(ph);
  const lab = source === 'home' ? ' A home kit is only a rough guide, so have a lab check before you add anything.' : '';
  if (ph < 6) {
    return {
      id: 'ph-low',
      title: ph < 5.5 ? `Your soil is acidic (pH ${shown})` : `Your soil is slightly acidic (pH ${shown})`,
      detail: `Blueberries and azaleas like this, but most vegetables and flowers prefer 6.0 to 7.0. Lime raises the pH. Use the amount on your lab report or the product label, and fall is the best time to spread it.${lab}`,
    };
  }
  if (ph <= 7) {
    return {
      id: 'ph-good',
      title: `Your pH is right for most plants (${shown})`,
      detail: 'Leave it as it is. You do not need lime or sulfur. Only plants that want very acidic soil, such as blueberries and azaleas, need a pot or bed of their own.',
    };
  }
  return {
    id: 'ph-high',
    title: ph <= 7.5 ? `Your soil is slightly alkaline (pH ${shown})` : `Your soil is alkaline (pH ${shown})`,
    detail: `${ph <= 7.5 ? 'Most vegetables and flowers still do well.' : 'Some plants may get yellow leaves with green veins, because they cannot take up iron.'} Do not add lime or wood ash, which push the pH higher. Sulfur lowers it, but it takes months and often does little in clay like ours, so grow blueberries and azaleas in pots or raised beds of acidic mix.${lab}`,
  };
}

function textureAdvice(texture, richStuff) {
  const clay = `Dig only when a handful crumbles, because working wet clay makes it set hard. Mix in ${richStuff} to loosen it, and never sand.`;
  return {
    clay: { id: 'texture-clay', title: 'You have clay soil', detail: `It holds water and plant food well but packs down easily. ${clay}` },
    'clay-loam': { id: 'texture-clay', title: 'You have clay loam', detail: `It is good growing soil with a fair amount of clay in it. ${clay}` },
    loam: { id: 'texture-loam', title: 'You have loam', detail: 'This is the easiest soil to garden in. Keep it covered with mulch and it will stay that way.' },
    'sandy-loam': { id: 'texture-sand', title: 'You have sandy loam', detail: `It warms up early and is easy to dig, but dries out sooner. Mix in ${richStuff} each year, and water and feed a little more often.` },
    sand: { id: 'texture-sand', title: 'You have sandy soil', detail: `Water and plant food wash through quickly. Mix in ${richStuff} each year, mulch well, and water and feed smaller amounts more often.` },
  }[texture];
}

/**
 * What a test means for the garden, most useful first.
 * @param {object|null} test  for a bed, pass effectiveSoil(bed, state).test
 * @param {{ bed?: object|null, today?: Date }} [opts]
 * @returns {{ id: string, title: string, detail: string }[]}
 */
export function soilAdvice(test, { bed = null, today = new Date() } = {}) {
  const t = cleanTest(test);
  const potted = Boolean(bed) && bed.kind === 'container';
  const raised = Boolean(bed) && bed.kind === 'raised';
  const items = [];

  if (potted) {
    items.push({
      id: 'bagged', title: 'Pots use bagged mix',
      detail: 'Your yard soil does not matter here. Fill pots with fresh potting mix, and choose a mix made for acid-loving plants if you grow blueberries or azaleas.',
    });
  }
  if (t.ph != null) items.push(phAdvice(t));
  const tooRich = t.phosphorus === 'high';
  const richStuff = tooRich ? 'shredded leaves' : 'compost';

  if (!potted) {
    if (t.drainageTest === 'slow') {
      items.push({
        id: 'drainage-slow', title: 'Water drains slowly',
        detail: raised
          ? 'Loosen the ground under the bed with a fork or make the bed deeper, so roots do not sit in water.'
          : 'Roots rot when they sit in water. Use a raised bed or a low mound, or choose plants that accept wet feet.',
      });
    } else if (t.drainageTest === 'fast') {
      items.push({
        id: 'drainage-fast', title: 'Water drains fast',
        detail: 'Plants that like dry feet, such as lavender and sage, will be happy. Water everything else more often in summer, and mulch to hold the moisture in.',
      });
    } else if (t.drainageTest === 'good') {
      items.push({ id: 'drainage-good', title: 'Your drainage is good', detail: 'Water soaks in at a rate that suits most plants, so you do not need to change anything.' });
    }
    if (t.texture) items.push(textureAdvice(t.texture, richStuff));
  }

  if (t.organic === 'low') {
    items.push({
      id: 'organic-low', title: 'Your soil is low in organic matter',
      detail: tooRich
        ? 'Add shredded leaves each year and keep the soil mulched. Go easy on compost and manure, because your phosphorus is already high.'
        : 'Add 2 to 3 inches of compost each year and keep the soil mulched. This helps more than any fertilizer.',
    });
  } else if (t.organic === 'medium') {
    items.push({
      id: 'organic-ok', title: 'Your organic matter is about right',
      detail: tooRich ? 'A yearly mulch of shredded leaves will keep it there.' : 'About an inch of compost a year, or a mulch of shredded leaves, will keep it there.',
    });
  } else if (t.organic === 'high') {
    items.push({ id: 'organic-high', title: 'Your soil is rich in organic matter', detail: 'You do not need to add much. A light mulch is enough.' });
  }

  const label = 'Follow the amount on your lab report or the product label.';
  if (t.phosphorus === 'high') {
    items.push({
      id: 'phosphorus-high', title: 'Skip the phosphorus',
      detail: 'This is common in beds that have been gardened for years. Choose a fertilizer with a low or zero middle number, and go easy on manure and compost, which add more.',
    });
  } else if (t.phosphorus === 'low') {
    items.push({ id: 'phosphorus-low', title: 'Your phosphorus is low', detail: `Phosphorus is the middle number on a fertilizer bag, and it helps roots and flowers. ${label}` });
  }
  if (t.potassium === 'high') {
    items.push({ id: 'potassium-high', title: 'Skip the potassium', detail: 'You have plenty. Choose a fertilizer with a low last number, and do not add wood ash.' });
  } else if (t.potassium === 'low') {
    items.push({ id: 'potassium-low', title: 'Your potassium is low', detail: `Potassium is the last number on a fertilizer bag, and it helps plants through dry spells and cold. ${label}` });
  }
  if (t.phosphorus === 'ok' && t.potassium === 'ok') {
    items.push({ id: 'feeding-ok', title: 'Phosphorus and potassium are about right', detail: 'You do not need to add more of either one just now.' });
  }

  const years = yearsSince(t.testedOn, today);
  if (hasResults(t) && years != null && years >= RETEST_YEARS) {
    items.push({
      id: 'retest', title: 'It may be time for a new test',
      detail: `This one is ${years} years old. Soil changes as you garden, so test again every 3 years or so.`,
    });
  }
  return items;
}

const TEXTURE_WORDS = { clay: 'clay', 'clay-loam': 'clay loam', loam: 'loam', 'sandy-loam': 'sandy loam', sand: 'sand' };
const DRAINAGE_WORDS = { fast: 'drains fast', good: 'drains well', slow: 'drains slowly' };
const amount = (level) => (level === 'ok' ? 'about right' : level);

/** "pH 7.2, clay, drains slowly. Tested May 2027." or null when there is nothing to say. */
export function soilSummary(test) {
  if (!hasResults(test)) return null;
  const t = cleanTest(test);
  const text = [
    t.ph != null && `pH ${fmtPh(t.ph)}`,
    TEXTURE_WORDS[t.texture],
    DRAINAGE_WORDS[t.drainageTest],
    t.organic && `${t.organic} organic matter`,
    t.phosphorus && `phosphorus ${amount(t.phosphorus)}`,
    t.potassium && `potassium ${amount(t.potassium)}`,
  ].filter(Boolean).slice(0, 3).join(', ');
  const line = text.startsWith('pH') ? text : capital(text);
  if (!t.testedOn) return `${line}.`;
  const [y, m] = t.testedOn.split('-').map(Number);
  return `${line}. Tested ${new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}.`;
}
