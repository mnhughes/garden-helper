// Writes calendar/garden.ics, the seasonal calendar people can subscribe to.
// Run from the repo root: node scripts/build-calendar.mjs

import { mkdir, writeFile } from 'node:fs/promises';
import { generalTasksBetween } from '../js/engine/schedule.js';
import { tasksToICS } from '../js/engine/ics.js';
import { readOptions, run } from './lib/email.mjs';

const MONTHS_AHEAD = 14;

await run(async () => {
  const { today } = readOptions();
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  const end = new Date(today.getFullYear(), today.getMonth() + MONTHS_AHEAD, today.getDate());

  const tasks = generalTasksBetween({ start, end });
  const folder = new URL('../calendar/', import.meta.url);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('garden.ics', folder), tasksToICS(tasks, { name: 'Garden Helper: Terre Haute garden calendar' }));
  console.log(`Wrote calendar/garden.ics with ${tasks.length} events.`);
});
