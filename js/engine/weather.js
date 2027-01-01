// Local forecast from the National Weather Service (api.weather.gov), boiled down to what a gardener needs.
// Pure ES module: works in the browser and in Node 20+.

import { LOCATION } from '../location.js';

const API = 'https://api.weather.gov';
const TIMEOUT_MS = 8000;

const FROST_F = 36;        // frost can form on plants at this forecast low, because the ground is colder than the air
const FREEZE_F = 32;
const HARD_FREEZE_F = 28;
const RAIN_LIKELY = 60;    // percent
const HOT_F = 90;

/**
 * Forecast for LOCATION. Never throws: on any failure returns { ok: false }.
 * See docs/ARCHITECTURE.md, "Weather", for the shape.
 */
export async function getForecast() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const point = await getJson(`${API}/points/${LOCATION.lat},${LOCATION.lon}`, controller.signal);
    const url = point.properties.forecast;
    if (typeof url !== 'string' || !url.startsWith(`${API}/`)) return { ok: false };
    return parseForecast(await getJson(url, controller.signal));
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(url, signal) {
  const headers = { Accept: 'application/geo+json' };
  // The service asks scripts to identify themselves. Browsers do not allow this header to be set.
  if (typeof window === 'undefined') headers['User-Agent'] = 'garden-helper (weather lookup)';
  const response = await fetch(url, { headers, signal });
  if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
  return response.json();
}

/** Turn the service's 12-hour periods into nights, days and warnings. Never throws. */
export function parseForecast(forecastJson, now = new Date()) {
  try {
    const periods = forecastJson.properties.periods
      .map(readPeriod)
      .filter((p) => p && !(p.endsAt <= now.getTime()));
    if (!periods.length) return { ok: false };

    const nights = periods.filter((p) => !p.isDay).map((p) => ({ date: p.date, lowF: p.tempF }));
    const days = periods.filter((p) => p.isDay).map((p) => ({
      date: p.date, highF: p.tempF, rainChance: p.rainChance, summary: p.summary,
    }));

    const today = dateInGarden(now);
    const within = (date, count) => date < addDays(today, count);

    return {
      ok: true,
      fetchedAt: now.toISOString(),
      nights,
      days,
      frost: nights
        .filter((n) => n.lowF <= FROST_F)
        .map((n) => ({ date: n.date, lowF: n.lowF, level: frostLevel(n.lowF) })),
      // Rain at night waters the garden too, so nights count. Snow on its own does not.
      rainSoon: periods.some((p) => within(p.date, 2) && p.rainChance >= RAIN_LIKELY && !isOnlySnow(p.summary)),
      heat: days.some((d) => within(d.date, 3) && d.highF >= HOT_F),
    };
  } catch {
    return { ok: false };
  }
}

function frostLevel(lowF) {
  if (lowF <= HARD_FREEZE_F) return 'hard-freeze';
  return lowF <= FREEZE_F ? 'freeze' : 'frost';
}

/** One period in plain terms, or null if it is missing something we need. */
function readPeriod(period) {
  if (!period || typeof period.isDaytime !== 'boolean') return null;
  const start = /^(\d{4}-\d{2}-\d{2})T(\d{2})/.exec(period.startTime);
  const tempF = toFahrenheit(period);
  if (!start || tempF === null) return null;

  // Times come with the garden's own UTC offset, so the date can be read straight from the text.
  // After midnight the first period is "Overnight": it belongs to the night that began the day before.
  const isDay = period.isDaytime;
  const date = !isDay && Number(start[2]) < 12 ? addDays(start[1], -1) : start[1];
  const chance = period.probabilityOfPrecipitation?.value;
  return {
    isDay,
    date,
    tempF,
    rainChance: typeof chance === 'number' ? chance : null,
    summary: typeof period.shortForecast === 'string' ? period.shortForecast : '',
    endsAt: Date.parse(period.endTime),
  };
}

function toFahrenheit({ temperature, temperatureUnit }) {
  if (typeof temperature !== 'number' || !Number.isFinite(temperature)) return null;
  return Math.round(temperatureUnit === 'C' ? temperature * 9 / 5 + 32 : temperature);
}

function isOnlySnow(summary) {
  return /snow|flurries/i.test(summary) && !/rain|drizzle|storm/i.test(summary);
}

/** 'YYYY-MM-DD' at the garden, whatever time zone this device is in. */
function dateInGarden(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: LOCATION.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

function addDays(ymd, count) {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
