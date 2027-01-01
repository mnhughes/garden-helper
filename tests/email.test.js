import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseForecast } from '../js/engine/weather.js';
import {
  appUrlFrom, chooseTasks, deliver, inFrostSeason, missingSettings, renderFrostEmail, renderWeeklyEmail, seasonNote, upcomingFrost,
} from '../scripts/lib/email.mjs';

const forecast = (name, now) => parseForecast(
  JSON.parse(readFileSync(new URL(`./fixtures/forecast-${name}.json`, import.meta.url), 'utf8')), new Date(now),
);
const frost = { lastFrost: new Date(2027, 3, 18), firstFrost: new Date(2027, 9, 15) };
const appUrl = 'https://example.com/garden/?a=1&b=2';
const task = (title, priority, end = new Date(2027, 3, 24), over = {}) => ({
  key: title, title, detail: `How to: ${title}.`, priority, start: new Date(2027, 3, 18), end, ...over,
});
const weekly = (over) => renderWeeklyEmail({
  tasks: [task('Sow beans', 1), task('Edge the beds', 3)], forecast: { ok: false },
  weekStart: new Date(2027, 3, 18), weekEnd: new Date(2027, 3, 24), frost, appUrl, ...over,
});

test('weekly email has the subject, both lists and the button', () => {
  const { subject, html, text } = weekly();
  assert.equal(subject, 'This week in your garden: Apr 18 to Apr 24');
  for (const body of [html, text]) {
    for (const words of ['Do first', 'Sow beans', 'How to: Sow beans.', 'When you have time', 'Edge the beds']) assert.ok(body.includes(words), words);
    assert.ok(body.indexOf('Sow beans') < body.indexOf('When you have time'));
  }
  assert.ok(html.includes('href="https://example.com/garden/?a=1&#38;b=2"'));
  assert.ok(text.includes(appUrl));
});

test('weekly email leaves out the weather when there is none', () => {
  assert.ok(!weekly().html.includes('°F'));
});

test('weekly email puts frost before rain', () => {
  const { text } = weekly({ forecast: forecast('frost', '2027-04-18T07:00:00-04:00') });
  assert.match(text, /Frost is possible\nIt looks likely on these nights: Sunday and Thursday\. The coldest is Sunday, at 35°F\./);
  assert.match(text, /Rain is likely\nIt should come on Wednesday\./);
  assert.ok(text.indexOf('Frost is possible') < text.indexOf('Rain is likely'));
  assert.ok(text.includes('Daytime highs from 55 to 67°F, overnight lows from 35 to 48°F.'));
});

test('weekly email mentions heat', () => {
  const { text } = weekly({
    forecast: forecast('heat', '2027-07-11T07:00:00-04:00'), weekStart: new Date(2027, 6, 11), weekEnd: new Date(2027, 6, 17),
  });
  assert.ok(text.includes('Up to 95°F on Monday, Tuesday and Wednesday.'));
});

test('weekly email does not warn about frost in midwinter', () => {
  const { text } = weekly({
    forecast: forecast('recorded', '2027-01-01T17:00:00-05:00'), weekStart: new Date(2026, 11, 27), weekEnd: new Date(2027, 0, 2),
  });
  assert.ok(!text.includes('Frost is possible') && !text.includes('A freeze is coming'));
});

test('a week with no jobs still gets a friendly note', () => {
  const { html, text } = weekly({ tasks: [], weekStart: new Date(2027, 0, 17), weekEnd: new Date(2027, 0, 23) });
  assert.ok(text.includes('A quiet week') && text.includes('seed packets'));
  assert.ok(!html.includes('Do first'));
});

test('at most 12 jobs, soonest deadline first, no repeats', () => {
  const tasks = [task('Later', 1, new Date(2027, 4, 9)), task('Soon', 1), task('Soon', 1)];
  for (let i = 0; i < 20; i += 1) tasks.unshift(task(`Extra ${i}`, 2));
  const chosen = chooseTasks(tasks);
  assert.equal(chosen.length, 12);
  assert.deepEqual(chosen.slice(0, 2).map((t) => t.title), ['Soon', 'Later']);
});

test('a flood of urgent jobs still leaves room for three others', () => {
  const tasks = Array.from({ length: 20 }, (_, i) => task(`Sow ${i}`, 1));
  for (let i = 0; i < 5; i += 1) tasks.push(task(`Tidy ${i}`, 2));
  assert.deepEqual(chooseTasks(tasks).map((t) => t.priority), [...Array(9).fill(1), 2, 2, 2]);
  assert.equal(chooseTasks(tasks.slice(0, 20)).length, 12);
});

test('says how long there is left for a job', () => {
  const start = new Date(2027, 3, 4);
  const { text } = weekly({ tasks: [task('Ends later', 1, new Date(2027, 4, 2)), task('Ends now', 1, new Date(2027, 3, 21), { start })] });
  assert.ok(text.includes('You have until May 2.') && text.includes('This is the last good week for it.'));
});

test('dynamic text is escaped, and nothing remote is loaded', () => {
  const { html } = weekly({ tasks: [task('<script>alert("x")</script> & co', 1, undefined, { detail: '<img src=x>' })] });
  assert.ok(!html.includes('<script') && !html.includes('<img'));
  assert.doesNotMatch(html, /url\(|<link|@import|<style/);
});

test('season note follows the year', () => {
  const note = (m, d) => seasonNote(new Date(2027, m - 1, d), frost);
  assert.match(note(3, 14), /^About 5 weeks to go until the average last spring frost, April 18/);
  assert.match(note(4, 18), /about the time of the average last spring frost/);
  assert.match(note(4, 25), /was about 1 week ago/);
  assert.match(note(7, 11), /^About 14 weeks of growing time left/);
  assert.match(note(11, 21), /settling in for winter/);
});

test('frost season runs from 1 week before last frost to 3 weeks after first frost', () => {
  const inside = (m, d) => inFrostSeason(new Date(2027, m - 1, d), frost);
  assert.deepEqual([inside(4, 10), inside(4, 11), inside(7, 1), inside(11, 5), inside(11, 6)], [false, true, true, true, false]);
});

const frostEmail = (name, today) => {
  const day = `2027-${String(today.getMonth() + 1).padStart(2, '0')}-${today.getDate()}`;
  const nights = upcomingFrost(forecast(name, `${day}T15:00:00-04:00`), today);
  return renderFrostEmail({ nights, today, frost, appUrl });
};

test('frost email for tonight in spring', () => {
  const { subject, text } = frostEmail('frost', new Date(2027, 3, 18));
  assert.equal(subject, 'Frost tonight: low of 35°F');
  assert.ok(text.includes('Cover tender plants before dark') && text.includes('What is fine without a cover'));
  assert.ok(!text.includes('Pick'));
});

test('frost email for tonight and tomorrow in fall follows the colder night', () => {
  const { subject, text } = frostEmail('freeze', new Date(2027, 9, 10));
  assert.equal(subject, 'Freeze tonight: low of 31°F');
  assert.ok(text.includes('Monday night looks cold too, with a low of 27°F.'));
  assert.ok(text.includes('Green tomatoes ripen indoors.') && text.includes('even under a sheet'));
});

test('frost email for tomorrow night only', () => {
  const { subject } = frostEmail('frost', new Date(2027, 3, 21));
  assert.equal(subject, 'Frost Thursday night: low of 36°F');
});

test('no frost email when the cold is further off or the forecast is missing', () => {
  assert.deepEqual(upcomingFrost(forecast('frost', '2027-04-19T15:00:00-04:00'), new Date(2027, 3, 19)), []);
  assert.deepEqual(upcomingFrost({ ok: false }, new Date(2027, 3, 19)), []);
});

test('names missing settings without showing any values', async () => {
  const env = { SMTP_USER: 'secret-user', SMTP_PASS: 'secret-pass' };
  assert.deepEqual(missingSettings(env), ['SMTP_HOST', 'MAIL_TO', 'APP_URL']);
  await assert.rejects(deliver(weekly(), { dryRun: false }, env), (error) => {
    assert.match(error.message, /Missing: SMTP_HOST, MAIL_TO, APP_URL/);
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
});

test('works out the usual GitHub Pages address', () => {
  assert.equal(appUrlFrom({ GITHUB_REPOSITORY: 'Someone/garden-helper' }), 'https://someone.github.io/garden-helper/');
  assert.equal(appUrlFrom({ APP_URL: 'https://example.com', GITHUB_REPOSITORY: 'a/b' }), 'https://example.com');
  assert.equal(appUrlFrom({ APP_URL: 'javascript:alert(1)' }), '');
});
