// Her own reminders: the list on a plant's page, and the sheet for writing one.
// A reminder is a care job (see docs/ARCHITECTURE.md) plus `addedOn`, the day it was written or last rescheduled.

import { h, confirmSheet, mount, openSheet, toISO, today } from '../../ui.js';
import { MONTHS, onceMonth, whenText } from './shared.js';
import { choices, field, groupField, textarea } from './forms.js';

const KINDS = [
  ['water', 'Water'], ['feed', 'Feed'], ['prune', 'Prune'], ['harvest', 'Harvest'],
  ['protect', 'Protect from cold'], ['plan', 'Other'],
];

export function remindersSection({ title, list, intro, note, onAdd, onChange }) {
  return h('section', { class: 'section' },
    h('h2', { id: 'plants-reminders-title', tabindex: '-1' }, title),
    list.length
      ? h('ul', { class: 'card plants-jobs plants-reminders' }, list.map((r) => h('li', null,
        h('div', { class: 'plants-reminders__text' },
          h('h3', null, r.title),
          h('p', { class: 'plants-jobs__when' }, whenText(r.when)),
          r.detail ? h('p', null, r.detail) : null),
        h('button', { class: 'btn', type: 'button', 'aria-label': `Change "${r.title}"`, onclick: () => onChange(r) }, 'Change'))))
      : h('p', { class: 'muted' }, intro),
    list.length && note ? h('p', { class: 'muted' }, note) : null,
    h('button', { class: 'btn', type: 'button', id: 'plants-add-reminder', onclick: onAdd }, 'Add a reminder'));
}

/** The choices for "How often?" depend on how many months she has picked. */
function oftenOptions(months) {
  if (months.length < 2) return [['once', 'Once that month'], ['2weeks', 'Every 2 weeks'], ['week', 'Every week']];
  return [['month', 'Every month'], ['2weeks', 'Every 2 weeks'], ['week', 'Every week'], ['once', `Just once, in ${onceMonth(months)}`]];
}

export function openReminderSheet({ plantName, existing, newId, onSave, onDelete }) {
  const draft = existing
    ? { ...existing, when: { months: [...existing.when.months], every: existing.when.every } }
    : { id: newId(), title: '', detail: '', type: 'plan', when: { months: [], every: 'once' } };
  const { when } = draft;

  const titleError = h('span', { class: 'plants-error', id: 'plants-reminder-error', role: 'alert' });
  const monthError = h('span', { class: 'plants-error', role: 'alert' });
  const titleInput = h('input', {
    class: 'input', type: 'text', value: draft.title, maxlength: '80', placeholder: `Such as: Feed ${plantName}`,
    autocomplete: 'off', 'aria-describedby': 'plants-reminder-error',
    oninput: () => { draft.title = titleInput.value; titleError.textContent = ''; },
  });

  const often = h('div');
  const summary = h('p', { class: 'plants-summary', role: 'status' });
  const drawSummary = () => { summary.textContent = when.months.length ? whenText(when) : 'Pick the months first.'; };
  function drawOften() {
    mount(often, choices(oftenOptions(when.months), when.every, (v) => { when.every = v; drawSummary(); }));
    drawSummary();
  }
  drawOften();

  const months = h('div', { class: 'plants-months' }, MONTHS.map((name, i) => {
    const month = i + 1;
    const btn = h('button', {
      class: 'chip chip--toggle plants-month', type: 'button', 'aria-label': name, 'aria-pressed': String(when.months.includes(month)),
      onclick: () => {
        const before = when.months.length;
        when.months = when.months.includes(month) ? when.months.filter((m) => m !== month) : [...when.months, month].sort((a, b) => a - b);
        // "Once that month" means once in each month as soon as there are two of them, and the other way around.
        if (before === 1 && when.months.length === 2 && when.every === 'once') when.every = 'month';
        if (when.months.length === 1 && when.every === 'month') when.every = 'once';
        btn.setAttribute('aria-pressed', String(when.months.includes(month)));
        monthError.textContent = '';
        drawOften();
      },
    }, name.slice(0, 3));
    return btn;
  }));

  const content = h('form', { id: 'plants-reminder-form', novalidate: true, onsubmit: submit },
    field('What do you want to remember to do?', titleInput), titleError,
    groupField('What type of job is it?', choices(KINDS, KINDS.some(([id]) => id === draft.type) ? draft.type : 'plan', (v) => { draft.type = v; })),
    groupField('Which months?', months, 'Tap every month you want it.'), monthError,
    groupField('How often?', often),
    summary,
    field('Note', textarea(draft.detail, (v) => { draft.detail = v; }, 'Anything to remember when you do it')),
    existing ? h('button', { class: 'btn btn--danger', type: 'button', onclick: askDelete }, 'Delete this reminder') : null);

  const sheet = openSheet({
    title: existing ? 'Change reminder' : 'Add a reminder',
    content,
    footer: h('button', { class: 'btn btn--primary', type: 'submit', form: 'plants-reminder-form' }, existing ? 'Save changes' : 'Add reminder'),
  });

  function submit(e) {
    e.preventDefault();
    draft.title = draft.title.trim();
    draft.detail = draft.detail.trim();
    if (!draft.title) titleError.textContent = 'Write what you want to remember to do.';
    if (!when.months.length) monthError.textContent = 'Pick at least one month.';
    if (!draft.title) { titleInput.focus(); return; }
    if (!when.months.length) { months.firstChild.focus(); return; }
    const sameTimes = existing && JSON.stringify(existing.when) === JSON.stringify(when);
    if (!sameTimes) draft.addedOn = toISO(today());
    sheet.close();
    onSave(draft);
  }

  async function askDelete() {
    sheet.close();
    const yes = await confirmSheet({
      title: 'Delete this reminder?',
      message: `"${existing.title}" will stop coming up.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (yes) onDelete();
  }
}
