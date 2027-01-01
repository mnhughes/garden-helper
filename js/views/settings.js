// Settings: frost dates, text size, calendar, backup, home screen help and starting over.
import { h, mount, toast, confirmSheet, toISO, today, addDays, fmtDate } from '../ui.js';
import { LOCATION } from '../location.js';
import { tasksBetween } from '../engine/schedule.js';
import { tasksToICS } from '../engine/ics.js';
import { saveBackupFile, daysSinceBackup } from '../backup.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TEXT_SIZES = [['normal', 'Normal'], ['large', 'Large'], ['larger', 'Larger']];

export function render(root, { store }) {
  // The screen is built once. When saved data changes, each part updates itself in place,
  // so a menu she has open is never pulled out from under her.
  const syncs = [];

  mount(root,
    h('h1', { class: 'page-title' }, 'Settings'),
    climateSection(),
    textSizeSection(),
    picturesSection(),
    calendarSection(),
    backupSection(),
    isInstalled() ? null : homeScreenSection(),
    startOverSection(),
    h('p', { class: 'settings-about' },
      'About: Garden Helper is a planner for one home garden. The weather comes from the National Weather Service. The advice is general guidance for zone 6a, so let your own yard have the last word.'),
  );

  const sync = () => syncs.forEach((fn) => fn(store.getState()));
  sync();
  return store.subscribe(sync);

  function save(change, message) {
    if (store.update(change)) { if (message) toast(message); }
    else toast('This phone is out of room, so that was not saved');
  }

  // ---------- Climate ----------

  function climateSection() {
    return section('Your garden’s climate',
      h('p', { class: 'settings-place' }, h('strong', null, LOCATION.place), `, zone ${LOCATION.zone}`),
      h('p', { class: 'muted' }, LOCATION.zoneNote),
      h('p', null, 'Frost dates are the average last freeze of spring and first freeze of fall, and your planting times are counted from them. Change them if your yard usually runs earlier or later.'),
      frostField('lastFrost', 'Last spring frost', [3, 4, 5, 6]),
      frostField('firstFrost', 'First fall frost', [8, 9, 10, 11, 12]),
    );
  }

  function frostField(key, label, months) {
    const usual = LOCATION[key];
    const month = h('select', { class: 'select', 'aria-label': `${label}, month` });
    const day = h('select', { class: 'select settings-day', 'aria-label': `${label}, day` });
    const status = h('p', { class: 'settings-status' });
    const resetBtn = h('button', {
      class: 'btn btn--quiet settings-usual', type: 'button',
      onclick: () => { save((s) => { s.settings[key] = null; }, 'Back to the usual date'); month.focus(); },
    }, 'Use the usual date');

    const change = () => {
      const m = Number(month.value);
      const value = `${pad(m)}-${pad(Math.min(Number(day.value), daysIn(m)))}`;
      save((s) => { s.settings[key] = value === usual ? null : value; }, `${label} set to ${words(value)}`);
    };
    month.addEventListener('change', change);
    day.addEventListener('change', change);

    syncs.push((state) => {
      const own = state.settings[key];
      const [m, d] = (own || usual).split('-').map(Number);
      const choices = months.includes(m) ? months : [...months, m].sort((a, b) => a - b);
      setOptions(month, choices.map((n) => [n, MONTHS[n - 1]]), m);
      setOptions(day, Array.from({ length: daysIn(m) }, (_, i) => [i + 1, i + 1]), d);
      status.textContent = own
        ? `You chose this. The usual date is ${words(usual)}.`
        : 'This is the usual date for your area.';
      resetBtn.hidden = !own;
    });

    return h('fieldset', { class: 'settings-frost' },
      h('legend', { class: 'field__label' }, label),
      h('div', { class: 'settings-date' }, month, day),
      status,
      resetBtn,
    );
  }

  // ---------- Text size ----------

  function textSizeSection() {
    const buttons = TEXT_SIZES.map(([value, label]) => h('button', {
      type: 'button',
      onclick: () => save((s) => { s.settings.textSize = value; }),
    }, label));
    syncs.push((state) => buttons.forEach((b, i) =>
      b.setAttribute('aria-pressed', String(state.settings.textSize === TEXT_SIZES[i][0]))));
    return section('Text size',
      h('div', { class: 'segmented settings-sizes', role: 'group', 'aria-label': 'Text size' }, buttons));
  }

  // ---------- Plant pictures ----------

  function picturesSection() {
    const choices = [[true, 'Every plant'], [false, 'One of each kind']];
    const buttons = choices.map(([value, label]) => h('button', {
      type: 'button',
      onclick: () => save((s) => { s.settings.iconPerPlant = value; }),
    }, label));
    syncs.push((state) => buttons.forEach((b, i) =>
      b.setAttribute('aria-pressed', String((state.settings.iconPerPlant !== false) === choices[i][0]))));
    return section('Plant pictures in your beds',
      h('p', null, 'Show a picture for every plant, so three tomato plants show as three tomatoes, or just one picture for each kind of plant.'),
      h('div', { class: 'segmented settings-sizes', role: 'group', 'aria-label': 'Plant pictures in your beds' }, buttons));
  }

  // ---------- Calendar ----------

  function calendarSection() {
    const feed = new URL('calendar/garden.ics', document.baseURI);
    const linkBox = h('div', { class: 'settings-link', hidden: true },
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, 'Calendar link'),
        h('span', { class: 'field__hint' }, 'Press and hold the link, then choose Copy.'),
        h('input', { class: 'input', type: 'text', readonly: true, value: feed.href, onfocus: (e) => e.target.select() })));

    async function copyLink() {
      try {
        await navigator.clipboard.writeText(feed.href);
        toast('Link copied');
      } catch {
        linkBox.hidden = false;
      }
    }

    return section('Calendar',
      h('p', null, 'Two calendars that work together: one for the season\'s general garden jobs, and one for your own plants.'),
      h('div', { class: 'card settings-card' },
        h('h3', null, 'Subscribe to the garden calendar'),
        h('p', null, 'Adds the season’s general garden jobs for your area to your calendar and keeps them up to date.'),
        h('div', { class: 'settings-buttons' },
          h('a', { class: 'btn btn--primary', href: `webcal://${feed.host}${feed.pathname}` }, 'Subscribe'),
          h('button', { class: 'btn', type: 'button', onclick: copyLink }, 'Copy link')),
        linkBox,
        h('p', { class: 'settings-note' }, 'For Google Calendar, copy the link. Then on a computer open Google Calendar, choose Other calendars, then From URL, and paste it there.'),
      ),
      h('div', { class: 'card settings-card' },
        h('h3', null, 'Add my own tasks to my calendar'),
        h('p', null, 'Saves a calendar file with the next 12 months of jobs for the plants on your list. Weekly watering is left out so it does not crowd your calendar.'),
        h('div', { class: 'settings-buttons' },
          h('button', { class: 'btn', type: 'button', onclick: downloadTasks }, 'Download my tasks')),
        h('p', { class: 'settings-note' }, 'This is a one-time copy. Open the file to add it to your calendar. If you add plants later, you can download it again.'),
      ),
    );
  }

  function downloadTasks() {
    try {
      const start = today();
      // Her own plants' jobs only: general jobs come from the subscribed calendar, and weekly watering would flood the calendar.
      const tasks = tasksBetween({ start, end: addDays(start, 365), state: store.getState(), includeSeasonal: false })
        .filter((t) => !t.done && t.type !== 'water');
      if (!tasks.length) {
        toast('There are no tasks yet. Add some plants first');
        return;
      }
      download('my-garden-tasks.ics', tasksToICS(tasks, { name: 'My garden tasks' }), 'text/calendar;charset=utf-8');
      toast('Calendar file saved');
    } catch (err) {
      console.error(err);
      toast('The calendar file could not be made. Close the app, open it and try again');
    }
  }

  // ---------- Backup ----------

  function backupSection() {
    const problem = h('div', { role: 'alert' });
    const file = h('input', { type: 'file', accept: '.json,application/json', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true', onchange: restore });

    async function saveBackup() {
      const how = await saveBackupFile();
      if (how === 'shared') toast('Backup made. Keep it somewhere safe, such as Files or your email');
      else if (how === 'downloaded') toast('Backup file saved');
    }

    async function restore() {
      const chosen = file.files[0];
      file.value = '';
      if (!chosen) return;
      problem.replaceChildren();

      let text;
      let backup;
      try {
        text = await chosen.text();
        backup = JSON.parse(text);
      } catch { /* handled just below */ }
      if (!backup || backup.app !== 'garden-helper' || !backup.data || typeof backup.data !== 'object') {
        fail('That is not a Garden Helper backup', 'Choose the file whose name starts with “garden-helper-backup”. Nothing has been changed.');
        return;
      }

      const yes = await confirmSheet({
        title: 'Restore this backup?',
        message: `${describe(backup)} It will replace everything in the app now, including your plants, beds and journal.`,
        confirmLabel: 'Restore',
        danger: true,
      });
      if (!yes) return;

      const previous = store.exportBackup();
      try {
        store.importBackup(text);
        // importBackup does not say whether the phone accepted the save, so save once more to find out.
        if (!store.update(() => {})) throw new Error('storage full');
        toast('Your garden has been restored');
      } catch (err) {
        console.error(err);
        store.importBackup(previous);
        fail('The backup could not be restored', 'This phone may be out of room, or the file may be damaged. Your garden is as it was before.');
      }
    }

    function fail(title, message) {
      mount(problem, h('div', { class: 'notice notice--frost settings-problem' }, h('div', null, h('h3', null, title), h('p', null, message))));
    }

    const last = h('p', { class: 'settings-note' });
    syncs.push((s) => {
      const days = daysSinceBackup(s);
      last.textContent = days === null ? 'You have not made a backup file yet.'
        : days === 0 ? 'Last backup file made today.'
        : days === 1 ? 'Last backup file made yesterday.'
        : `Last backup file made ${days} days ago.`;
    });

    return section('Back up or move your garden',
      h('p', null, 'Every change you make is saved on this device straight away, with no Save button to press. It is kept only here, so make a backup file about once a month in case the phone is lost or replaced, or something goes wrong. Tap “Saved” at the top of the screen any time to see when your garden was last saved and backed up.'),
      last,
      h('div', { class: 'settings-buttons' },
        h('button', { class: 'btn btn--primary', type: 'button', onclick: saveBackup }, 'Make a backup file'),
        h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Restore from a backup file')),
      file,
      problem,
      h('h3', null, 'Where to keep the backup'),
      h('p', null, 'On an iPhone, choose Save to Files and pick iCloud Drive, or choose Mail and send it to yourself. Either way the copy is safe even if this phone is not.'),
      h('h3', null, 'Use your garden on a computer or a new phone'),
      h('ol', { class: 'settings-steps' },
        h('li', null, 'Make a backup file here and email it to yourself, or save it to iCloud Drive.'),
        h('li', null, 'On the computer or new phone, open Garden Helper and go to Settings.'),
        h('li', null, 'Choose Restore from a backup file and pick the file. Your plants, beds, journal and settings all appear.')),
      h('p', { class: 'settings-note' }, 'Each device keeps its own copy. Changes made on the computer stay on the computer until you make a backup there and restore it on the phone. Restoring replaces what is on that device, so make the backup on the device with your newest changes.'),
    );
  }

  // ---------- Home screen ----------

  function homeScreenSection() {
    const notice = h('p', { class: 'settings-note' },
      'The home screen app starts out empty, even if you have added plants here. Save a backup file first, then restore it in the new app.');
    syncs.push((s) => { notice.hidden = !(s.myPlants.length || s.beds.length || s.journal.length || s.shopping.length); });
    return section('Add to your home screen',
      h('p', null, 'Garden Helper can have its own button on your iPhone, like any other app.'),
      h('ol', { class: 'settings-steps' },
        h('li', null, 'Open this page in Safari.'),
        h('li', null, 'Tap the Share button, a square with an arrow pointing up. If you do not see it, tap the three dots first.'),
        h('li', null, 'Scroll down and tap Add to Home Screen.'),
        h('li', null, 'Tap Add.')),
      notice,
    );
  }

  // ---------- Start over ----------

  function startOverSection() {
    return section('Start over',
      h('p', null, 'Erases your plants, beds, journal and settings from this phone.'),
      h('button', {
        class: 'btn btn--danger', type: 'button',
        onclick: async () => {
          const yes = await confirmSheet({
            title: 'Erase everything?',
            message: 'Your plants, beds, journal, photos and settings will be gone for good. If you might want them back, cancel and save a backup file first.',
            confirmLabel: 'Erase everything',
            danger: true,
          });
          if (!yes) return;
          store.reset();
          toast('Everything has been erased');
        },
      }, 'Erase everything'),
    );
  }
}

// ---------- Helpers ----------

function section(title, ...children) {
  return h('section', { class: 'section settings-section' }, h('h2', null, title), children);
}

function setOptions(select, options, value) {
  if (select.options.length !== options.length || options.some(([v], i) => select.options[i].value !== String(v))) {
    mount(select, options.map(([v, label]) => h('option', { value: v }, label)));
  }
  select.value = String(value);
}

const pad = (n) => String(n).padStart(2, '0');
const daysIn = (month) => new Date(2027, month, 0).getDate();
const words = (mmdd) => { const [m, d] = mmdd.split('-').map(Number); return `${MONTHS[m - 1]} ${d}`; };

/** "This backup is from June 3, 2027 and has 12 plants, 3 beds and 8 journal notes." */
function describe(backup) {
  const count = (list, one, many) => {
    const n = Array.isArray(list) ? list.length : 0;
    return `${n} ${n === 1 ? one : many}`;
  };
  const { myPlants, beds, journal } = backup.data;
  const made = new Date(backup.exportedAt);
  const from = Number.isNaN(made.getTime()) ? '' : `is from ${fmtDate(made)}, ${made.getFullYear()} and `;
  return `This backup ${from}has ${count(myPlants, 'plant', 'plants')}, ${count(beds, 'bed', 'beds')} and ${count(journal, 'journal note', 'journal notes')}.`;
}

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: filename, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000); // iPhone asks before saving, so give it time
}

function isInstalled() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}
