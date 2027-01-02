// Garden Helper: the one place that reads and writes the gardener's saved data.
// Everything is kept on the device in localStorage. Works in Node too (in memory) so tests can use it.

const KEY = 'garden-helper:v1';

/** The shape of saved data. See docs/ARCHITECTURE.md for field meanings. */
export function defaultState() {
  return {
    version: 1,
    savedAt: null,            // ISO time of the last successful save on this device
    settings: {
      textSize: 'normal',     // 'normal' | 'large' | 'larger'
      lastFrost: null,        // 'MM-DD' override of the average last spring frost, or null for the default
      firstFrost: null,       // 'MM-DD' override of the average first fall frost, or null
      onboarded: false,
      upNextView: 'plant',    // the first screen's layout: 'plant' (one list) or 'bed' (a card per bed)
      iconPerPlant: true,     // a picture for every plant (3 tomato plants → 3 tomatoes); false = one per kind
      yardHidden: [],         // things taken off the yard sketch: 'outbuilding', 'tree-0', 'tree-1' … (see js/views/yard)
      lastBackupAt: null,     // ISO time of the last backup file she saved, or null
    },
    myPlants: [],             // [{ uid, plantId, customName, bedId, status, plantedOn, startedOn, established, qty, notes, extraCare, addedOn }]
    customPlants: [],         // [{ id: 'custom-…', name, category, sun, water, notes, plus optional library-style details }]
    beds: [],                 // [{ id, name, status, area, kind, x, y, w, h, sun, drainage, soil, soilTest, notes }]
    soilTest: null,           // whole-yard soil test results, or null. Beds can carry their own in bed.soilTest. See js/engine/soil.js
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

// What happened the last time the app tried to save. The header's "Saved" mark reads this.
const saveStatus = { ok: true, at: null, canSave: true };

/** Can this browser keep data at all? (Some private windows cannot.) */
function probeStorage() {
  if (!hasStorage) return true;
  try {
    localStorage.setItem(`${KEY}:probe`, '1');
    localStorage.removeItem(`${KEY}:probe`);
    return true;
  } catch {
    return false;
  }
}
saveStatus.canSave = probeStorage();
saveStatus.at = state.savedAt || null;

function persist() {
  const at = new Date().toISOString();
  state.savedAt = at;
  const raw = JSON.stringify(state);
  let ok = true;
  try {
    if (hasStorage) {
      localStorage.setItem(KEY, raw);
      ok = localStorage.getItem(KEY) === raw; // read it back, so "Saved" is only shown when it truly is
    } else {
      memory = raw;
    }
  } catch {
    ok = false; // storage full (usually photos) or saving is switched off
  }
  saveStatus.ok = ok;
  if (ok) saveStatus.at = at;
  return ok;
}

/** { ok, at, canSave }: whether the last change was saved, when, and whether this browser can save at all. */
export function getSaveStatus() {
  return { ...saveStatus };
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
