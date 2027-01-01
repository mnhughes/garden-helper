import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getForecast, parseForecast } from '../js/engine/weather.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/forecast-${name}.json`, import.meta.url), 'utf8'));
const period = (over) => ({
  startTime: '2027-04-18T18:00:00-04:00', endTime: '2027-04-19T06:00:00-04:00', isDaytime: false,
  temperature: 50, temperatureUnit: 'F', probabilityOfPrecipitation: { value: 0 }, shortForecast: 'Clear', ...over,
});
const parse = (periods, now = new Date('2027-04-18T12:00:00-04:00')) => parseForecast({ properties: { periods } }, now);

test('reads a recorded response from the weather service', () => {
  const f = parseForecast(fixture('recorded'), new Date('2027-01-01T17:00:00-05:00'));
  assert.equal(f.ok, true);
  assert.equal(f.fetchedAt, '2027-01-01T22:00:00.000Z');
  assert.equal(f.days.length, 7);
  assert.deepEqual(f.days[0], { date: '2027-01-01', highF: 51, rainChance: 0, summary: 'Partly Sunny' });
  assert.deepEqual(f.nights[0], { date: '2027-01-01', lowF: 36 });
  assert.deepEqual(f.frost, [
    { date: '2027-01-01', lowF: 36, level: 'frost' },
    { date: '2027-01-02', lowF: 31, level: 'freeze' },
  ]);
  assert.equal(f.rainSoon, false);
  assert.equal(f.heat, false);
});

test('grades cold nights at 36, 32 and 28 degrees', () => {
  const level = (temperature) => parse([period({ temperature })]).frost[0]?.level;
  assert.deepEqual([37, 36, 33, 32, 29, 28].map(level), [undefined, 'frost', 'frost', 'freeze', 'freeze', 'hard-freeze']);
});

test('finds the frost and freeze nights in a week', () => {
  const spring = parseForecast(fixture('frost'), new Date('2027-04-18T12:00:00-04:00'));
  assert.deepEqual(spring.frost.map((n) => n.date), ['2027-04-18', '2027-04-22']);
  assert.equal(spring.days[4].rainChance, null);
  const fall = parseForecast(fixture('freeze'), new Date('2027-10-10T12:00:00-04:00'));
  assert.deepEqual(fall.frost.map((n) => n.level), ['freeze', 'hard-freeze', 'frost']);
});

test('a night that is already past midnight belongs to the evening it began', () => {
  const now = new Date('2027-04-19T02:00:00-04:00');
  const f = parse([period({ startTime: '2027-04-19T02:00:00-04:00', temperature: 30 })], now);
  assert.equal(f.nights[0].date, '2027-04-18');
});

test('rain counts within two days, by night too, but snow alone does not', () => {
  const rain = fixture('rain');
  assert.equal(parseForecast(rain, new Date('2027-05-09T07:00:00-04:00')).rainSoon, true);
  assert.equal(parseForecast(rain, new Date('2027-05-12T07:00:00-04:00')).rainSoon, false); // next rain is on the 15th
  const wet = (shortForecast, value = 90) => parse([period({ shortForecast, probabilityOfPrecipitation: { value } })]).rainSoon;
  assert.equal(wet('Snow Showers'), false);
  assert.equal(wet('Rain And Snow'), true);
  assert.equal(wet('Rain', 59), false);
  assert.equal(wet('Rain', 60), true);
});

test('heat means 90 degrees within three days', () => {
  const heat = fixture('heat');
  assert.equal(parseForecast(heat, new Date('2027-07-11T07:00:00-04:00')).heat, true);
  assert.equal(parseForecast(heat, new Date('2027-07-15T07:00:00-04:00')).heat, false);
  const later = heat.properties.periods.filter((p) => !['2027-07-12', '2027-07-13'].includes(p.startTime.slice(0, 10)));
  assert.equal(parse(later, new Date('2027-07-11T07:00:00-04:00')).heat, false); // the 14th is too far off
});

test('"today" is the garden\'s date, not the device\'s or UTC', () => {
  // 9 pm on the 10th in Indiana is already the 11th in UTC; the heat on the 13th is then four days away.
  const hot = period({ startTime: '2027-07-13T06:00:00-04:00', endTime: '2027-07-13T18:00:00-04:00', isDaytime: true, temperature: 95 });
  assert.equal(parse([hot], new Date('2027-07-11T01:00:00Z')).heat, false);
});

test('never mistakes a missing temperature for zero degrees', () => {
  assert.deepEqual(parse([period({ temperature: null })]), { ok: false });
  const f = parse([period({ temperature: null }), period({ startTime: '2027-04-19T18:00:00-04:00', endTime: '2027-04-20T06:00:00-04:00' })]);
  assert.equal(f.nights.length, 1);
  assert.deepEqual(f.frost, []);
});

test('bad or outdated data gives { ok: false }', () => {
  for (const bad of [null, undefined, 'x', {}, { properties: {} }, { properties: { periods: [] } }, { properties: { periods: [null, {}] } }]) {
    assert.deepEqual(parseForecast(bad), { ok: false });
  }
  assert.deepEqual(parse([period()], new Date('2027-05-30T12:00:00-04:00')), { ok: false });
});

test('getForecast looks up the forecast address, then reads it', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url, { headers }) => {
    asked.push(url);
    assert.equal(headers.Accept, 'application/geo+json');
    const body = url.includes('/points/')
      ? { properties: { forecast: 'https://api.weather.gov/gridpoints/IND/1,2/forecast' } }
      : { properties: { periods: [period({ endTime: '2999-01-01T00:00:00Z' })] } };
    return { ok: true, json: async () => body };
  });
  assert.equal((await getForecast()).ok, true);
  assert.deepEqual(asked, ['https://api.weather.gov/points/39.47,-87.41', 'https://api.weather.gov/gridpoints/IND/1,2/forecast']);
});

test('getForecast never throws', async (t) => {
  const answers = [
    async () => { throw new TypeError('offline'); },
    async () => ({ ok: false, status: 500, json: async () => ({}) }),
    async () => ({ ok: true, json: async () => { throw new SyntaxError('bad JSON'); } }),
    async () => ({ ok: true, json: async () => ({}) }),
  ];
  for (const answer of answers) {
    const mock = t.mock.method(globalThis, 'fetch', answer);
    assert.deepEqual(await getForecast(), { ok: false });
    mock.mock.restore();
  }
});

test('getForecast gives up after 8 seconds', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
  const waiting = getForecast();
  t.mock.timers.tick(8000);
  assert.deepEqual(await waiting, { ok: false });
});
