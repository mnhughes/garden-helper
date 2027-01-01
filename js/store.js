// Garden Helper: the one place that reads and writes the gardener's saved data.
// Everything is kept on the device in localStorage. Works in Node too (in memory) so tests can use it.

const KEY = 'garden-helper:v1';

/** The shape of saved data. See docs/ARCHITECTURE.md for field meanings. */
export function defaultState() {
  return {
    version: 1,
    settings: {
      textSize: 'normal',     // 'normal' | 'large' | 'larger'
      lastFrost: null,        // 'MM-DD' override of the average last spring frost, or null for the default
      firstFrost: null,       // 'MM-DD' override of the average first fall frost, or null
      onboarded: false,
    },
    myPlants: [],             // [{ uid, plantId, customName, bedId, status, plantedOn, qty, notes, addedOn }]
    customPlants: [],         // [{ id: 'custom-…', name, category, sun, water, notes }]
    beds: [],                 // [{ id, name, area, kind, x, y, w, h, sun, drainage, soil, notes }]
    tasks: { done: {}, snoozed: {} },  // done[taskKey] = 'YYYY-MM-DD', snoozed[taskKey] = 'YYYY-MM-DD' (hidden until)
    journal: [],              // [{ id, date, text, photo, plantUid, bedId }]
    shopping: [],             // [{ id, text, done }]
  };
}

const hasStorage = typeof localStorage !== 'undefined';
let memory = null;
let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = hasStorage ? localStorage.getItem(KEY) : memory;
    if (!raw) return defaultState();
    return migrate(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

/** Fill in anything missing so older saves keep working as the app grows. */
function migrate(saved) {
  const base = defaultState();
  const merged = { ...base, ...saved };
  merged.settings = { ...base.settings, ...(saved.settings || {}) };
  merged.tasks = { done: {}, snoozed: {}, ...(saved.tasks || {}) };
  for (const key of ['myPlants', 'customPlants', 'beds', 'journal', 'shopping']) {
    if (!Array.isArray(merged[key])) merged[key] = [];
  }
  return merged;
}

function persist() {
  const raw = JSON.stringify(state);
  try {
    if (hasStorage) localStorage.setItem(KEY, raw);
    else memory = raw;
    return true;
  } catch {
    return false; // storage full (usually photos); callers can warn
  }
}

/** Current saved data. Treat as read-only; change it with update(). */
export function getState() {
  return state;
}

/**
 * Change saved data. Pass a function that edits the draft in place.
 * Saves, then tells every subscriber. Returns false if the device refused the save.
 */
export function update(fn) {
  fn(state);
  const ok = persist();
  for (const fn2 of [...listeners]) fn2(state);
  return ok;
}

/** Be told after every change. Returns a function that stops the updates. */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A short unique id for new plants, beds, journal entries and so on. */
export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Everything as a JSON string, for the backup file. */
export function exportBackup() {
  return JSON.stringify({ app: 'garden-helper', exportedAt: new Date().toISOString(), data: state }, null, 2);
}

/** Replace everything from a backup file's text. Throws if the text is not a Garden Helper backup.
 *  Returns false if the device refused to save it. */
export function importBackup(text) {
  const parsed = JSON.parse(text);
  if (!parsed || parsed.app !== 'garden-helper' || !parsed.data) {
    throw new Error('That file is not a Garden Helper backup.');
  }
  state = migrate(parsed.data);
  const ok = persist();
  for (const fn of [...listeners]) fn(state);
  return ok;
}

/** Erase everything (used by tests and by "Start over" in Settings). */
export function reset() {
  state = defaultState();
  persist();
  for (const fn of [...listeners]) fn(state);
}
