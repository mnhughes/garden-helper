// The weather notices at the top of the Up next screen: frost, rain and heat.

import { h, parseISO, toISO, addDays } from '../../ui.js';
import { frostDates } from '../../engine/schedule.js';
import { getForecast } from '../../engine/weather.js';
import { joinWords } from './words.js';
import { WEATHER_ICONS, svg } from './pictures.js';

// ---------- Forecast, kept for 30 minutes so moving between screens does not fetch it again ----------

const FORECAST_TTL = 30 * 60 * 1000;
let forecastCache = null; // { at, promise }

export function cachedForecast() {
  if (!forecastCache || Date.now() - forecastCache.at > FORECAST_TTL) {
    const entry = { at: Date.now(), promise: null };
    entry.promise = Promise.resolve(getForecast())
      .catch(() => ({ ok: false }))
      .then((result) => {
        // A failed fetch is not worth remembering: try again next time.
        if ((!result || !result.ok) && forecastCache === entry) forecastCache = null;
        return result || { ok: false };
      });
    forecastCache = entry;
  }
  return forecastCache.promise;
}

export function weatherNotices(forecast, day, settings) {
  if (!forecast || !forecast.ok) return [];
  const { lastFrost, firstFrost } = frostDates(day.getFullYear(), settings);
  // In deep winter every night freezes and nothing is being watered, so warnings would only be noise.
  const growing = day >= addDays(lastFrost, -35) && day <= addDays(firstFrost, 42);
  if (!growing) return [];

  const notices = [];
  const nowISO = toISO(day);
  const frost = (forecast.frost || [])
    // After midnight the current night still carries yesterday's date.
    .filter((n) => n.date >= toISO(addDays(day, -1)) && n.date <= toISO(addDays(day, 4)))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (frost.length) {
    const low = Math.round(Math.min(...frost.map((n) => n.lowF)));
    const word = frost.some((n) => n.level === 'hard-freeze') ? 'Hard freeze'
      : frost.some((n) => n.level === 'freeze') ? 'Freeze' : 'Frost';
    notices.push(notice('notice--frost', WEATHER_ICONS.frost,
      `${word} likely ${joinWords(frost.map((n) => nightName(n.date, day)))}`,
      `Low near ${low}°F. Cover tender plants or bring pots in before dark.`));
  }
  if (forecast.rainSoon) {
    notices.push(notice('notice--rain', WEATHER_ICONS.rain, 'Rain is on the way', 'You can skip watering.'));
  }
  if (forecast.heat) {
    const hottest = (forecast.days || []).filter((d) => d.date >= nowISO && Number.isFinite(d.highF))
      .reduce((best, d) => (!best || d.highF > best.highF ? d : best), null);
    const when = hottest && (hottest.date === nowISO ? 'today' : `on ${weekday(hottest.date)}`);
    notices.push(notice('', WEATHER_ICONS.heat, 'Hot days ahead',
      `${hottest ? `Up to ${Math.round(hottest.highF)}°F ${when}. ` : ''}Water early in the morning, and check pots every day.`));
  }
  return notices;
}

function notice(modifier, icon, title, text) {
  return h('div', { class: `notice ${modifier}` },
    h('span', { class: 'week-weather__icon', html: svg(icon) }),
    h('div', null, h('h3', null, title), h('p', null, text)));
}

function weekday(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { weekday: 'long' });
}

function nightName(iso, day) {
  if (iso < toISO(day)) return 'before sunrise';
  if (iso === toISO(day)) return 'tonight';
  if (iso === toISO(addDays(day, 1))) return 'tomorrow night';
  return `${weekday(iso)} night`;
}
