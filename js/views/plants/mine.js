// #/plants/mine/<uid>: one of her plants, with its details to change and the advice for it below.
// #/plants/mine/<uid>/spot opens the same page at "Where should it go?".

import { h, confirmSheet, mount, toast, today } from '../../ui.js';
import { resolvePlant } from '../../data/plants.js';
import { isEstablished } from '../../engine/schedule.js';
import { STATUS_LABEL, backLink, bedFits, canSettleIn, clashNotice, notFound, save, stageOptions } from './shared.js';
import { bedSelect, choices, dateField, field, groupField, stacked, stepper, textarea } from './forms.js';
import { hero, plantSections, whereSection } from './detail.js';
import { detailSteps, hasDetails, openStep } from './details.js';
import { openReminderSheet, remindersSection } from './reminders.js';

const TYPING_DELAY = 500;

export function renderMine(root, { route, store, navigate }) {
  const uid = route.params[1];
  const find = (state) => state.myPlants.find((p) => p.uid === uid);

  // Her own edits save straight away without redrawing, so the keyboard and the control she is using stay put.
  let editing = false;
  let removed = false;
  function saveQuietly(fn) {
    editing = true;
    save(store, fn);
    editing = false;
  }
  const change = (fn) => saveQuietly((s) => { const entry = find(s); if (entry) fn(entry); });
  /** Change the plant itself, when it is one she made. */
  const changePlant = (fn) => saveQuietly((s) => {
    const entry = find(s);
    const plant = entry && s.customPlants.find((p) => p.id === entry.plantId);
    if (plant) fn(plant);
  });

  // Typing is saved after a short pause, or at once when she moves on. One waiting change per box.
  const waiting = new Map();
  let typingTimer = null;
  function afterTyping(box, fn) {
    waiting.set(box, fn);
    clearTimeout(typingTimer);
    typingTimer = setTimeout(flushTyping, TYPING_DELAY);
  }
  function flushTyping() {
    clearTimeout(typingTimer);
    const changes = [...waiting.values()];
    waiting.clear();
    if (!removed) changes.forEach((fn) => fn());
  }

  function draw() {
    const state = store.getState();
    const entry = find(state);
    const plant = entry && resolvePlant(entry.plantId, state.customPlants);
    if (!plant) {
      mount(root, notFound('#/plants', 'My plants'));
      return;
    }
    const status = STATUS_LABEL[entry.status] ? entry.status : 'planned';
    const fits = bedFits(plant, state, uid);
    const current = fits.find((f) => f.bed.id === entry.bedId);
    const setBed = (id, focusId) => { flushTyping(); change((e) => { e.bedId = id; }); redraw(focusId); };

    mount(root,
      backLink('#/plants', 'My plants'),
      hero(plant),
      plant.custom && !hasDetails(plant) ? h('div', { class: 'notice notice--good plants-invite' }, h('div', null,
        h('p', null, 'Add when you plant it and what it needs, and you will get reminders for it. Fill in as much or as little as you like.'),
        h('button', { class: 'btn', type: 'button', onclick: () => goTo('plants-details-title') }, 'Add more details'))) : null,

      h('section', { class: 'section card plants-mine' },
        h('h2', null, 'Your plant'),
        h('p', { class: 'muted' }, 'Changes are saved as you make them.'),
        groupField('Where is it now?', stacked(stageOptions(plant, status), status, (v) => {
          flushTyping();
          change((e) => { e.status = v; });
          redraw('plants-stage'); // the dates and reminders below read differently at each stage
        })),
        status === 'started' ? dateField('Date sown', entry.startedOn, (v) => change((e) => { e.startedOn = v; })) : null,
        ['growing', 'done'].includes(status) ? dateField('Date planted', entry.plantedOn, (v) => {
          change((e) => { e.plantedOn = v; });
        }) : null,
        status === 'growing' && canSettleIn(plant) ? established(entry) : null,
        groupField('How many', stepper(entry.qty || 1, (n) => change((e) => { e.qty = n; }))),
        fits.length ? h('div', { class: 'field' },
          field('Bed', bedSelect(fits, entry.bedId, (id) => setBed(id, 'plants-bed'))),
          current ? clashNotice(plant, current.clashes, h('button', {
            class: 'btn', type: 'button', onclick: chooseBed,
          }, 'Move to another bed')) : null,
          current && current.note ? h('p', { class: 'plants-fit-note' }, current.note) : null,
          h('button', { class: 'btn', type: 'button', onclick: () => goTo('plants-where') }, 'Suggest a spot')) : null,
        field('Notes', textarea(entry.notes, (v) => {
          afterTyping('notes', () => change((e) => { e.notes = v; }));
        }, 'Variety, color, how it did this year'))),

      plant.custom ? detailSteps(plant, state.settings, editStep) : reminders(plant, entry, 'My own reminders'),
      plantSections(plant, state, {
        status,
        bedId: entry.bedId,
        lookingAfter: plant.custom ? (plant.care || []).length > 0 && reminders(plant, entry, 'Looking after it') : undefined,
      }),
      whereSection(plant, state, {
        uid,
        bedId: entry.bedId,
        onPick: (bed) => { setBed(bed.id, 'plants-where'); toast(`Moved to ${bed.name}`); },
      }),
      h('div', { class: 'section plants-remove' },
        h('button', { class: 'btn btn--danger', type: 'button', onclick: () => remove(plant) }, 'Remove from my plants')));

    // Names for the two controls that redraw the page, so focus can return to them.
    root.querySelector('.plants-option[aria-pressed="true"]').id = 'plants-stage';
    const bedBox = root.querySelector('.plants-mine .select');
    if (bedBox) bedBox.id = 'plants-bed';
  }

  /** Put her on the bed picker, opened where the phone allows it. */
  function chooseBed() {
    const box = document.getElementById('plants-bed');
    box.focus();
    try { box.showPicker(); } catch { /* not supported: it has focus, and one tap opens it */ }
  }

  /** Older plants skip the jobs meant for young ones. */
  function established(entry) {
    return groupField('Is it well established?', choices(
      [['yes', 'Yes'], ['no', 'Not yet']], isEstablished(entry, today()) ? 'yes' : 'no',
      (v) => {
        change((e) => {
          if (v === 'yes') { e.established = true; return; }
          delete e.established;
          // A planting date of long ago says the opposite, so it must be wrong.
          if (isEstablished(e, today())) e.plantedOn = null;
        });
        draw();
      },
    ), 'In the ground two years or more. It will not get reminders meant for young plants.');
  }

  /** Move to a heading on this page. */
  function goTo(id) {
    const heading = document.getElementById(id);
    if (!heading) return;
    heading.scrollIntoView();
    heading.focus({ preventScroll: true });
  }

  /** Draw the page again after a change, and carry on from the control she was using. */
  function redraw(focusId) {
    draw();
    const el = document.getElementById(focusId);
    if (el) el.focus({ preventScroll: true });
  }

  // ---------- Reminders: `care` on a plant she made, `extraCare` on one from the library ----------

  const changeReminders = (plant, fn) => (plant.custom
    ? changePlant((p) => { p.care = fn(p.care || []); })
    : change((e) => { e.extraCare = fn(e.extraCare || []); }));

  function reminders(plant, entry, title) {
    return remindersSection({
      title,
      list: (plant.custom ? plant.care : entry.extraCare) || [],
      intro: 'Add anything you want to be reminded about that is not covered below.',
      note: plant.custom && plant.timing && ['planned', 'started'].includes(entry.status)
        ? 'These begin at planting time, because it is not in the garden yet.' : null,
      onAdd: () => editReminder(plant, null),
      onChange: (reminder) => editReminder(plant, reminder),
    });
  }

  function editReminder(plant, existing) {
    flushTyping();
    openReminderSheet({
      plantName: plant.name,
      existing,
      newId: () => store.uid('r'),
      onSave: (reminder) => {
        changeReminders(plant, (list) => (existing
          ? list.map((r) => (r.id === reminder.id ? reminder : r)) : [...list, reminder]));
        redraw('plants-add-reminder');
        toast(existing ? 'Changes saved' : 'Reminder added');
      },
      onDelete: () => {
        changeReminders(plant, (list) => list.filter((r) => r.id !== existing.id));
        redraw('plants-add-reminder');
        toast('Reminder deleted');
      },
    });
  }

  // ---------- Details of a plant she made ----------

  function editStep(id) {
    flushTyping();
    const state = store.getState();
    const plant = resolvePlant(find(state).plantId, state.customPlants);
    if (id === 'reminders') {
      if (plant.care && plant.care.length) goTo('plants-reminders-title');
      else editReminder(plant, null);
      return;
    }
    openStep(id, {
      plant,
      settings: state.settings,
      change: changePlant,
      afterTyping: (box, fn) => afterTyping(box, () => changePlant(fn)),
      addReminder: () => editReminder(plant, null),
      onClose: () => { flushTyping(); redraw(`plants-step-${id}`); },
    });
  }

  async function remove(plant) {
    const yes = await confirmSheet({
      title: `Remove ${plant.name}?`,
      message: 'This takes it off your list, along with its dates and notes. It cannot be undone.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!yes) return;
    removed = true;
    editing = true;
    const ok = save(store, (s) => {
      s.myPlants = s.myPlants.filter((p) => p.uid !== uid);
      // A plant she made herself goes too, once nothing in the garden uses it.
      if (plant.custom && !s.myPlants.some((p) => p.plantId === plant.id)) {
        s.customPlants = s.customPlants.filter((p) => p.id !== plant.id);
      }
    });
    if (ok) toast(`${plant.name} removed`);
    navigate('#/plants');
  }

  draw();
  if (route.params[2] === 'spot') goTo('plants-where');
  window.addEventListener('pagehide', flushTyping);
  const unsubscribe = store.subscribe(() => { if (!editing) draw(); });
  return () => {
    unsubscribe();
    window.removeEventListener('pagehide', flushTyping);
    flushTyping();
  };
}
