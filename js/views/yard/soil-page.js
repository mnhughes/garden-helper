// #/yard/soil: her soil test results for the whole yard, and what they mean.

import { confirmSheet, h, mount, toast } from '../../ui.js';
import { hasResults, soilAdvice, soilSummary, testToSave } from '../../engine/soil.js';
import { adviceList, soilForm } from './soil-form.js';

const NO_ROOM = 'This phone is out of space, so that was not saved';

export function renderSoilPage(root, { store }) {
  const summary = h('p', { class: 'page-lede' });
  const form = h('div');
  const advice = h('section', { class: 'section', 'aria-live': 'polite' });
  const clear = h('button', { class: 'btn btn--danger', type: 'button', onclick: startAgain }, 'Clear these results');

  function drawForm() {
    mount(form, soilForm({
      value: store.getState().soilTest,
      onChange(test) {
        if (!store.update((st) => { st.soilTest = testToSave(test); })) toast(NO_ROOM);
      },
    }));
  }

  function drawAdvice() {
    const test = store.getState().soilTest;
    summary.textContent = soilSummary(test)
      || 'Done a soil test? Note what you found, and the advice will fit your yard. Skip anything you do not know.';
    clear.hidden = !testToSave(test);
    mount(advice, h('h2', null, 'What this means for your garden'),
      hasResults(test)
        ? [adviceList(soilAdvice(test)),
          h('p', { class: 'muted' }, 'This is general advice for gardens around here. If a lab gave you its own advice, follow that first. It applies to beds in the ground, because pots and most raised beds use bagged mix.')]
        : h('p', { class: 'muted' }, 'Answer any question above and the advice will show up here.'));
  }

  async function startAgain() {
    const yes = await confirmSheet({
      title: 'Clear your soil results?',
      message: 'The advice goes back to general tips. Tests saved for single beds stay.',
      confirmLabel: 'Clear results',
      danger: true,
    });
    if (!yes) return;
    const ok = store.update((st) => { st.soilTest = null; });
    drawForm();
    toast(ok ? 'Soil results cleared' : NO_ROOM);
  }

  mount(root,
    h('a', { class: 'yard-back', href: '#/yard' }, 'Back to the yard'),
    h('h1', { class: 'page-title' }, 'My soil'),
    summary,
    h('div', { class: 'card yard-howto' },
      h('p', null, 'Not tested yet? These guides show you how.'),
      h('a', { class: 'yard-link', href: '#/guides/know-your-soil' }, 'Two tests to do at home'),
      h('a', { class: 'yard-link', href: '#/guides/soil-test' }, 'How to send soil to a lab')),
    h('p', { class: 'yard-saving' }, 'Your answers are saved as you go.'),
    form, advice, h('div', { class: 'section' }, clear));
  drawForm();
  drawAdvice();
  return store.subscribe(drawAdvice);
}
