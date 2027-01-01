// Garden Helper: the shell. Reads the address (#/week, #/plants/tomato …), shows the matching screen,
// and keeps the bottom tabs in step. Each screen lives in js/views/<name>.js.

import * as store from './store.js';
import * as week from './views/week.js';
import * as plants from './views/plants.js';
import * as yard from './views/yard.js';
import * as guides from './views/guides.js';
import * as journal from './views/journal.js';
import * as settings from './views/settings.js';
import { startSaveMark } from './save-mark.js';

const VIEWS = { week, plants, yard, guides, journal, settings };
const DEFAULT_VIEW = 'week';

const root = document.getElementById('view');
let cleanup = null;

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const name = VIEWS[parts[0]] ? parts[0] : DEFAULT_VIEW;
  return { name, params: parts.slice(1) };
}

/** Go to another screen, for example navigate('#/plants/tomato'). */
export function navigate(hash) {
  if (location.hash === hash) show();
  else location.hash = hash;
}

function show() {
  const route = parseRoute();
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  root.replaceChildren();
  window.scrollTo(0, 0);

  for (const tab of document.querySelectorAll('.tabbar__tab')) {
    if (tab.dataset.tab === route.name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }

  try {
    cleanup = VIEWS[route.name].render(root, { route, store, navigate }) || null;
  } catch (err) {
    console.error(err);
    root.innerHTML = '<div class="notice notice--frost"><div><h3>This screen could not open</h3><p>Close the app and open it again. Your garden is still saved.</p></div></div>';
  }
}

function applyTextSize() {
  const scale = { normal: 1, large: 1.15, larger: 1.3 }[store.getState().settings.textSize] || 1;
  document.documentElement.style.setProperty('--text-scale', scale);
}

startSaveMark();
store.subscribe(applyTextSize);
applyTextSize();
window.addEventListener('hashchange', show);
show();
