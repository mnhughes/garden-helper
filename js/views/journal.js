// Journal: a simple garden diary with dated notes, photos and links to plants and beds.
import { h, mount, plantIcon, openSheet, confirmSheet, toast, toISO, parseISO, today, fmtDate } from '../ui.js';
import { resolvePlant } from '../data/plants.js';

const MAX_PHOTO_SIDE = 1200;
const PHOTO_QUALITY = 0.7;
const STORAGE_FULL = 'This phone has run out of room for the garden journal, so the note was not saved. Try it without the photo or with a smaller one, or delete some older photos first.';

// A new note that was closed before saving. Kept so an accidental tap outside the sheet does not lose her words.
let draft = null;

export function render(root, { store }) {
  let filter = 'all'; // 'all' | 'photos' | a plantId
  let openedSheet = null;

  const chips = h('div', { class: 'journal-filters', role: 'group', 'aria-label': 'Show notes' });
  const list = h('div');
  mount(root,
    h('h1', { class: 'page-title' }, 'Journal'),
    h('p', { class: 'page-lede' }, 'Your garden diary. Next year you will be glad you wrote it down.'),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: () => editNote(null) }, 'Add a note'),
    chips,
    list,
  );

  function show(opts) {
    const { onClose } = opts;
    const sheet = openSheet({ ...opts, onClose: () => { openedSheet = null; if (onClose) onClose(); } });
    openedSheet = sheet;
    return sheet;
  }

  // ---------- List ----------

  function draw() {
    const state = store.getState();
    const entries = state.journal
      .map((entry, order) => ({ entry, order, plant: linkedPlant(entry, state) }))
      .sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.order - a.order);

    const plants = new Map();
    for (const { plant } of entries) if (plant) plants.set(plant.id, plant);
    const hasPhotos = entries.some(({ entry }) => entry.photo);
    if ((filter === 'photos' && !hasPhotos) || (filter !== 'photos' && !plants.has(filter))) filter = 'all';

    drawChips(entries.length, hasPhotos, [...plants.values()].sort((a, b) => a.name.localeCompare(b.name)));

    if (!entries.length) {
      mount(list, h('div', { class: 'empty journal-empty' },
        h('img', { src: 'icons/plants/_sprout.svg', alt: '' }),
        h('h2', null, 'Nothing written yet'),
        h('p', null, 'Good things to note: what you planted and where, the first blooms, what worked, and what the rabbits ate.'),
      ));
      return;
    }

    const shown = entries.filter(({ entry, plant }) =>
      filter === 'all' || (filter === 'photos' ? entry.photo : plant && plant.id === filter));
    const months = new Map();
    for (const item of shown) {
      const month = fmtDate(parseISO(item.entry.date), 'month');
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(item);
    }
    mount(list, [...months].map(([month, items]) => h('section', { class: 'section' },
      h('h2', null, month),
      h('div', { class: 'stack' }, items.map(({ entry, plant }) => card(entry, plant, state))),
    )));
  }

  function drawChips(total, hasPhotos, plants) {
    const options = [['all', 'All']];
    if (hasPhotos) options.push(['photos', 'With photos']);
    for (const p of plants) options.push([p.id, p.name]);
    chips.hidden = total === 0 || options.length === 1;
    const focused = chips.contains(document.activeElement) ? document.activeElement.dataset.filter : null;
    mount(chips, options.map(([value, label]) => h('button', {
      class: 'chip chip--toggle journal-chip',
      type: 'button',
      'aria-pressed': String(filter === value),
      dataset: { filter: value },
      onclick: () => { filter = value; draw(); },
    }, label)));
    if (focused) {
      const again = [...chips.children].find((c) => c.dataset.filter === focused);
      if (again) again.focus({ preventScroll: true });
    }
  }

  function card(entry, plant, state) {
    const bed = entry.bedId && state.beds.find((b) => b.id === entry.bedId);
    const when = fmtDate(parseISO(entry.date), 'long');
    return h('article', { class: 'card journal-card', dataset: { entry: entry.id } },
      h('h3', null, when),
      entry.photo && h('button', {
        class: 'journal-photo', type: 'button', 'aria-label': `See the photo from ${when} larger`,
        onclick: () => show({ title: when, content: h('img', { class: 'journal-photo-large', src: entry.photo, alt: entry.text || `Garden photo from ${when}` }) }),
      }, h('img', { src: entry.photo, alt: '' })),
      entry.text && h('p', { class: 'journal-text' }, entry.text),
      (plant || bed) && h('div', { class: 'journal-links' },
        plant && h('a', { class: 'journal-link', href: `#/plants/mine/${entry.plantUid}` },
          plantIcon(plant.id, { size: 36, category: plant.category }), plant.name),
        bed && h('a', { class: 'journal-link', href: `#/yard/bed/${bed.id}` }, bedSwatch(), bed.name),
      ),
      h('div', { class: 'journal-actions' },
        h('button', { class: 'btn btn--quiet', type: 'button', 'aria-label': `Edit the note from ${when}`, onclick: () => editNote(entry) }, 'Edit'),
        h('button', { class: 'btn btn--quiet', type: 'button', 'aria-label': `Delete the note from ${when}`, onclick: () => removeNote(entry) }, 'Delete'),
      ),
    );
  }

  async function removeNote(entry) {
    const yes = await confirmSheet({
      title: 'Delete this note?',
      message: `The note from ${fmtDate(parseISO(entry.date), 'long')}${entry.photo ? ' and its photo' : ''} will be gone for good.`,
      confirmLabel: 'Delete note',
      danger: true,
    });
    if (!yes) return;
    store.update((s) => { s.journal = s.journal.filter((e) => e.id !== entry.id); });
    toast('Note deleted');
  }

  // ---------- Add or edit ----------

  function editNote(existing) {
    const state = store.getState();
    const start = existing || draft || {};
    let photo = start.photo || null;
    let saved = false;
    let photoJob = 0; // so a slow photo cannot replace a newer choice

    const date = h('input', { class: 'input journal-date', type: 'date', value: start.date || toISO(today()) });
    const text = h('textarea', { class: 'textarea', rows: 5 });
    text.value = start.text || '';
    const plantSelect = select('No plant', state.myPlants
      .map((mp) => ({ value: mp.uid, label: plantLabel(mp, state) }))
      .filter((o) => o.label)
      .sort((a, b) => a.label.localeCompare(b.label)), start.plantUid);
    const bedSelect = select('No bed', state.beds.map((b) => ({ value: b.id, label: b.name })), start.bedId);

    const problem = h('div', { class: 'journal-problem', role: 'alert' });
    const fail = (title, message) => {
      mount(problem, h('div', { class: 'notice notice--frost' }, h('div', null, h('h3', null, title), h('p', null, message))));
      problem.scrollIntoView({ block: 'nearest' });
    };

    const file = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true', onchange: pickPhoto });
    const photoArea = h('div', { class: 'journal-photo-field' });
    const saveBtn = h('button', { class: 'btn btn--primary', type: 'button', onclick: save }, 'Save note');

    function drawPhoto(busy) {
      saveBtn.disabled = Boolean(busy);
      mount(photoArea,
        photo && h('img', { src: photo, alt: 'The photo for this note' }),
        h('div', { class: 'row row--wrap' },
          h('button', { class: 'btn', type: 'button', disabled: Boolean(busy), onclick: () => file.click() },
            busy ? 'Getting the photo ready' : photo ? 'Change photo' : 'Add a photo'),
          photo && !busy && h('button', { class: 'btn btn--quiet', type: 'button', onclick: () => { photo = null; drawPhoto(); } }, 'Remove photo'),
        ),
      );
    }

    async function pickPhoto() {
      const chosen = file.files[0];
      file.value = '';
      if (!chosen) return;
      const job = ++photoJob;
      problem.replaceChildren();
      drawPhoto(true);
      try {
        const small = await shrinkPhoto(chosen);
        if (job !== photoJob) return;
        photo = small;
      } catch {
        if (job === photoJob) fail('That photo could not be opened', 'Choose a different photo, or take a new one.');
      }
      drawPhoto(false);
    }

    function values() {
      return {
        date: date.value || toISO(today()),
        text: text.value.trim(),
        photo,
        plantUid: plantSelect.value || null,
        bedId: bedSelect.value || null,
      };
    }

    function save() {
      const note = values();
      problem.replaceChildren();
      if (!note.text && !note.photo) {
        fail('There is nothing to save yet', 'Write a few words or add a photo first.');
        text.focus();
        return;
      }
      const before = store.getState().journal;
      const after = existing
        ? before.map((e) => (e.id === existing.id ? { ...e, ...note } : e))
        : [...before, { id: store.uid('j'), ...note }];
      if (!store.update((s) => { s.journal = after; })) {
        store.update((s) => { s.journal = before; });
        fail('There is no room to save this', STORAGE_FULL);
        return;
      }
      saved = true;
      sheet.close();
      toast(existing ? 'Changes saved' : 'Note saved');
    }

    drawPhoto();
    const sheet = show({
      title: existing ? 'Edit note' : 'Add a note',
      content: [
        problem,
        field('Date', date),
        field('What happened in the garden?', text),
        h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Photo (optional)'), photoArea, file),
        state.myPlants.length ? field('About one of your plants (optional)', plantSelect) : null,
        state.beds.length ? field('In one of your beds (optional)', bedSelect) : null,
      ],
      footer: saveBtn,
      onClose: () => {
        photoJob++;
        if (existing) return;
        const note = values();
        draft = !saved && (note.text || note.photo) ? note : null;
        if (draft) toast('Your unfinished note is kept under Add a note');
      },
    });
  }

  draw();
  const unsubscribe = store.subscribe(draw);
  return () => {
    unsubscribe();
    if (openedSheet) openedSheet.close();
  };
}

// ---------- Small pieces ----------

function field(label, control) {
  return h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), control);
}

function select(emptyLabel, options, value) {
  const el = h('select', { class: 'select' },
    h('option', { value: '' }, emptyLabel),
    options.map((o) => h('option', { value: o.value }, o.label)));
  el.value = options.some((o) => o.value === value) ? value : '';
  return el;
}

function bedSwatch() {
  return h('span', { class: 'journal-bed-swatch', 'aria-hidden': 'true' });
}

function linkedPlant(entry, state) {
  const mine = entry.plantUid && state.myPlants.find((p) => p.uid === entry.plantUid);
  return mine ? resolvePlant(mine.plantId, state.customPlants) : undefined;
}

/** "Tomato", or "Tomato (Back bed)" when the bed is known, so two tomato entries can be told apart. */
function plantLabel(mine, state) {
  const plant = resolvePlant(mine.plantId, state.customPlants);
  if (!plant) return '';
  const bed = mine.bedId && state.beds.find((b) => b.id === mine.bedId);
  return bed ? `${plant.name} (${bed.name})` : plant.name;
}

/** Make a photo small enough to keep on the phone. Resolves to a JPEG data URL. */
async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; // see-through images would turn black as a JPEG
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
    if (!data.startsWith('data:image/jpeg')) throw new Error('The photo could not be converted.');
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
