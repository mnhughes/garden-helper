import test from 'node:test';
import assert from 'node:assert/strict';
import { tasksToICS } from '../js/engine/ics.js';

const now = new Date(Date.UTC(2026, 3, 1, 12, 30, 5));
const task = (extra = {}) => ({
  key: 'mp-1:transplant:2026-04-25', title: 'Plant tomatoes outside', detail: 'Leave room.', type: 'plant',
  start: new Date(2026, 3, 25), end: new Date(2026, 4, 9), ...extra,
});
const unfold = (ics) => ics.replace(/\r\n[ \t]/g, '');
const values = (ics, name) => unfold(ics).split('\r\n').filter((l) => l.startsWith(`${name}:`) || l.startsWith(`${name};`));

test('has the calendar wrapper and CRLF line endings only', () => {
  const ics = tasksToICS([task()], { name: 'Mom, garden', now });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n|\r[^\n]/.test(ics));
  assert.deepEqual(values(ics, 'X-WR-CALNAME'), ['X-WR-CALNAME:Mom\\, garden']);
  assert.deepEqual(values(ics, 'DTSTAMP'), ['DTSTAMP:20260401T123005Z']);
});

test('one all-day event on the first day, with the do-by date in the description', () => {
  const ics = tasksToICS([task()], { now });
  assert.deepEqual(values(ics, 'DTSTART'), ['DTSTART;VALUE=DATE:20260425']);
  assert.deepEqual(values(ics, 'DTEND'), ['DTEND;VALUE=DATE:20260426']);
  assert.deepEqual(values(ics, 'DESCRIPTION'), ['DESCRIPTION:Leave room.\\n\\nDo it by Saturday\\, May 9.']);
});

test('the end date rolls over months, years and clock changes', () => {
  const end = (y, m, d) => values(tasksToICS([task({ start: new Date(y, m, d), end: new Date(y, m, d) })], { now }), 'DTEND')[0].slice(-8);
  assert.equal(end(2026, 11, 31), '20270101');
  assert.equal(end(2026, 2, 8), '20260309');
  assert.equal(end(2026, 10, 1), '20261102');
});

test('escapes commas, semicolons, backslashes and new lines', () => {
  const ics = tasksToICS([task({ title: 'Water, feed; weed \\ rest', detail: 'One\r\nTwo\nThree' })], { now });
  assert.deepEqual(values(ics, 'SUMMARY'), ['SUMMARY:Water\\, feed\\; weed \\\\ rest']);
  assert.match(values(ics, 'DESCRIPTION')[0], /^DESCRIPTION:One\\nTwo\\nThree\\n/);
});

test('folds lines to 75 bytes without splitting characters', () => {
  const detail = 'Jalapeño 🌶️ plants like heat — give them room. '.repeat(12).trim();
  const ics = tasksToICS([task({ detail })], { now });
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(ics.includes('\r\n '));
  assert.ok(!ics.includes('\ufffd'));
  assert.ok(unfold(ics).includes(detail.replace(/,/g, '\\,')));
});

test('ids are unique and do not change between exports', () => {
  const list = [task(), task({ key: 'mp-2:transplant:2026-04-25' }), task()];
  const ids = values(tasksToICS(list, { now }), 'UID');
  assert.deepEqual(ids, ['UID:mp-1:transplant:2026-04-25@garden-helper', 'UID:mp-2:transplant:2026-04-25@garden-helper']);
  assert.deepEqual(values(tasksToICS([...list].reverse()), 'UID').sort(), ids);
});

test('an empty list is still a calendar', () => {
  assert.match(tasksToICS([]), /^BEGIN:VCALENDAR[\s\S]*END:VCALENDAR\r\n$/);
});
