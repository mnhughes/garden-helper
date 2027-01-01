// Tasks -> calendar text (RFC 5545) that Apple Calendar and Google Calendar can import or subscribe to.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];

const pad = (n) => String(n).padStart(2, '0');
const dateValue = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const nextDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
const stampValue = (d) => `${d.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
const longDate = (d) => `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;

/** Escape a TEXT value. */
function escapeText(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
    // Other control characters are not allowed in calendar text.
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
}

const encoder = new TextEncoder();

/** Lines may be at most 75 bytes; longer ones continue on a new line that starts with a space. */
function fold(line) {
  const out = [];
  let current = '';
  let bytes = 0;
  for (const char of line) { // by character, so an accented letter or emoji is never cut in half
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n');
}

/**
 * Calendar text (.ics) with one all-day event per task, on the day its window opens.
 * `now` is only used for the DTSTAMP; pass it to get identical output every time.
 */
export function tasksToICS(tasks, { name = 'Garden Helper', now = new Date() } = {}) {
  const stamp = stampValue(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Garden Helper//Garden tasks//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
    // How often a subscribed calendar should look for changes. Apple reads the first, others the second.
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    'X-PUBLISHED-TTL:PT12H',
  ];

  const seen = new Set();
  for (const task of tasks) {
    if (seen.has(task.key)) continue; // two events with one UID would confuse calendars
    seen.add(task.key);
    const doBy = task.end > task.start ? `Do it by ${longDate(task.end)}.` : '';
    const description = [task.detail, doBy].filter(Boolean).join('\n\n');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(`${task.key}@garden-helper`)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dateValue(task.start)}`,
      `DTEND;VALUE=DATE:${dateValue(nextDay(task.start))}`,
      `SUMMARY:${escapeText(task.title)}`,
      ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
      'TRANSP:TRANSPARENT', // an all-day reminder should not mark her as busy
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
