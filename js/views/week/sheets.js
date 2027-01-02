// The panels that open from the Up next screen: one job in full, and the jobs inside a group.

import { h, mount, checkSvg, fmtDate, openSheet } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { bedName, plural, shoppingGuess, whenText } from './words.js';
import { taskIcon } from './pictures.js';

/**
 * @param {{ store, actions: { setDone, setManyDone, snooze, tickInGroup }, addShopping: (text: string) => boolean, onClosed: () => void }} deps
 */
export function createSheets({ store, actions, addShopping, onClosed }) {
  let sheet = null;
  const onClose = () => { sheet = null; onClosed(); };
  return { openTask, openGroup, close: () => { if (sheet) sheet.close(); } };

  /** @param {{ upcoming?: boolean, backOn?: Date }} [opts]  upcoming: not open yet, so she can only say it is done already */
  function openTask(task, { upcoming = false, backOn = null } = {}) {
    const state = store.getState();
    const isDone = Boolean(state.tasks.done[task.key]);
    const bed = bedName(task, state);
    const plant = task.plantId ? resolvePlant(task.plantId, state.customPlants) : null;

    const button = (label, modifier, fn) => h('button', { class: `btn ${modifier}`, type: 'button', onclick: () => { sheet.close(); fn(); } }, label);
    const footer = [];
    if (isDone) footer.push(button('Mark not done', '', () => actions.setDone(task, false)));
    else if (upcoming) footer.push(button('I already did this', 'btn--primary', () => actions.setDone(task, true, { early: true })));
    else {
      footer.push(button('Remind me next week', '', () => actions.snooze(task)));
      footer.push(button('I did it', 'btn--primary', () => actions.setDone(task, true)));
    }

    sheet = openSheet({
      title: task.title,
      content: [
        h('div', { class: 'week-sheet__top' },
          taskIcon(task, state, 72),
          h('div', null,
            h('p', { class: 'week-sheet__when' }, whenText(task)),
            backOn && h('p', { class: 'week-sheet__bed' }, `Back on your list ${fmtDate(backOn)}`),
            bed && h('p', { class: 'week-sheet__bed' }, `In ${bed}`))),
        task.detail && h('p', null, task.detail),
        plant && h('p', null, h('a', {
          class: 'week-link',
          href: plant.custom && task.plantUid ? `#/plants/mine/${task.plantUid}` : `#/plants/library/${task.plantId}`,
          onclick: () => sheet.close(),
        }, `About ${plural(plant)}`)),
        shoppingAdder(task, plant),
      ],
      footer,
      onClose,
    });
  }

  /** The jobs inside a group, each with its own advice and its own check button. */
  function openGroup(group) {
    const state = store.getState();
    const allDone = group.members.every((t) => state.tasks.done[t.key]);
    const rows = group.members.map((task) => {
      const check = h('button', {
        class: 'check', type: 'button', 'aria-pressed': String(Boolean(state.tasks.done[task.key])),
        'aria-label': `Mark done: ${task.title}`,
        onclick: () => {
          const nowDone = check.getAttribute('aria-pressed') !== 'true';
          check.setAttribute('aria-pressed', String(nowDone));
          actions.tickInGroup(task, nowDone);
        },
      }, checkSvg());
      const bed = bedName(task, state);
      return h('li', { class: 'week-group-row' },
        taskIcon(task, state, 44),
        h('div', { class: 'week-group-row__body' },
          h('h3', null, task.title),
          task.detail && h('p', null, task.detail),
          bed && h('p', null, `In ${bed}`)),
        check);
    });
    sheet = openSheet({
      title: group.title,
      content: h('ul', { class: 'week-group-list' }, rows),
      footer: allDone ? null : h('button', {
        class: 'btn btn--primary', type: 'button', onclick: () => { sheet.close(); actions.setManyDone(group.members, true); },
      }, 'Mark all done'),
      onClose,
    });
  }

  function shoppingAdder(task, plant) {
    const box = h('div', { class: 'week-adder' });
    const start = h('button', { class: 'btn btn--block', type: 'button', onclick: showForm }, 'Add to shopping list');
    mount(box, start);
    return box;

    function showForm() {
      const input = h('input', { class: 'input', type: 'text', id: 'week-adder-input', maxlength: '120', autocomplete: 'off', enterkeyhint: 'done' });
      input.value = shoppingGuess(task, plant);
      mount(box, h('form', { onsubmit: (e) => {
        e.preventDefault();
        if (!addShopping(input.value)) { input.focus(); return; }
        mount(box, h('p', { class: 'week-added', role: 'status' }, `"${input.value.trim()}" is on your shopping list.`), start);
        start.textContent = 'Add another item';
        start.focus();
      } },
      h('label', { class: 'field__label', for: 'week-adder-input' }, 'What do you need to buy?'),
      h('div', { class: 'week-add-row' }, input, h('button', { class: 'btn btn--primary', type: 'submit' }, 'Add'))));
      input.focus();
      input.select();
    }
  }
}
