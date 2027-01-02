// The cards on the Up next screen: the big "next job" card, job rows, countdown rows and one card per bed.
// Each function returns an element. What the buttons do comes in as `actions` and `sheets`.

import { h, plantIcon, checkSvg, fmtDate, toISO } from '../../ui.js';
import { countdown } from '../../engine/schedule.js';
import { eachPlantInBed } from '../../bed-plants.js';
import { joinWords, midSentence, whereText } from './words.js';
import { CLOCK, ring, ringFill, taskIcon } from './pictures.js';
import { groupJobs } from './groups.js';

/** At most `limit` of a bed's plants, with every kind shown before any kind is repeated, and kinds kept together. */
function sample(plants, limit) {
  const kinds = [...new Set(plants.map((p) => p.id))].slice(0, limit);
  const shown = new Set(kinds.map((id) => plants.findIndex((p) => p.id === id)));
  for (let i = 0; i < plants.length && shown.size < limit; i += 1) shown.add(i);
  return plants.filter((_, i) => shown.has(i));
}

/** Plant pictures at the top of a bed's card before "+3". */
const BED_ICONS = 6;

/**
 * @param {{ actions: { setDone, setManyDone, tap }, sheets: { openTask, openGroup }, redraw: () => void }} deps
 *        tap(button, fn) runs fn for a tick, with the small pop
 */
export function createCards({ actions, sheets, redraw }) {
  const kept = new Map();      // pictures already loaded, so a redraw does not make them blink
  const openBeds = new Set();  // bed cards showing all their ready jobs

  function picture(slot, make) {
    if (!kept.has(slot)) kept.set(slot, make());
    return kept.get(slot);
  }

  const keyOf = (job) => (job.group ? job.key : job.task.key);
  const titleOf = (job) => (job.group ? job.title : job.task.title);
  const typeTask = (job) => (job.group ? { type: job.type } : job.task);
  const tone = (job) => (job.late ? 'late' : 'ready');

  function jobRing(slot, job, state, size) {
    const px = { big: 84, small: 36 }[size] || 46;
    return ring(picture(`${slot}:${keyOf(job)}`, () => taskIcon(typeTask(job), state, px)), { tone: tone(job), size });
  }

  function pill(job) {
    return h('span', { class: `week-pill${job.late ? ' week-pill--late' : ''}` }, h('span', { html: CLOCK }),
      job.late ? `${job.late} ${job.late === 1 ? 'day' : 'days'} late` : 'Ready now');
  }

  const doByText = (job, day) => job.doBy && (toISO(job.doBy) === toISO(day) ? 'Best done today' : `Best done by ${fmtDate(job.doBy)}`);

  /** The title is the button; it is stretched over the whole card, and the check button sits above it. */
  function openButton(job) {
    return h('button', {
      class: 'week-open', type: 'button', onclick: () => (job.group ? sheets.openGroup(job) : sheets.openTask(job.task)),
    }, titleOf(job));
  }

  function finish(job, button, place) {
    actions.tap(button, () => (job.group ? actions.setManyDone(job.members, true, { place }) : actions.setDone(job.task, true, { place })));
  }

  function checkButton(job, place) {
    return h('button', {
      class: 'check week-check', type: 'button', 'aria-pressed': 'false',
      'aria-label': `${job.group ? 'Mark all done' : 'Mark done'}: ${titleOf(job)}`,
      onclick: (e) => finish(job, e.currentTarget, place),
    }, checkSvg());
  }

  // ---------- By plant ----------

  function hero(job, state, day) {
    const text = [job.group ? job.plantsText : whereText(job.task, state), doByText(job, day)].filter(Boolean).map((s) => `${s}.`).join(' ');
    return h('div', { class: `week-hero${job.late ? ' week-hero--late' : ''}` },
      jobRing('hero', job, state, 'big'),
      h('h3', null, openButton(job)),
      h('p', null, text),
      pill(job),
      h('p', { class: 'week-hero__more', 'aria-hidden': 'true' }, job.group ? 'See each one' : 'How to do it'),
      h('button', { class: 'btn btn--primary week-check', type: 'button', onclick: (e) => finish(job, e.currentTarget) },
        'I did it', h('span', { class: 'visually-hidden' }, `: ${titleOf(job)}`)));
  }

  /** Nothing is open. `first` is the first job still to come, or undefined. */
  function caughtUp(first, allDone, state, day) {
    const count = first && countdown(day, first.at);
    const art = allDone || !first
      ? ring(picture('hero:sprout', () => plantIcon('_sprout', { size: 84 })), { size: 'big' })
      : ring(picture(`hero:${first.task.key}`, () => taskIcon(first.task, state, 84)), { size: 'big', fill: ringFill(count.days) });
    return h('div', { class: 'week-hero week-hero--calm' },
      art,
      h('h3', null, allDone ? 'All done for this week' : 'All caught up'),
      first
        ? h('p', { class: 'week-hero__next' }, h('button', { class: 'week-open', type: 'button', onclick: () => openComing(first) },
          'Next: ', h('b', null, first.task.title), `, ${count.text}`))
        : h('p', { class: 'week-hero__next' }, 'Nothing is waiting for you.'));
  }

  function readyRow(job, state, day, { place, flat = false } = {}) {
    const where = job.group ? job.plantsText : !place && whereText(job.task, state);
    const text = [where, doByText(job, day)].filter(Boolean);
    return h('li', { class: `week-job${flat ? ' week-job--flat' : ''}` },
      jobRing(place ? `bed:${place}` : 'row', job, state, flat ? 'small' : undefined),
      h('div', { class: 'week-job__body' },
        h('h3', null, openButton(job)),
        text.length > 0 && h('p', null, text.join('. ')),
        pill(job)),
      checkButton(job, place));
  }

  const openComing = ({ task, at, snoozed }) => sheets.openTask(task, { upcoming: true, backOn: snoozed ? at : null });
  const startText = ({ at, snoozed }) => `${snoozed ? 'Back on your list' : 'Starts'} ${fmtDate(at)}`;

  function comingRow(item, state, day) {
    const count = countdown(day, item.at);
    const where = whereText(item.task, state);
    return h('li', null, h('button', {
      class: 'week-job week-job--soon', type: 'button', onclick: () => openComing(item),
      'aria-label': `${item.task.title}, ${count.text}. ${where}. ${startText(item)}`,
    },
      ring(picture(`soon:${item.task.key}`, () => taskIcon(item.task, state, 36)), { fill: ringFill(count.days), size: 'small' }),
      h('span', { class: 'week-job__body' },
        h('span', { class: 'week-job__title' }, item.task.title),
        h('span', { class: 'week-job__text' }, where),
        h('span', { class: 'week-job__text' }, startText(item))),
      h('span', { class: 'week-count' }, h('b', null, count.n ? String(count.n) : 'Now'), count.unit && h('span', null, count.unit))));
  }

  function doneRow(job, state) {
    const tasks = job.group ? job.members : [job.task];
    return h('li', { class: 'week-job week-job--done' },
      ring(picture(`done:${keyOf(job)}`, () => taskIcon(typeTask(job), state, 36)), { size: 'small' }),
      h('div', { class: 'week-job__body' },
        h('h3', null, openButton(job)),
        h('p', null, job.group ? job.detail : whereText(job.task, state))),
      h('button', {
        class: 'check week-check', type: 'button', 'aria-pressed': 'true', 'aria-label': `Mark ${job.group ? 'all ' : ''}done: ${titleOf(job)}`,
        onclick: () => (job.group ? actions.setManyDone(tasks, false) : actions.setDone(job.task, false)),
      }, checkSvg()));
  }

  // ---------- By bed ----------

  function bedCard(card, state, day) {
    const place = card.bed ? card.bed.id : card.kind;
    const name = card.bed ? card.bed.name : card.kind === 'none' ? 'Not in a bed yet' : 'Around the yard';
    const headId = `week-place-${place}`;
    const ready = groupJobs(card.ready, state, { inBed: Boolean(card.bed) });
    const [first, ...rest] = ready;
    // Once she has done something here this week, and nothing else is open, the card says so and rests.
    const resting = !first && (card.doneCount > 0 || !card.coming.length);
    const [next, after] = first || resting ? [null, card.coming[0]] : card.coming;
    const open = openBeds.has(place) && rest.length > 0;

    return h('section', { class: 'week-bed', 'aria-labelledby': headId },
      h('div', { class: 'week-bed__head' },
        h('h3', { id: headId, tabindex: card.bed ? null : '-1' },
          card.bed ? h('a', { href: `#/yard/bed/${card.bed.id}` }, name) : name),
        card.bed && card.bed.status === 'planned' && h('span', { class: 'chip week-planned' }, 'Planned'),
        bedPlants(card, state, place)),
      first && bedJob(first, state, day, place),
      next && bedComing(next, state, day, place),
      resting && h('p', { class: 'week-bed__calm' }, checkSvg(), card.doneCount || card.coming.length ? 'All caught up here' : 'Nothing to do here'),
      rest.length > 0 && h('button', {
        class: 'btn btn--quiet week-toggle', type: 'button', 'aria-expanded': String(open), dataset: { place },
        onclick: () => {
          if (open) openBeds.delete(place); else openBeds.add(place);
          redraw();
          const again = [...document.querySelectorAll('.week-bed .week-toggle')].find((b) => b.dataset.place === place);
          if (again) again.focus({ preventScroll: true });
        },
      }, open ? 'Show fewer' : `and ${rest.length} more ready`),
      open && h('ul', { class: 'week-bed__rest' }, rest.map((job) => readyRow(job, state, day, { place, flat: true }))),
      after && h('button', { class: 'week-bed__then', type: 'button', onclick: () => openComing(after) },
        h('span', null, resting ? 'Next: ' : 'Then ', h('b', null, midSentence(after.task)), ' ', h('span', { class: 'week-nowrap' }, countdown(day, after.at).text))));
  }

  function bedPlants(card, state, place) {
    if (card.kind === 'yard') return null;
    // A plant whose bed was removed counts as having none, so hand the helper the plants that belong on this card.
    const plants = eachPlantInBed({ ...state, myPlants: card.plants.map((p) => ({ ...p, bedId: place })) }, place);
    if (!plants.length) return null;
    const names = joinWords([...new Set(plants.map((p) => p.name))]);
    const more = plants.length - BED_ICONS;
    return h('span', { class: 'week-bed__plants', role: 'img', 'aria-label': names },
      sample(plants, BED_ICONS).map((plant, i) => picture(`head:${place}:${i}:${plant.id}`, () => plantIcon(plant.id, { size: 28, category: plant.category }))),
      more > 0 && h('span', null, `+${more}`));
  }

  function bedJob(job, state, day, place) {
    const text = job.group ? job.plantsText : doByText(job, day) || job.task.detail;
    return h('div', { class: 'week-bed__next' },
      jobRing(`bed:${place}`, job, state),
      h('div', { class: 'week-job__body' },
        h('h4', null, openButton(job)),
        text && h('p', { class: 'week-clamp' }, text),
        pill(job)),
      checkButton(job, place));
  }

  function bedComing(item, state, day, place) {
    const count = countdown(day, item.at);
    return h('div', { class: 'week-bed__next' },
      ring(picture(`bed:${place}:${item.task.key}`, () => taskIcon(item.task, state, 46)), { fill: ringFill(count.days) }),
      h('div', { class: 'week-job__body' },
        h('h4', null, h('button', { class: 'week-open', type: 'button', onclick: () => openComing(item) }, item.task.title)),
        h('p', null, startText(item)),
        h('span', { class: 'week-pill week-pill--soon' }, h('span', { html: CLOCK }), count.text.charAt(0).toUpperCase() + count.text.slice(1))));
  }

  return { hero, caughtUp, readyRow, comingRow, doneRow, bedCard };
}
