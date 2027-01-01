// Shared by the weekly email and the frost alert: builds the message (HTML and plain text) and sends it.
// The render functions are pure, so tests can call them with made-up tasks and weather.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCATION } from '../../js/location.js';
import { getForecast, parseForecast } from '../../js/engine/weather.js';

const PREVIEW_DIR = fileURLToPath(new URL('../preview/', import.meta.url));
const MAX_TASKS = 12;
const KEPT_FOR_OTHERS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Running a script
// ---------------------------------------------------------------------------

/**
 * Settings for one run, from the command line and the environment.
 *   --dry-run (or DRY_RUN=1)  write a preview instead of sending
 *   --out <folder>            where previews go (default scripts/preview/)
 *   --date YYYY-MM-DD         pretend it is another day
 *   --forecast <file>         use a saved weather service response instead of the live one
 */
export function readOptions(argv = process.argv.slice(2), env = process.env) {
  // GitHub's computers run on UTC. Everything here is about local days at the garden.
  process.env.TZ = LOCATION.timeZone;

  const options = {
    dryRun: ['1', 'true'].includes(env.DRY_RUN), out: PREVIEW_DIR, today: startOfDay(new Date()),
    pretending: false, forecastFile: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run') {
      options.dryRun = true;
    } else if (['--out', '--date', '--forecast'].includes(flag)) {
      const value = argv[i += 1];
      if (!value) throw new Error(`${flag} needs a value after it.`);
      if (flag === '--out') options.out = path.resolve(value);
      if (flag === '--forecast') options.forecastFile = path.resolve(value);
      if (flag === '--date') {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? fromYmd(value) : null;
        if (!date || toYmd(date) !== value) throw new Error('--date must be a real date written as YYYY-MM-DD.');
        options.today = date;
        options.pretending = true;
      }
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
  }
  return options;
}

/** The forecast for a run, trying the live service three times because it has brief outages. */
export async function loadForecast({ today, pretending, forecastFile }) {
  if (forecastFile) {
    const noon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    return parseForecast(JSON.parse(await readFile(forecastFile, 'utf8')), noon);
  }
  // Today's real weather would be wrong in a preview of another day.
  if (pretending) return { ok: false };
  for (let attempt = 1; ; attempt += 1) {
    const forecast = await getForecast();
    if (forecast.ok || attempt === 3) return forecast;
    await new Promise((resolve) => { setTimeout(resolve, attempt * 10000); });
  }
}

/** Address of the app. On GitHub the usual Pages address is worked out if APP_URL is not set. */
export function appUrlFrom(env = process.env) {
  let url = (env.APP_URL || '').trim();
  if (!url && env.GITHUB_REPOSITORY) {
    const [owner, repo] = env.GITHUB_REPOSITORY.toLowerCase().split('/');
    url = repo === `${owner}.github.io` ? `https://${repo}/` : `https://${owner}.github.io/${env.GITHUB_REPOSITORY.split('/')[1]}/`;
  }
  return /^https?:\/\/\S+$/.test(url) ? url : '';
}

/** Names of the required settings that are missing. Never includes their values. */
export function missingSettings(env = process.env) {
  const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_TO'].filter((name) => !(env[name] || '').trim());
  if (!appUrlFrom(env)) missing.push('APP_URL');
  return missing;
}

/** Send the message, or write a preview of it when this is a dry run. */
export async function deliver(message, { name, dryRun, out }, env = process.env) {
  if (dryRun) {
    await mkdir(out, { recursive: true });
    await writeFile(path.join(out, `${name}.html`), message.html);
    await writeFile(path.join(out, `${name}.txt`), message.text);
    console.log(`Preview only, nothing sent. Subject: ${message.subject}`);
    return;
  }

  const missing = missingSettings(env);
  if (missing.length) {
    throw new Error(`Email is not set up yet. Missing: ${missing.join(', ')}. See "Set up the emails" in README.md.`);
  }

  const port = Number(env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port <= 0) throw new Error('SMTP_PORT must be a number, such as 465.');
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST.trim(),
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: env.SMTP_USER.trim(), pass: env.SMTP_PASS },
  });
  const from = (env.MAIL_FROM || env.SMTP_USER).trim();
  let result;
  try {
    result = await transport.sendMail({
      from: from.includes('<') ? from : { name: 'Garden Helper', address: from },
      to: env.MAIL_TO,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  } catch (error) {
    throw new Error(explainMailError(error)); // the original text can contain addresses, so it is not repeated
  }
  if (result.rejected?.length) throw new Error('The email was sent, but at least one address in MAIL_TO was refused. Check its spelling.');
  console.log(`Sent. Subject: ${message.subject}`);
}

function explainMailError({ code, responseCode }) {
  const detail = `(${[code, responseCode].filter(Boolean).join(' ') || 'no code given'})`;
  if (code === 'EAUTH') {
    return `The mail service refused the sign-in ${detail}. Check SMTP_USER and SMTP_PASS. Gmail needs an app password, not the normal one.`;
  }
  if (code === 'EENVELOPE') return `The mail service refused an address ${detail}. Check MAIL_TO and MAIL_FROM.`;
  return `The email could not be sent ${detail}. Check SMTP_HOST and SMTP_PORT, then try again.`;
}

/** Run a script's main function; on failure print one plain line and mark the run as failed. */
export async function run(main) {
  try {
    await main();
  } catch (error) {
    console.error(process.env.GITHUB_ACTIONS ? `::error::${error.message}` : error.message);
    process.exitCode = 1;
  }
}

// ---------------------------------------------------------------------------
// Weekly email
// ---------------------------------------------------------------------------

/**
 * @param {{ tasks: object[], forecast: object, weekStart: Date, weekEnd: Date,
 *           frost: { lastFrost: Date, firstFrost: Date }, appUrl: string }} input
 * @returns {{ subject: string, html: string, text: string }}
 */
export function renderWeeklyEmail({ tasks, forecast, weekStart, weekEnd, frost, appUrl }) {
  const range = `${shortDate(weekStart)} to ${shortDate(weekEnd)}`;
  const chosen = chooseTasks(tasks);
  const first = chosen.filter((t) => t.priority === 1);
  const later = chosen.filter((t) => t.priority !== 1);

  const blocks = [
    { kind: 'lede', text: seasonNote(weekStart, frost) },
    ...weatherBlocks(forecast, weekStart, weekEnd, frost),
  ];
  if (first.length) blocks.push({ kind: 'heading', text: 'Do first' }, taskList(first, weekStart, weekEnd));
  if (later.length) {
    blocks.push({ kind: 'heading', text: first.length ? 'When you have time' : 'This week' }, taskList(later, weekStart, weekEnd));
  }
  if (!chosen.length) {
    blocks.push(
      { kind: 'heading', text: 'A quiet week' },
      { kind: 'text', text: 'Nothing in the garden needs you this week.' },
      { kind: 'text', text: seasonalIdea(weekStart) },
    );
  }
  blocks.push(
    { kind: 'button', text: "Open Garden Helper to see your own plants' tasks", url: appUrl },
  );

  return render({
    subject: `This week in your garden: ${range}`,
    title: 'This week in your garden',
    subtitle: range,
    preview: chosen.length ? chosen.slice(0, 3).map((t) => t.title).join(' · ') : 'A quiet week, and one small idea.',
    blocks,
    footer: `These are general jobs for gardens around ${LOCATION.place}. This email cannot see your plant list, which stays on your phone.`,
  });
}

/**
 * The jobs that fit in one email, most time-critical first: by priority, then by how soon the window closes.
 * In a busy spring week a few places are kept for everyday jobs. Repeated titles are dropped.
 */
export function chooseTasks(tasks, limit = MAX_TASKS) {
  const seen = new Set();
  const sorted = [...tasks]
    .sort((a, b) => a.priority - b.priority || a.end - b.end || a.start - b.start)
    .filter((t) => !seen.has(t.title) && seen.add(t.title));
  const urgent = sorted.filter((t) => t.priority === 1);
  const others = sorted.filter((t) => t.priority !== 1);
  const kept = Math.min(others.length, KEPT_FOR_OTHERS);
  const first = urgent.slice(0, limit - kept);
  return [...first, ...others.slice(0, limit - first.length)];
}

function dueNote({ start, end, type }, weekStart, weekEnd) {
  if (end > weekEnd) return `You have until ${shortDate(end)}.`;
  return start < weekStart && type !== 'protect' ? 'This is the last good week for it.' : '';
}

function taskList(tasks, weekStart, weekEnd) {
  return {
    kind: 'list',
    items: tasks.map((t) => ({
      title: t.title,
      detail: t.detail || '',
      due: dueNote(t, weekStart, weekEnd),
    })),
  };
}

/** One line placing the week in the growing season. */
export function seasonNote(weekStart, { lastFrost, firstFrost }) {
  const toLast = Math.round((lastFrost - weekStart) / DAY_MS / 7);
  const toFirst = Math.round((firstFrost - weekStart) / DAY_MS / 7);
  const last = longDate(lastFrost);
  const first = longDate(firstFrost);

  if (toLast > 0) return `About ${weeks(toLast)} to go until the average last spring frost, ${last}.`;
  if (toLast === 0) return `This is about the time of the average last spring frost, ${last}. A late frost is still possible.`;
  if (toLast >= -3) return `The average last spring frost, ${last}, was about ${weeks(-toLast)} ago. Keep a sheet handy for tender plants, just in case.`;
  if (toFirst > 0) return `About ${weeks(toFirst)} of growing time left before the average first fall frost, ${first}.`;
  if (toFirst === 0) return `This is about the time of the average first fall frost, ${first}.`;
  return `The average first fall frost, ${first}, was about ${weeks(-toFirst)} ago. The garden is settling in for winter.`;
}

/** Weather for the week, most urgent first: frost, then heat, then rain, then the general picture. */
function weatherBlocks(forecast, weekStart, weekEnd, frost) {
  if (!forecast?.ok) return [];
  const thisWeek = ({ date }) => date >= toYmd(weekStart) && date <= toYmd(weekEnd);
  const nights = forecast.nights.filter(thisWeek);
  const days = forecast.days.filter(thisWeek);
  const cold = forecast.frost.filter(thisWeek);
  const blocks = [];

  // In the depths of winter every night freezes, and that is not news.
  const gardening = inFrostSeason(weekEnd, frost);
  if (cold.length && gardening) {
    const coldest = cold.reduce((a, b) => (b.lowF < a.lowF ? b : a));
    const names = joinWords(cold.map((n) => weekday(n.date)));
    const which = cold.length === 1 ? `on ${names} night, with a low of ${coldest.lowF}°F`
      : `on these nights: ${names}. The coldest is ${weekday(coldest.date)}, at ${coldest.lowF}°F`;
    blocks.push({
      kind: 'notice', tone: 'cold', title: coldest.lowF <= 32 ? 'A freeze is coming' : 'Frost is possible',
      text: `It looks likely ${which}. ${coldest.lowF <= 28
        ? 'A sheet is not enough for tender plants at that temperature, so bring pots in.'
        : 'Cover tender plants before dark, or bring pots in.'}`,
    });
  }
  const hot = days.filter((d) => d.highF >= 90);
  if (hot.length) {
    blocks.push({
      kind: 'notice', tone: 'hot', title: 'Hot days ahead',
      text: `Up to ${Math.max(...hot.map((d) => d.highF))}°F on ${joinWords(hot.map((d) => weekday(d.date)))}. Water early in the morning, and check pots every day.`,
    });
  }
  const wet = days.filter((d) => d.rainChance >= 60 && !/snow/i.test(d.summary));
  if (gardening && (wet.length || forecast.rainSoon)) {
    const when = wet.length ? `on ${joinWords(wet.map((d) => weekday(d.date)))}` : 'in the next two days';
    blocks.push({
      kind: 'notice', tone: 'wet', title: 'Rain is likely',
      text: `It should come ${when}. Check the soil with a finger before you water.`,
    });
  }
  if (days.length && nights.length) {
    blocks.push({
      kind: 'text',
      text: `Daytime highs ${span(days.map((d) => d.highF))}, overnight lows ${span(nights.map((n) => n.lowF))}.`,
    });
  }
  return blocks;
}

const IDEAS = {
  1: 'If you feel like planning, look through last year\'s seed packets and write down what you want more of.',
  2: 'To test old seeds, fold ten in a damp paper towel and keep it warm. If six or more sprout, the packet is still good.',
  3: 'On a dry afternoon, clean and sharpen your pruners so they are ready for spring.',
  10: 'Take a few photos of your beds now. They will help you remember what grew where when spring comes.',
  11: 'Scrub your empty pots and store them somewhere dry, so they do not crack in a freeze.',
  12: 'Wipe your hand tools with a little oil to keep rust off them over the winter.',
};

function seasonalIdea(date) {
  return IDEAS[date.getMonth() + 1] || 'Take a slow walk around the garden and note one thing you would like to change.';
}

// ---------------------------------------------------------------------------
// Frost alert
// ---------------------------------------------------------------------------

/** True from 1 week before the average last spring frost to 3 weeks after the average first fall frost.
 *  Earlier in spring, frosty nights are normal and nothing tender is outside yet, so alerts would only be noise. */
export function inFrostSeason(date, { lastFrost, firstFrost }) {
  return date >= addDays(lastFrost, -7) && date <= addDays(firstFrost, 21);
}

/** The cold nights to warn about: tonight, tomorrow night, or both. */
export function upcomingFrost(forecast, today) {
  if (!forecast?.ok) return [];
  const dates = [toYmd(today), toYmd(addDays(today, 1))];
  return forecast.frost.filter((n) => dates.includes(n.date));
}

const COLD = {
  frost: {
    word: 'Frost',
    meaning: 'Frost can settle on leaves even when the air stays a little above freezing.',
    pots: 'Bring pots of tender plants inside, or move them against the house under cover.',
    fine: 'Peas, onions, lettuce, kale, spinach, pansies and established perennials do not need a cover.',
  },
  freeze: {
    word: 'Freeze',
    meaning: 'This is cold enough to kill tender plants that are left uncovered.',
    pots: 'Bring pots of tender plants inside. A cover is not enough for them on a night this cold.',
    fine: 'Kale, spinach, cabbage, pansies and established perennials can stay uncovered. Cover lettuce if you want to be safe.',
  },
  'hard-freeze': {
    word: 'Hard freeze',
    meaning: 'This is cold enough to kill tender plants even under a sheet, and to damage some hardy ones.',
    pots: 'Bring in every pot you want to keep. Roots in pots get much colder than roots in the ground.',
    fine: 'Established perennials, shrubs, garlic and spring bulbs will come through. Kale and spinach usually do too, and a cover helps.',
  },
};

/**
 * @param {{ nights: {date: string, lowF: number, level: string}[], today: Date,
 *           frost: { lastFrost: Date, firstFrost: Date }, appUrl: string }} input
 *        nights: from upcomingFrost(), soonest first, at least one
 */
export function renderFrostEmail({ nights, today, frost, appUrl }) {
  const night = nights[0];
  const coldest = nights.reduce((a, b) => (b.lowF < a.lowF ? b : a));
  const advice = COLD[coldest.level];
  const when = nightName(night, today);
  const title = `${COLD[night.level].word} ${when}`;
  const isFall = today > addDays(frost.lastFrost, 90);

  const steps = [];
  if (isFall) {
    steps.push(coldest.level === 'frost'
      ? { title: 'Pick what is ripe', detail: 'Bring in ripe tomatoes, peppers, squash and basil before dark.' }
      : { title: 'Pick the tender crops', detail: 'Bring in tomatoes, peppers, squash and basil before dark, even if they are not quite ready. Green tomatoes ripen indoors.' });
  }
  steps.push(
    { title: 'Water the soil before evening', detail: 'Damp soil holds warmth better than dry soil. Keep the water off the leaves.' },
    {
      title: 'Cover tender plants before dark',
      detail: `Use old sheets or frost cloth over ${isFall ? 'tomatoes, peppers, basil and summer flowers' : 'tomatoes, peppers, basil, annual flowers and anything you planted out recently'}. Let the cover reach the ground and weigh down the edges. Plastic should not touch the leaves.`,
    },
    { title: 'Take care of pots', detail: advice.pots },
    { title: 'Uncover in the morning', detail: 'Take the covers off once it is above freezing, so plants get light and do not overheat.' },
  );

  const second = nights[1];
  return render({
    subject: `${title}: low of ${night.lowF}°F`,
    title,
    subtitle: `Expected low: ${night.lowF}°F`,
    preview: 'Cover tender plants before dark and bring pots in.',
    blocks: [
      {
        kind: 'notice', tone: 'cold', title: `${capitalise(when)}, ${longDate(fromYmd(night.date))}: ${night.lowF}°F`,
        text: [
          second && `${capitalise(nightName(second, today))} looks cold too, with a low of ${second.lowF}°F.`,
          advice.meaning,
          today < addDays(frost.lastFrost, 7) && 'If your tender plants are still indoors, leave them there and you are all set.',
        ].filter(Boolean).join(' '),
      },
      { kind: 'heading', text: 'What to do' },
      { kind: 'list', items: steps },
      { kind: 'heading', text: 'What is fine without a cover' },
      { kind: 'text', text: advice.fine },
      { kind: 'button', text: 'Open Garden Helper', url: appUrl },
    ],
    footer: `Based on the National Weather Service forecast for ${LOCATION.place}. Low spots can be a few degrees colder.`,
  });
}

function nightName({ date }, today) {
  return date === toYmd(today) ? 'tonight' : `${weekday(date)} night`;
}

// ---------------------------------------------------------------------------
// Turning blocks into HTML and plain text
// ---------------------------------------------------------------------------

const INK = '#1E3A2B';
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const TEXT = `margin:0 0 16px;font-size:18px;line-height:1.5;color:${INK};`;
const TONES = { cold: ['#FBDDD7', '#E2503A'], hot: ['#FCEBC2', '#F2B632'], wet: ['#DFE7F7', '#7F95D6'] };

function render({ subject, title, subtitle, preview, blocks, footer }) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#EEF4E6;${FONT}color:${INK};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview)}</div>
<div style="background-color:#EEF4E6;padding:16px 8px;">
<div style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border-radius:14px;overflow:hidden;">
<div style="background-color:#2F7D4F;padding:24px 20px;">
<h1 style="margin:0;font-size:27px;line-height:1.2;font-weight:700;color:#FFFFFF;">${escapeHtml(title)}</h1>
<p style="margin:6px 0 0;font-size:19px;line-height:1.4;color:#FFFFFF;">${escapeHtml(subtitle)}</p>
</div>
<div style="padding:22px 20px 12px;">
${blocks.map(blockToHtml).join('\n')}
</div>
</div>
<p style="max-width:560px;margin:16px auto 8px;padding:0 12px;font-size:17px;line-height:1.5;color:${INK};">${escapeHtml(footer)}</p>
</div>
</body>
</html>
`;
  const text = `${[`${title}\n${subtitle}`, ...blocks.map(blockToText), footer].join('\n\n')}\n`;
  return { subject, html, text };
}

function blockToHtml(block) {
  const text = escapeHtml(block.text);
  switch (block.kind) {
    case 'heading':
      return `<h2 style="margin:26px 0 14px;font-size:23px;line-height:1.25;font-weight:700;color:${INK};">${text}</h2>`;
    case 'notice': {
      const [fill, edge] = TONES[block.tone];
      return `<div style="margin:0 0 14px;padding:14px 16px;background-color:${fill};border:2px solid ${edge};border-radius:12px;font-size:18px;line-height:1.5;color:${INK};"><strong>${escapeHtml(block.title)}</strong><br>${text}</div>`;
    }
    case 'list':
      return block.items.map((item) => `<div style="margin:0 0 18px;font-size:18px;line-height:1.5;color:${INK};"><strong>${escapeHtml(item.title)}</strong>${
        item.detail ? `<br>${escapeHtml(item.detail)}` : ''}${
        item.due ? `<br><span style="color:#2F7D4F;font-weight:600;">${escapeHtml(item.due)}</span>` : ''}</div>`).join('\n');
    case 'button':
      return `<p style="margin:28px 0 16px;"><a href="${escapeHtml(block.url)}" style="display:block;padding:16px 18px;background-color:#2F7D4F;border-radius:12px;font-size:18px;line-height:1.35;font-weight:700;text-align:center;text-decoration:none;color:#FFFFFF;">${text}</a></p>`;
    default:
      return `<p style="${TEXT}">${text}</p>`;
  }
}

function blockToText(block) {
  switch (block.kind) {
    case 'heading': return `${block.text}\n${'-'.repeat(block.text.length)}`;
    case 'notice': return `${block.title}\n${block.text}`;
    case 'list':
      return block.items.map((item) => `* ${item.title}${
        [item.detail, item.due].filter(Boolean).map((line) => `\n  ${line}`).join('')}`).join('\n\n');
    case 'button': return `${block.text}:\n${block.url}`;
    default: return block.text;
  }
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// ---------------------------------------------------------------------------
// Dates and words
// ---------------------------------------------------------------------------

export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The same local midnight, some days later. Safe across daylight saving changes. */
export function addDays(date, count) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

function toYmd(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function fromYmd(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const shortDate = (date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const longDate = (date) => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const weekday = (ymd) => fromYmd(ymd).toLocaleDateString('en-US', { weekday: 'long' });
const weeks = (n) => (n === 1 ? '1 week' : `${n} weeks`);
const capitalise = (s) => s[0].toUpperCase() + s.slice(1);

function span(numbers) {
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  return low === high ? `around ${low}°F` : `from ${low} to ${high}°F`;
}

function joinWords(words) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
