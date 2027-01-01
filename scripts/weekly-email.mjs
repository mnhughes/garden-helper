// The Sunday "This week in your garden" email. Run from the repo root: node scripts/weekly-email.mjs
// Options and environment variables are described in scripts/lib/email.mjs and README.md.

import { frostDates, generalTasksBetween } from '../js/engine/schedule.js';
import { addDays, appUrlFrom, deliver, loadForecast, readOptions, renderWeeklyEmail, run } from './lib/email.mjs';

await run(async () => {
  const options = readOptions();
  const weekStart = addDays(options.today, -options.today.getDay()); // back to Sunday
  const weekEnd = addDays(weekStart, 6);

  const tasks = generalTasksBetween({ start: weekStart, end: weekEnd });
  if (!tasks.length && process.env.SKIP_EMPTY === '1') {
    console.log('Nothing to do this week, so no email.');
    return;
  }

  const forecast = await loadForecast(options);
  if (!forecast.ok) console.log('No forecast available, so the email leaves the weather out.');

  const message = renderWeeklyEmail({
    tasks, forecast, weekStart, weekEnd,
    frost: frostDates(weekStart.getFullYear()),
    appUrl: appUrlFrom() || 'https://example.com/', // a real send stops first if APP_URL is missing
  });
  await deliver(message, { ...options, name: 'weekly' });
});
