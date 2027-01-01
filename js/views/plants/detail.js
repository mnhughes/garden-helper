// #/plants/library/<plantId>: everything about one plant. The same sections appear on her own plants' pages.

import { h, plantIcon } from '../../ui.js';
import { getPlant, resolvePlant } from '../../data/plants.js';
import { clashSentence } from '../../engine/companions.js';
import { effectiveSoil, plantSoilNote } from '../../engine/soil.js';
import {
  LIGHT_LONG, STATUS_LABEL, WATER_LONG, backLink, bedFits, bedLabel, bedName, categoryLabel, fitChip, heightText, joinWords,
  live, monthsText, nextWindows, notFound, section, spacingText, whenText, windowList,
} from './shared.js';
import { openAddSheet } from './forms.js';

export function renderDetail(root, { route, store, navigate }) {
  const id = route.params[1];
  return live(root, store, (state) => {
    const plant = resolvePlant(id, state.customPlants);
    if (!plant) return notFound('#/plants/library', 'Plant library');
    const mine = state.myPlants.filter((p) => p.plantId === id);
    const add = () => openAddSheet({ plant, store, onAdded: () => navigate('#/plants') });
    return [
      backLink('#/plants/library', 'Plant library'),
      hero(plant),
      mine.length ? ownedLine(mine, state) : null,
      plantSections(plant, state),
      whereSection(plant, state),
      h('div', { class: 'plants-sticky' },
        h('button', { class: 'btn btn--primary btn--block', type: 'button', onclick: add },
          mine.length ? 'Add another' : 'Add to my plants')),
    ];
  });
}

export function hero(plant) {
  return h('header', { class: 'plants-hero' },
    h('div', { class: 'plants-hero__bed' }, plantIcon(plant.id, { size: 148, category: plant.category })),
    h('h1', null, plant.name),
    plant.blurb ? h('p', null, plant.blurb) : h('p', { class: 'muted' }, categoryLabel(plant.category)));
}

function ownedLine(mine, state) {
  return h('div', { class: 'notice notice--good plants-owned' }, h('div', null,
    h('p', null, 'This plant is on your list.'),
    mine.map((p) => h('a', { class: 'plants-owned__link', href: `#/plants/mine/${p.uid}` },
      `${STATUS_LABEL[p.status] || STATUS_LABEL.planned}, ${bedName(state, p.bedId) || 'no bed chosen yet'}`))));
}

/**
 * All the "about this plant" sections. Any with nothing to say are left out.
 * lookingAfter: a section to show in place of the plain list of care jobs.
 */
export function plantSections(plant, state, { status, lookingAfter, bedId = null } = {}) {
  return [
    glance(plant),
    whenToPlant(plant, state.settings, status),
    soil(plant, state, bedId),
    lookingAfter === undefined ? care(plant, state.settings) : lookingAfter,
    pests(plant),
    neighbors('Good neighbors', 'These grow well beside it.', plant.companions),
    neighbors('Keep apart from', 'Give these a different bed if you can.', plant.avoid, hasAlready(plant.avoid, state)),
    plant.tips && plant.tips.length
      ? section('Tips', h('ul', { class: 'plants-tips' }, plant.tips.map((t) => h('li', null, t))))
      : null,
  ].filter(Boolean);
}

// ---------- Sections ----------

const FROST_TEXT = {
  tender: 'Frost kills it. Wait for warm nights',
  'half-hardy': 'Takes a light frost',
  hardy: 'Takes frost without trouble',
};

const DRAINAGE_TEXT = {
  well: 'Needs soil that drains well',
  average: 'Fine in ordinary garden soil',
  'wet-ok': 'Does not mind wet soil',
};

function glance(plant) {
  const rows = [
    ['Light', plant.sun && plant.sun.length && lightText(plant.sun)],
    ['Water', WATER_LONG[plant.water]],
    ['Spacing', plant.spacingIn && spacingText(plant)],
    ['Height', plant.heightIn && heightText(plant.heightIn)],
    ['Soil', plant.custom && DRAINAGE_TEXT[plant.drainage]],
    ['Cold', FROST_TEXT[plant.frost]],
    ['Lasts', { annual: 'One season. Plant it again each year', biennial: 'Two years', perennial: 'Comes back every year' }[plant.lifecycle]],
    ['Pots', plant.container == null ? null : plant.container ? 'Grows well in a pot' : 'Better in the ground'],
    ['Deer and rabbits', animalText(plant)],
    ['Bees and butterflies', plant.pollinators ? 'They love it' : null],
    ['Native', plant.native ? 'Grows wild in Indiana' : null],
  ].filter(([, value]) => value);
  if (!rows.length) return null;
  return section('At a glance', h('dl', { class: 'card plants-facts' },
    rows.map(([label, value]) => h('div', { class: 'plants-facts__row' }, h('dt', null, label), h('dd', null, value)))));
}

function lightText(sun) {
  if (sun.length === 1) return LIGHT_LONG[sun[0]];
  const words = { full: 'full sun', part: 'part sun', shade: 'shade' };
  return `Best in ${words[sun[0]]}. Also grows in ${joinWords(sun.slice(1).map((s) => words[s]), 'or')}`;
}

function animalText({ deerResistant, rabbitResistant }) {
  if (deerResistant == null && rabbitResistant == null) return null;
  if (deerResistant && rabbitResistant) return 'Both usually leave it alone';
  if (deerResistant) return 'Deer usually leave it alone. Rabbits may nibble';
  if (rabbitResistant) return 'Rabbits usually leave it alone. Deer may nibble';
  return 'Both may nibble it';
}

function whenToPlant(plant, settings, status) {
  if (!plant.timing) return null;
  const next = nextWindows(plant, settings, status);
  const { bloomMonths, daysToHarvest } = plant.timing;
  const extra = [
    bloomMonths && bloomMonths.length ? ['Blooms', monthsText(bloomMonths)] : null,
    daysToHarvest ? ['Ready to pick', `${joinWords([...new Set(daysToHarvest)], 'to')} days after planting`] : null,
  ].filter(Boolean);
  if (!next && !extra.length) return null;
  return section('When to plant here',
    next ? h('p', { class: 'muted' }, `Dates for Terre Haute in ${next.year}.`) : null,
    next ? windowList(next.windows) : null,
    extra.length ? h('dl', { class: 'plants-facts plants-facts--plain' },
      extra.map(([label, value]) => h('div', { class: 'plants-facts__row' }, h('dt', null, label), h('dd', null, value)))) : null);
}

/** A line comparing the plant with her soil test: the bed's own test if it is in a bed, otherwise the yard's. */
function soilNote(plant, state, bedId) {
  const bed = bedId ? state.beds.find((b) => b.id === bedId) || null : null;
  const note = plantSoilNote(plant, effectiveSoil(bed, state).test);
  if (!note) return null;
  return h('div', { class: 'notice' }, h('div', null,
    h('h3', null, bed ? `Your soil test and ${bed.name || 'this bed'}` : 'Your soil test'),
    h('p', null, note, ' ', h('a', { href: '#/yard/soil' }, 'See your soil results.'))));
}

function soil(plant, state, bedId) {
  const s = plant.soil;
  const note = state ? soilNote(plant, state, bedId) : null;
  if (!s) return note ? section('Getting the soil ready', note) : null;
  return section('Getting the soil ready',
    note,
    s.likes ? h('p', null, s.likes) : null,
    s.ph ? h('p', null, h('span', { class: 'chip chip--soil' }, `Soil pH ${s.ph[0]} to ${s.ph[1]}`)) : null,
    s.prep && s.prep.length ? h('ol', { class: 'plants-steps' }, s.prep.map((step) => h('li', null, h('span', null, step)))) : null);
}

function care({ care: jobs }, settings) {
  if (!jobs || !jobs.length) return null;
  return section('Looking after it', h('ul', { class: 'card plants-jobs' }, jobs.map((job) => h('li', null,
    h('h3', null, job.title),
    h('p', { class: 'plants-jobs__when' }, whenText(job.when, settings)),
    job.detail ? h('p', null, job.detail) : null))));
}

function pests({ pests: list }) {
  if (!list || !list.length) return null;
  return section('Pests and problems', h('ul', { class: 'card plants-jobs' }, list.map((pest) => h('li', null,
    h('h3', null, pest.name),
    pest.months && pest.months.length ? h('p', { class: 'plants-jobs__when' }, `Most likely ${monthsText(pest.months)}`) : null,
    pest.signs ? h('p', null, h('strong', null, 'Signs: '), pest.signs) : null,
    pest.action ? h('p', null, h('strong', null, 'What to do: '), pest.action) : null))));
}

/** Where the plants to keep apart from are in her own garden: "You have potato in Front bed." */
function hasAlready(ids, state) {
  return state.myPlants.filter((p) => (ids || []).includes(p.plantId) && p.status !== 'done').map((p) => {
    const name = midName(getPlant(p.plantId));
    const bed = bedName(state, p.bedId);
    return bed ? `You have ${name} in ${bed}.` : `You have ${name} on your list, with no bed chosen yet.`;
  }).filter((line, i, all) => all.indexOf(line) === i);
}

const midName = (plant) => plant.plural || plant.name.toLowerCase();

function neighbors(title, intro, ids, notes = []) {
  const plants = (ids || []).map(getPlant).filter(Boolean);
  if (!plants.length) return null;
  return section(title,
    h('p', { class: 'muted' }, intro),
    notes.map((line) => h('p', { class: 'plants-have' }, h('strong', null, line))),
    h('div', { class: 'plants-neighbors' }, plants.map((p) => h('a', {
      class: 'plants-neighbor', href: `#/plants/library/${p.id}`,
    }, plantIcon(p.id, { size: 44, category: p.category }), h('span', null, p.name)))));
}

const whereBox = (...children) => h('section', { class: 'section' },
  h('h2', { id: 'plants-where', tabindex: '-1' }, 'Where should it go?'), children);

/** The best beds for a plant. With `pick` ({ uid, bedId, onPick }) she can put one of her plants there from here. */
export function whereSection(plant, state, pick) {
  if (!state.beds.length) {
    return whereBox(
      h('p', null, 'Add your beds on the yard map and this page will suggest the best spot.'),
      h('a', { class: 'btn', href: '#/yard' }, 'Add beds to the map'));
  }
  const top = bedFits(plant, state, pick && pick.uid).slice(0, 3);
  return whereBox(h('div', { class: 'plants-list' }, top.map(({ bed, fit, note, clashes }) => {
    const inside = [
      h('div', { class: 'row row--between row--wrap' }, h('h3', null, bedLabel(bed)), fitChip(fit)),
      clashes.length ? h('p', null, clashSentence(plant.name, clashes)) : null,
      note ? h('p', null, note) : null,
    ];
    if (!pick) return h('a', { class: 'card card--link plants-spot', href: `#/yard/bed/${bed.id}` }, inside);
    return h('div', { class: 'card plants-spot' }, inside, bed.id === pick.bedId
      ? h('p', { class: 'muted' }, 'This is the spot you chose.')
      : h('button', { class: 'btn', type: 'button', onclick: () => pick.onPick(bed) }, 'Put it here'));
  })));
}
