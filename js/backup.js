// Making a backup file: a spare copy of the whole garden that she can keep in Files or iCloud Drive,
// email to herself, or open on a computer or a new phone with "Restore from a backup file".

import * as store from './store.js';
import { h, toISO, today } from './ui.js';

/** "garden-helper-backup-2027-06-03.json" */
export function backupFileName() {
  return `garden-helper-backup-${toISO(today())}.json`;
}

/**
 * Hand her the backup file. On an iPhone this opens the share sheet, so she can pick Save to Files,
 * Mail or AirDrop; elsewhere the file goes to Downloads.
 * Resolves to 'shared', 'downloaded' or 'cancelled', and records the time unless she cancelled.
 */
export async function saveBackupFile() {
  const text = store.exportBackup();
  const name = backupFileName();
  let how = 'downloaded';

  let shareable = null;
  try {
    const file = new File([text], name, { type: 'application/json' });
    const touch = navigator.maxTouchPoints > 0; // on a computer a plain download is simpler than a share window
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) shareable = file;
  } catch { /* older browsers: fall through to a download */ }

  if (shareable) {
    try {
      await navigator.share({ files: [shareable], title: 'Garden Helper backup' });
      how = 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      download(name, text); // sharing was refused for some other reason
    }
  } else {
    download(name, text);
  }

  store.update((s) => { s.settings.lastBackupAt = new Date().toISOString(); });
  return how;
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000); // iPhone asks before saving, so give it time
}

/** Days since the last backup file, or null if she has never made one. */
export function daysSinceBackup(state, now = new Date()) {
  const at = state.settings.lastBackupAt;
  if (!at) return null;
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) return null;
  return Math.floor((now - then) / 86400000);
}

/** True when she has a garden worth keeping and no backup in the last 30 days. */
export function backupIsDue(state, now = new Date()) {
  const hasGarden = state.myPlants.length + state.beds.length + state.journal.length > 0;
  if (!hasGarden) return false;
  const days = daysSinceBackup(state, now);
  return days === null || days >= 30;
}
