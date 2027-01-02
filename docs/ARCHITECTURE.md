# Garden Helper: how the app is put together

A static website for one home gardener in Terre Haute, Indiana (zone 6a/6b). She opens it on an iPhone
from her home screen. No build step, no framework, no server: plain HTML, CSS and ES modules, hosted on
GitHub Pages. A scheduled GitHub Action sends a weekly email and frost alerts.

The person using it is not technical. Every screen uses plain words, large text and large touch targets.

## Rules for everyone working in this repo

- No build tools and no npm dependencies in the site. Browser code is ES modules loaded straight from `js/`.
  (Only `scripts/` may have its own `package.json` with dependencies.)
- `js/engine/*` and `js/data/*` must be pure: no `document`, `window` or `localStorage`, so Node can import them
  for tests and for the email scripts. `fetch` is allowed (Node 20+ has it).
- All user data goes through `js/store.js`. Never touch `localStorage` directly.
- Privacy: the repo is public. Never add a street address, a person's name, an email address or photos of the
  property. Location is city-level only (`js/location.js`).
- Dates are local calendar dates. Use the helpers in `js/ui.js` (browser) or plain `Date` at local midnight
  (engine). Weeks run Sunday to Saturday.
- Tests: `npm test`, which runs `node --test tests/*.test.js` (Node's built-in runner, no libraries). Name files `tests/<thing>.test.js`.

## Files

```
index.html                 shell: header, <main id="view">, bottom tabs
css/base.css               design tokens + shared components (read it before writing any CSS)
css/views/<view>.css       one file per screen; every class prefixed with the view name (.week-, .yard- …)
js/app.js                  hash router
js/store.js                saved data (localStorage) with update/subscribe/backup, getSaveStatus()
js/save-mark.js            the "Saved" mark in the header and the sheet that says where the garden is kept
js/bed-plants.js           plantsInBed(), eachPlantInBed(), gridIn(): which plant pictures a bed shows
js/backup.js               saveBackupFile() (share sheet or download), backupIsDue(state)
js/ui.js                   h(), mount(), plantIcon(), openSheet(), confirmSheet(), toast(), date helpers
js/location.js             place, zone, frost dates, coordinates
js/data/plant-index.js     canonical list of plant ids, names, categories
js/data/plants.js          PLANTS, getPlant(id), resolvePlant(id, customPlants), plantsInCategory(cat)
js/data/plants/<cat>.js    full plant details per category
js/data/seasonal.js        seasonal jobs that are not tied to one plant (lawn, cleanup, tools …)
js/data/guides.js          soil and how-to guide content
js/engine/schedule.js      turns plants + frost dates into dated tasks
js/engine/recommend.js     matches plants to beds
js/engine/weather.js       National Weather Service forecast → frost and rain warnings
js/engine/ics.js           tasks → calendar (.ics) text
js/engine/companions.js    bad partners sharing a bed: clashesWith(), clashPairs(), clashSentence()
js/engine/soil.js          soil test results → advice and per-plant soil notes
js/views/<view>.js         week, plants, yard, guides, journal, settings
icons/plants/<id>.svg      one cartoon icon per plant, plus _<category>.svg and _sprout.svg fallbacks
scripts/                   Node scripts run by GitHub Actions (weekly email, frost alert, calendar feed)
.github/workflows/         Pages deploy + scheduled jobs
tests/                     node --test
```

## Routes

`#/week` · `#/plants` · `#/plants/library` · `#/plants/library/<plantId>` · `#/plants/mine/<uid>` ·
`#/plants/seed-starting` · `#/yard` · `#/yard/bed/<bedId>` · `#/guides` · `#/guides/<guideId>` · `#/journal` ·
`#/settings`

Each view module exports:

```js
export function render(root, ctx) { … return optionalCleanupFunction; }
// ctx = { route: { name, params: string[] }, store, navigate(hash) }
```

`root` is empty when `render` is called. A view that should refresh when data changes calls
`ctx.store.subscribe(...)` and returns the unsubscribe function as its cleanup. Views may link to each other
with ordinary `<a href="#/…">` links.

**Up next (`#/week`, the "This week" tab).** `js/views/week.js` draws the screen and does the ticking; its pieces are in
`js/views/week/`: `cards.js` (hero, job rows, countdown rows, bed cards), `sheets.js` (one job, a group of jobs),
`groups.js` (three or more watering or picking jobs become one row), `extras.js` (pests, shopping list, print),
`weather.js`, `words.js`, `pictures.js` (job drawings and the ring). `state.settings.upNextView` remembers "By plant"
(`'plant'`, also when missing) or "By bed" (`'bed'`). What is shown comes from `upNext` and `bedsUpNext` in the schedule engine.

- *Late* means the job's last day has passed without a tick. A job she put off, or one already over when she added the
  plant, counts from the day it came back or was added. Missed plant jobs stay for 14 days (`LATE_DAYS`), then go;
  watering, picking, nice-to-do jobs, jobs that come round every week or two, and seasonal jobs do not carry into a new week.
- Inside its window a job is "Ready now"; "Best done by" shows when the last day is within ten days.
- A job in Coming up can be ticked early from its sheet ("I already did this"). It counts under "Done this week" like any
  other. Un-ticking a sowing or planting job puts the plant back a stage (`undoStage`), if the stage still has that day's date.
- A tick is saved at once, but the card stays for a moment so the check is seen to land (not with reduced motion).

## Saved data (`store.getState()`)

```js
{
  version: 1,
  savedAt: ISO time|null,   // set by the store on every successful save
  settings: {
    textSize: 'normal'|'large'|'larger', lastFrost: 'MM-DD'|null, firstFrost: 'MM-DD'|null, onboarded: boolean,
    upNextView: 'plant'|'bed',   // layout of the Up next screen
    iconPerPlant: boolean,  // true (default): a picture for every plant in a bed; false: one per kind. See js/bed-plants.js
    yardHidden: [],         // things she took off the yard sketch: 'outbuilding', 'tree-0', 'tree-1' …
    lastBackupAt: ISO time|null,   // when she last made a backup file
  },
  soilTest: null | { ph, texture, drainageTest, organic, phosphorus, potassium, source, testedOn, notes },   // whole yard; see js/engine/soil.js

  myPlants: [{
    uid,                    // store.uid('mp')
    plantId,                // library id, or a custom plant id ('custom-…')
    bedId: string|null,     // which bed it is in
    status: 'planned'|'started'|'growing'|'done',
                            // "Want to grow" | "Seeds started indoors" | "Growing in the garden" | "Finished for the year"
    startedOn: 'YYYY-MM-DD'|null,   // when seeds were sown indoors (optional)
    plantedOn: 'YYYY-MM-DD'|null,
    established: true,      // optional: she says it has been in the ground two years or more. Also true by itself
                            // once plantedOn is over two years ago (isEstablished in the schedule engine)
    qty: number,            // how many (default 1)
    notes: string,
    extraCare: [reminder],  // optional: her own reminders for this one plant (see below)
    addedOn: 'YYYY-MM-DD',
  }],

  customPlants: [{
    id: 'custom-…', name, category,                       // required; everything else is optional
    sun: ['full'|'part'|'shade'], water: 'low'|'medium'|'high', notes,
    // The rest mirror the library's fields, and are left out until she fills them in:
    lifecycle: 'annual'|'perennial', frost: 'tender'|'half-hardy'|'hardy', drainage: 'well'|'average'|'wet-ok',
    container: boolean, spacingIn: number, heightIn: [min, max], soil: { likes }, tips: [string],
    timing: { transplant | fallPlant | directSow: [a, b], startIndoors?: [a, b] },   // one planting window
    care: [reminder],
  }],

  beds: [{
    id,                     // store.uid('bed')
    name,                   // "Tomato bed", "Front porch pots"
    status: 'existing'|'planned',   // a bed she has, or one she is planning. Missing means 'existing'
    area: 'front'|'back'|'side',
    kind: 'in-ground'|'raised'|'container',
    x, y, w, h,             // position and size on the yard map, in map units (see Yard map)
    sun: 'full'|'part'|'shade',
    drainage: 'well'|'average'|'wet',
    soil: 'clay'|'loam'|'sandy'|'raised-mix'|'unknown',
    soilTest: null | { … },  // this bed's own soil test, same shape as the whole-yard one
    notes: string,
  }],

  tasks: {
    done:    { [taskKey]: 'YYYY-MM-DD' },   // date it was checked off
    snoozed: { [taskKey]: 'YYYY-MM-DD' },   // hidden until this date
  },

  journal: [{ id, date: 'YYYY-MM-DD', text, photo: dataURL|null, plantUid: string|null, bedId: string|null }],
  shopping: [{ id, text, done: boolean }],
}
```

Change data only like this: `store.update((s) => { s.beds.push(bed); })`.

A `reminder` is a care job (see Plant details) that always uses the months form of `when`, plus the day it was written:
`{ id: 'r-…', title, detail, type: 'water'|'feed'|'prune'|'harvest'|'protect'|'plan', when: { months, every }, addedOn: 'YYYY-MM-DD' }`.
`plan` is "Other". When a monthly or one-time reminder is written after that month's turn has passed, the engine moves
that turn to `addedOn`. Reminders in `extraCare` come up at any stage but finished, with `own-<id>` as the job id in
their task keys. `care` on a custom plant follows the same rules as a library plant's.

`timing` on a custom plant is in weeks from the frost dates like the library's, but may hold fractions (4.71) because
`js/views/plants/planting.js` works it out from the dates she picks. Ticking off a sowing or planting job moves a
plant on a stage (`advanceStage` in the schedule engine). `#/plants/mine/<uid>/spot` opens a plant at "Where should it go?".

## Plant details (`js/data/plants/<category>.js`)

Each file exports one array (`VEGETABLES`, `HERBS`, `FRUIT`, `ANNUALS`, `PERENNIALS`, `BULBS`, `SHRUBS`, `TREES`) of
objects in this shape. `id`, `name` and `category` must match `plant-index.js` exactly. All advice is for
zone 6a in west-central Indiana, written in plain, friendly language for a home gardener.

```js
{
  id: 'tomato', name: 'Tomato', category: 'vegetable',
  plural: 'tomatoes',                // optional: the name as it reads mid-sentence for several plants ("Water your tomatoes").
                                     // Give it whenever adding s to the lower-cased name would read wrong: 'okra', 'Swiss chard', 'apple trees'.
  lifecycle: 'annual',               // 'annual' | 'biennial' | 'perennial' (how it behaves in zone 6a)
  blurb: 'One friendly sentence about why you would grow it.',
  sun: ['full'],                     // acceptable light, best first: 'full' (6+ h) | 'part' (3 to 6 h) | 'shade' (under 3 h)
  water: 'medium',                   // 'low' | 'medium' | 'high'
  drainage: 'well',                  // 'well' (needs good drainage) | 'average' | 'wet-ok' (tolerates soggy soil)
  frost: 'tender',                   // 'tender' (killed by frost) | 'half-hardy' (takes a light frost) | 'hardy'
  zones: [3, 10],                    // hardiness range as a perennial; for annuals give the range it is grown in
  spacingIn: 24,                     // inches between plants
  heightIn: [36, 72],                // mature height range in inches
  container: true,                   // grows well in a pot
  soil: {
    ph: [6.2, 6.800],                  // preferred pH range
    likes: 'Rich, loose soil with plenty of compost.',
    prep: ['Step one …', 'Step two …'],   // 2 to 5 short steps for getting the bed ready, mindful of Indiana clay
  },
  timing: {                          // every key optional; null or omitted = not applicable
    startIndoors: [-8, -6],          // weeks relative to average LAST spring frost (negative = before)
    directSow:    [1, 4],            // weeks relative to last frost, sowing seed outdoors
    transplant:   [1, 3],            // weeks relative to last frost, setting plants outdoors
    fallSow:      [-10, -8],         // weeks relative to average FIRST fall frost (second crop)
    fallPlant:    [-6, 2],           // weeks relative to first fall frost (bulbs, garlic, shrubs, dividing)
    daysToHarvest: [60, 85],         // from transplant or sowing; null for ornamentals
    bloomMonths: [6, 7, 8],          // 1 to 12; omit for plants grown only to eat
  },
  care: [                            // recurring and one-off jobs beyond sowing/planting; 3 to 7 per plant
    {
      id: 'stake',                   // unique within the plant
      title: 'Stake or cage your tomatoes',            // imperative, plain words
      detail: 'Put cages in while plants are small so you do not damage roots later.',  // 1 to 2 sentences: how and why
      type: 'support',               // 'water'|'feed'|'prune'|'support'|'protect'|'harvest'|'pest'|'divide'|'cleanup'|'soil'|'mulch'
      when: { rel: 'lastFrost', weeks: [2, 4] },
    },
  ],
  pests: [                           // 0 to 4 most likely problems in Indiana
    { name: 'Tomato hornworm', months: [7, 8], signs: 'Chewed leaves and dark droppings.', action: 'Pick them off by hand.' },
  ],
  companions: ['basil', 'marigold'], // ids from plant-index.js that grow well nearby
  avoid: ['potato'],                 // ids that should not be planted beside it
  family: 'nightshade',              // crop-rotation family for vegetables, else null:
                                     // 'nightshade'|'cucurbit'|'brassica'|'legume'|'allium'|'root'|'leafy'|'corn'|null
  deerResistant: false, rabbitResistant: false,
  pollinators: false,                // good for bees and butterflies
  native: false,                     // native to Indiana
  tips: ['Two or three short practical tips.'],
}
```

### `when`: the three ways to say when a job happens

```js
{ rel: 'lastFrost',  weeks: [a, b] }   // a window of weeks relative to average last spring frost
{ rel: 'firstFrost', weeks: [a, b] }   // relative to average first fall frost
{ months: [6, 7, 8], every: 'week' }   // calendar months 1 to 12; every: 'once' | 'week' | '2weeks' | 'month'
                                       // 'once' = one task at the start of the first listed month
```

Sowing and planting tasks are generated by the engine from `timing`; do not repeat them in `care`.

## Schedule engine (`js/engine/schedule.js`)

```js
/** @returns {{ lastFrost: Date, firstFrost: Date }} for a year, honouring settings overrides */
export function frostDates(year, settings)

/**
 * Every task that falls (wholly or partly) between two dates, for the gardener's own plants plus seasonal jobs.
 * @param {{ start: Date, end: Date, state: object, includeSeasonal?: boolean }} opts   state = store.getState()
 * @returns {Task[]} sorted by priority then start date. Includes done and snoozed tasks, flagged.
 */
export function tasksBetween(opts)

/** { thisWeek: Task[], comingUp: Task[] (next 3 weeks), later: Task[] (next job of plants with nothing sooner), weekStart, weekEnd } */
export function weekPlan(date, state)

/** For the Up next screen: { ready: [{ task, late, doBy }], coming: [{ task, at, snoozed }], done, future, total, weekStart, weekEnd } */
export function upNext(date, state)

/** The same, by place: [{ kind: 'bed'|'none'|'yard', bed, plants, ready, coming, doneCount }], beds in most need first */
export function bedsUpNext(plan, state)

/**
 * Tasks for an email to someone whose plant list we cannot see: timely jobs for common plants in each
 * category plus seasonal jobs. @param {{ start: Date, end: Date, settings?: object }} opts  @returns {Task[]}
 */
export function generalTasksBetween(opts)

/** Rows for the seed-starting calculator: [{ plant, startIndoors: {start,end}|null, directSow, transplant, fallSow, fallPlant }] with real Dates */
export function plantingCalendar(year, plantIds, settings)
```

```js
// Task
{
  key,          // stable string, unique per task occurrence: `${plantUid|'general'|plantId}:${jobId}:${YYYY-MM-DD of start}`
  title,        // "Start tomato seeds indoors"
  detail,       // one or two plain sentences
  type,         // 'sow-indoors'|'sow'|'plant'|'water'|'feed'|'prune'|'support'|'protect'|'harvest'|'pest'|'divide'|'cleanup'|'soil'|'mulch'|'lawn'|'plan'
  plantId,      // or null for seasonal jobs
  plantUid,     // the myPlants entry, or null
  bedId,        // the bed the plant is in, or null
  start, end,   // Dates: the window in which to do it
  source,       // 'plant' | 'seasonal'
  priority,     // 1 = time-critical (sowing, planting, frost protection), 2 = normal, 3 = nice to do
  done,         // boolean, from state.tasks.done
  snoozedUntil, // 'YYYY-MM-DD' | null
}
```

## Recommendations (`js/engine/recommend.js`)

```js
/** How well a plant suits a bed. @returns {{ score: number (0 to 100), reasons: string[], warnings: string[] }} */
export function scorePlantForBed(plant, bed, context)   // context = { bedPlants: plant[] already in that bed, lastYearFamilies: string[] }

/** Best library plants for a bed. @returns [{ plant, score, reasons, warnings }] best first */
export function suggestPlantsForBed(bed, state, { limit = 12, category = null } = {})

/** Best beds for a plant. @returns [{ bed, score, reasons, warnings }] best first */
export function suggestBedsForPlant(plant, state)

/** A first guess at a bed's light from where it sits on the map. @returns 'full'|'part'|'shade' */
export function guessSun(x, y, w, h)
```

## Weather (`js/engine/weather.js`)

```js
/**
 * Forecast from api.weather.gov for LOCATION. Never throws: on failure returns { ok: false }.
 * @returns {{ ok: true, fetchedAt, nights: [{ date: 'YYYY-MM-DD', lowF }], days: [{ date, highF, rainChance, summary }],
 *            frost: [{ date, lowF, level: 'frost'|'freeze'|'hard-freeze' }],   // frost ≤36°F, freeze ≤32°F, hard-freeze ≤28°F
 *            rainSoon: boolean, heat: boolean }}
 */
export async function getForecast()
```

## Calendar (`js/engine/ics.js`)

```js
/** Calendar text (.ics) with one all-day event per task. */
export function tasksToICS(tasks, { name = 'Garden Helper' } = {})
```

## Yard map

The map is an SVG drawn from one set of map units, `560 x 270`, north at the top; one unit ≈ one foot is close enough.
Everything saved or calculated (beds, `YARD`, `SUN_ZONES`, `guessSun`, `guessArea`) uses these north-up units.

**Two ways to draw it.** With 620px or more of room the map is drawn north-up. On anything narrower it is turned a
quarter turn so the whole yard fits a phone: the street along the bottom, the house in the middle, the backyard and
garage at the top (east is up, north is to the left, south is to the right). Only the drawing and the pointer math
change. `js/views/yard/geometry.js` owns the turn: `isPortrait(width)`, `mapToScreen`, `screenToMap`,
`screenDeltaToMap`, `moveOnScreen`, `resizeOnScreen`, `gripCorner` and `resizeToCorner`. Do not swap x and y anywhere
else. Lettering is never turned with the drawing (except "Street" in the north-up map), and the compass always points
to true north. The map opens fitted, with the whole yard in view; zooming scrolls inside the frame.

**Where beds can go.** Anywhere on the lot except the street, the house, the garage and the small outbuilding. The
patio is drawn over the east end of the house and is open to pots. Beds with `status: 'planned'` are drawn lighter with
a dashed outline; a missing status counts as `'existing'` (`isPlanned` in `js/views/yard/words.js`).

**Things she can take off.** The small outbuilding and the trees came from an old photo, so tapping one offers to take
it off the map. `state.settings.yardHidden` holds the ids (`REMOVABLE` in `geometry.js`; read it with
`hiddenThings(state)`). Pass that list as the optional last argument of `guessSun`, `moveRect`, `resizeRect`, `findSpot`
and friends: a hidden outbuilding does not block beds and a hidden tree casts no shade. Putting things back leaves every
bed where it is, even one that now overlaps. `state.settings.yardHintSeen` hides the one-time hint under the map.

**Soil tests.** `#/yard/soil` ("My soil") saves `state.soilTest`; a bed can carry its own in `bed.soilTest`.
`js/engine/soil.js` does the thinking: `effectiveSoil(bed, state)` merges the two (the bed's own results first) and
leaves the yard's test out of pots and raised beds of bagged mix; `soilAdvice`, `phFit`, `plantSoilNote` and
`soilSummary` put it in words. `bedContext` passes the result to the scoring. Advice never gives amounts of lime,
sulfur or fertilizer: it points to the lab report or the label.

**Trees in suggestions.** A bed in the ground can be any size and simply marks the spot for a tree. Trees and fruit
trees are never suggested for pots or raised beds, nor for a spot closer to the house or garage than half the tree's
spread (more for big shade trees). The "All" list only includes them, two at most, when a bed is at least 24 units on
its short side; otherwise they appear under the "Fruit" and "Shrubs and trees" chips.

The front of the house faces **west**; the street runs along the west edge. Fixed features, as rectangles
`x, y, w, h` in north-up map units unless noted:

- Street: `0, 0, 14, 270`. Public sidewalk: `42, 0, 12, 270`.
- House: `118, 76, 268, 122`. Front door on the west wall.
- Patio: `360, 88, 28, 52` (at the east end of the house). Path from the patio east to the garage.
- Garage/shed: `456, 68, 90, 98`.
- Small outbuilding: `410, 174, 30, 32`.
- Gravel drive: `470, 186, 90, 84` (southeast corner).
- Fenced backyard: the ground east and south of the house. Draw the fence as a dashed line around roughly
  `150, 200` → `470, 236` (south strip) and the area between house and garage.
- Trees (circles `cx, cy, r`): `112, 52, 22` (evergreen at the northwest corner of the house), `180, 50, 14`
  and `205, 52, 10` (shrubs by the north wall), `330, 24, 26`, `440, 38, 28`, `50, 240, 34`, `95, 250, 22`,
  `230, 252, 26`.
- Sun: the south side of the house is the sunniest; the north side is in the house's shadow most of the day;
  the west (front) side gets hot afternoon sun; the east side gets gentle morning sun. Trees shade what is near them.

Beds are rectangles the gardener adds, stored in the same units.

## Design

Read `css/base.css` first and use its tokens and components: `.btn`, `.chip`, `.card`, `.notice`, `.marker`,
`.check`, `.field`, `.segmented`, `.empty`, `.section`, `.page-title`, `.page-lede`. Do not redefine them.

- Palette: pale celery paper, deep garden-green ink (never pure black), leaf green for actions, and the
  seed-packet brights for meaning: marigold = sun, periwinkle = water and shade, tomato red = urgent, soil brown = soil.
- Type: Baloo 2 for headings, Atkinson Hyperlegible for everything else. Nothing smaller than `--fs-sm`.
  Sentence case everywhere. No all-caps labels.
- Countdown rings (`.week-ring`) go round a job's picture on the Up next screen: leaf green filling up as the day
  comes (empty at eight weeks), marigold when it is ready, tomato red when it is late. They are only for show
  (`aria-hidden`), so the same thing is always said in words. No streaks, points or badges.
- The plant marker (`.marker`), a white plant label with a pointed end, is the signature element. Use it for
  plants in lists. Keep everything around it quiet.
- Touch targets at least 48px. One column on phones. Works from 360px wide upward.
- Words: write for a gardener, not a programmer. Buttons say what they do ("Add to my plants", "Mark done").
  Empty screens say what to do next. Errors say what happened and how to fix it. No exclamation-mark cheerleading.
- Motion only in answer to a tap. Respect `prefers-reduced-motion`.
