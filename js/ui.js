// Garden Helper: small shared helpers for building screens. Browser only.

/**
 * Build an element. h('button', { class: 'btn', onclick: fn }, 'Save')
 * - attrs: class, dataset ({ id: 1 }), on* handlers, any attribute. false/null/undefined attributes are skipped.
 * - children: strings, nodes, arrays of either; null/false are skipped.
 */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value === false || value == null) continue;
      if (key === 'class') el.className = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key === 'html') el.innerHTML = value;
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
      else if (value === true) el.setAttribute(key, '');
      else el.setAttribute(key, String(value));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
}

/** Remove everything inside an element, then add the given children. */
export function mount(root, ...children) {
  root.replaceChildren();
  append(root, children);
  return root;
}

/**
 * The cartoon icon for a plant, as an <img>. Decorative by default (empty alt).
 * Falls back to the category's generic icon, then to a generic sprout.
 * @param {string} plantId  id from the plant library, or a custom plant id
 * @param {{ size?: number, category?: string, alt?: string }} [opts]
 */
export function plantIcon(plantId, opts = {}) {
  const { size = 52, category, alt = '' } = opts;
  const img = h('img', { class: 'plant-icon', width: size, height: size, alt, loading: 'lazy' });
  const fallbacks = [];
  if (category) fallbacks.push(`icons/plants/_${category}.svg`);
  fallbacks.push('icons/plants/_sprout.svg');
  img.addEventListener('error', () => {
    const next = fallbacks.shift();
    if (next) img.src = next;
  });
  img.src = String(plantId).startsWith('custom-')
    ? (fallbacks.shift() || 'icons/plants/_sprout.svg')
    : `icons/plants/${plantId}.svg`;
  return img;
}

/** A check mark for .check buttons. */
export function checkSvg() {
  const wrap = document.createElement('span');
  wrap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
  return wrap.firstChild;
}

/** Show a short message at the bottom of the screen for a few seconds. */
export function toast(message) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = h('div', { class: 'toast' }, message);
  region.replaceChildren(el); // one message at a time
  setTimeout(() => el.remove(), 3200);
}

/**
 * Open a bottom sheet (a panel that slides up). Returns { close, body, el }.
 * @param {{ title: string, content: Node|Node[], footer?: Node|Node[], onClose?: Function }} opts
 */
export function openSheet({ title, content, footer, onClose }) {
  const previouslyFocused = document.activeElement;
  const body = h('div', { class: 'sheet__body' }, content);
  const closeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close' });
  closeBtn.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet__header' }, h('h2', null, title), closeBtn),
    body,
    footer ? h('div', { class: 'sheet__footer' }, footer) : null,
  );
  const backdrop = h('div', { class: 'sheet-backdrop' }, sheet);

  function close() {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    document.body.style.overflow = '';
    if (onClose) onClose();
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  document.body.append(backdrop);
  closeBtn.focus();
  return { close, body, el: sheet };
}

/** Ask a yes/no question in a sheet. Resolves true if confirmed. */
export function confirmSheet({ title, message, confirmLabel = 'OK', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const yes = h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, type: 'button' }, confirmLabel);
    const no = h('button', { class: 'btn', type: 'button' }, 'Cancel');
    const sheet = openSheet({
      title,
      content: h('p', null, message),
      footer: [no, yes],
      onClose: () => { if (!answered) resolve(false); },
    });
    yes.addEventListener('click', () => { answered = true; resolve(true); sheet.close(); });
    no.addEventListener('click', () => sheet.close());
  });
}

// ---------- Dates (local time, no time-of-day) ----------

/** 'YYYY-MM-DD' for a Date, in local time. */
export function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** A local Date at midnight from 'YYYY-MM-DD'. */
export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Today at midnight, local time. */
export function today() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** The Sunday on or before a date. Weeks run Sunday to Saturday. */
export function startOfWeek(date) {
  return addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -date.getDay());
}

/**
 * Friendly date text.
 * style 'short' = "Apr 18", 'long' = "Saturday, April 18", 'month' = "April 2027"
 */
export function fmtDate(date, style = 'short') {
  const opts = {
    short: { month: 'short', day: 'numeric' },
    long: { weekday: 'long', month: 'long', day: 'numeric' },
    month: { month: 'long', year: 'numeric' },
  }[style];
  return date.toLocaleDateString('en-US', opts);
}

/** "Apr 18 to Apr 24" */
export function fmtRange(start, end) {
  return `${fmtDate(start)} to ${fmtDate(end)}`;
}
