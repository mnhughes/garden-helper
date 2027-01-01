// A short warning email when tonight or tomorrow night is cold enough to hurt tender plants.
// Run from the repo root: node scripts/frost-alert.mjs
// Options and environment variables are described in scripts/lib/email.mjs and README.md.

import { frostDates } from '../js/engine/schedule.js';
import {
  appUrlFrom, deliver, inFrostSeason, loadForecast, missingSettings, readOptions, renderFrostEmail, run, upcomingFrost,
} from './lib/email.mjs';

await run(async () => {
  const options = readOptions();
  const { today } = options;

  // Say so early, rather than on the first frosty night.
  const missing = options.dryRun ? [] : missingSettings();
  if (missing.length) console.log(`::warning::Email is not set up yet. Missing: ${missing.join(', ')}. See README.md.`);

  const frost = frostDates(today.getFullYear());
  if (!inFrostSeason(today, frost)) {
    console.log('Outside the gardening season, so no frost check today.');
    return;
  }

  const forecast = await loadForecast(options);
  if (!forecast.ok) {
    console.log('The weather service did not answer. No frost check today; it will try again tomorrow.');
    return;
  }

  const nights = upcomingFrost(forecast, today);
  if (!nights.length) {
    console.log('No frost expected tonight or tomorrow night.');
    return;
  }

  const message = renderFrostEmail({ nights, today, frost, appUrl: appUrlFrom() || 'https://example.com/' });
  await deliver(message, { ...options, name: 'frost' });
});
