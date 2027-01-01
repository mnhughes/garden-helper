// The "Saved" mark in the header, and the sheet that explains where the garden is kept.
// Every change is saved on the device straight away; this makes that plain to see.

import * as store from './store.js';
import { h, openSheet, toast, toISO, today } from './ui.js';
import { saveBackupFile, backupIsDue } from './backup.js';

const TICK = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** "this iPhone", "this iPad" or "this device": the words used for where the garden is kept. */
export function deviceWords() {
  const ua = navigator.userAgent || '';
  if (/iPhone/.test(ua)) return 'this iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'this iPad';
  if (/Android/.test(ua)) return 'this phone';
  return 'this computer';
}

function isApple() {
  return /iPhone|iPad/.test(navigator.userAgent || '') || (/Macintosh/.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1);
}

function isHomeScreenApp() {
  return navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
}

/** "today at 3:42 PM", "yesterday at 9:05 AM", "June 3 at 3:42 PM" */
export function whenWords(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date(toISO(today())) - new Date(toISO(date))) / 86400000);
  if (days === 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `${date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })} at ${time}`;
}

function count(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "12 plants, 3 garden beds and 8 journal notes" */
function whatIsSaved(state) {
  const parts = [
    count(state.myPlants.length, 'plant', 'plants'),
    count(state.beds.length, 'garden bed', 'garden beds'),
    count(state.journal.length, 'journal note', 'journal notes'),
  ];
  return `${parts[0]}, ${parts[1]} and ${parts[2]}`;
}

async function makeBackup() {
  const how = await saveBackupFile();
  if (how === 'shared') toast('Backup made. Keep it somewhere safe, such as Files or your email');
  else if (how === 'downloaded') toast('Backup file saved');
}

function openSaveSheet() {
  const state = store.getState();
  const status = store.getSaveStatus();
  const device = deviceWords();
  const failed = !status.ok || !status.canSave;
  const tick = h('span', { class: `save-sheet__tick${failed ? ' is-failed' : ''}` });
  tick.innerHTML = failed ? CROSS : TICK;

  const lead = failed
    ? h('div', null,
      h('p', null, h('strong', null, status.canSave ? 'Your last change could not be saved.' : `Changes cannot be saved in this window.`)),
      h('p', null, status.canSave
        ? `${cap(device)} is out of room for Garden Helper, usually because of journal photos. Delete a few photos in the Journal, then make your change again.`
        : 'This looks like a private browsing window, which forgets everything when it closes. Open Garden Helper in a normal window or from your home screen.'))
    : h('div', null,
      h('p', null, h('strong', null, `Everything is saved on ${device}.`)),
      h('p', null, 'Garden Helper saves each change the moment you make it. There is no Save button to press and no account to sign in to.'));

  const saved = whenWords(status.at);
  const backup = whenWords(state.settings.lastBackupAt);
  const facts = h('div', { class: 'save-sheet__facts' },
    h('p', null, saved ? `Last change saved ${saved}.` : 'Nothing has been added yet.'),
    h('p', null, `Saved here now: ${whatIsSaved(state)}.`),
    h('p', null, backup ? `Last backup file made ${backup}.` : 'No backup file made yet.'));

  const content = h('div', { class: 'save-sheet' },
    h('div', { class: 'save-sheet__lead' }, tick, lead),
    facts,
    h('p', null, `Your garden stays on ${device}. It is not sent to anyone, and it will not appear on another phone or computer.`),
    isApple() && !isHomeScreenApp() && h('div', { class: 'notice' }, h('div', null,
      h('h3', null, 'Open it from your home screen'),
      h('p', null, 'Safari can clear what a website has saved if the site is not opened for a while. The home screen app keeps your garden safe from that. ',
        h('a', { href: '#/settings', onclick: () => sheet.close() }, 'Settings shows how to add it.')))),
    backupIsDue(state)
      ? h('div', { class: 'notice' }, h('div', null,
        h('h3', null, backup ? 'Time for a fresh backup' : 'Make your first backup'),
        h('p', null, 'A backup file is a spare copy of your whole garden. Keep it in Files or email it to yourself, in case the phone is lost or replaced.')))
      : h('p', null, 'A backup file is a spare copy of your whole garden. Keep it in Files or email it to yourself, in case the phone is lost or replaced.'),
    h('button', { class: 'btn btn--primary', type: 'button', onclick() { sheet.close(); makeBackup(); } }, 'Make a backup file now'),
    h('p', { class: 'small' }, 'The same file opens your garden on a computer or a new phone. ',
      h('a', { href: '#/settings', onclick: () => sheet.close() }, 'Settings shows how.')),
  );
  const sheet = openSheet({ title: failed ? 'Your change was not saved' : 'Where your garden is saved', content });
}

function cap(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Wire up the header mark. Called once by app.js. */
export function startSaveMark() {
  const mark = document.getElementById('save-mark');
  if (!mark) return;
  const label = mark.querySelector('span');
  const device = deviceWords();
  let timer = null;
  let lastAt = store.getSaveStatus().at;
  let warned = false;

  function draw(fresh) {
    const status = store.getSaveStatus();
    const failed = !status.ok || !status.canSave;
    mark.classList.toggle('is-failed', failed);
    mark.classList.toggle('is-fresh', !failed && fresh);
    label.textContent = failed ? 'Not saved' : 'Saved';
    mark.classList.toggle('needs-backup', !failed && backupIsDue(store.getState()));
    mark.setAttribute('aria-label', failed
      ? 'Your last change was not saved. Tap to see why'
      : `Saved on ${device}. ${backupIsDue(store.getState()) ? 'A backup is due. ' : ''}Tap for details`);
    if (failed && !warned) {
      warned = true;
      openSaveSheet();
    }
    if (!failed) warned = false;
  }

  store.subscribe(() => {
    const status = store.getSaveStatus();
    const changed = status.at !== lastAt;
    lastAt = status.at;
    draw(changed);
    clearTimeout(timer);
    if (changed) timer = setTimeout(() => mark.classList.remove('is-fresh'), 1800);
  });
  mark.addEventListener('click', openSaveSheet);
  draw(false);

  // Ask the browser to keep the garden even when the device runs short of room. Harmless if refused.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
