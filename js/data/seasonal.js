// Seasonal jobs that are not tied to one plant, for zone 6a west-central Indiana.
// `when` works the same way as in plant care (see docs/ARCHITECTURE.md). Dates follow the frost dates where the
// job depends on the weather, so they move if the gardener changes her frost dates in Settings.
// `categories` limits a job to people who grow something in one of those categories.
// Rough guide with the default dates (last frost April 18, first frost October 15):
//   lastFrost  -14 = Jan 10, -8 = Feb 21, -4 = Mar 21, 0 = Apr 18, 4 = May 16, 8 = Jun 13
//   firstFrost -8 = Aug 20, -4 = Sep 17, 0 = Oct 15, 4 = Nov 12, 8 = Dec 10

const FOOD = ['vegetable', 'herb', 'fruit'];
const SEED_GROWN = ['vegetable', 'herb', 'annual'];
const BORDER = ['perennial', 'shrub', 'bulb'];

export const SEASONAL = [
  // Winter: planning and getting ready
  {
    id: 'plan-garden', type: 'plan', priority: 3, when: { rel: 'lastFrost', weeks: [-15, -12] },
    title: 'Plan this year\'s garden',
    detail: 'Look back at what did well last year and sketch what goes where. Move tomatoes, peppers and potatoes to a different bed each year if you can.',
  },
  {
    id: 'order-seeds', type: 'plan', priority: 2, when: { rel: 'lastFrost', weeks: [-14, -11] }, categories: SEED_GROWN,
    title: 'Check your seeds and order more',
    detail: 'Popular varieties sell out by February. Most leftover seeds keep for two or three years, but buy fresh onion and parsley seed each year.',
  },
  {
    id: 'clean-seed-trays', type: 'cleanup', priority: 3, when: { rel: 'lastFrost', weeks: [-11, -9] }, categories: SEED_GROWN,
    title: 'Wash seed trays and set up a light',
    detail: 'Soak used trays for ten minutes in one part bleach to nine parts water, then rinse well. Seedlings need a bright light a few inches above them, because a window is rarely enough in winter.',
  },
  {
    id: 'sharpen-tools', type: 'cleanup', priority: 3, when: { rel: 'lastFrost', weeks: [-11, -8] },
    title: 'Clean and sharpen your tools',
    detail: 'Scrub off dirt and rust, sharpen pruners and hoes, and wipe the metal with a little oil. Sharp pruners make clean cuts that heal faster.',
  },
  {
    id: 'push-back-heaved', type: 'protect', priority: 3, when: { rel: 'lastFrost', weeks: [-9, -6] }, categories: ['perennial'],
    title: 'Look for plants pushed up by the frost',
    detail: 'Freezing and thawing can lift perennials out of the ground. Press them gently back in and cover the roots with mulch.',
  },
  {
    id: 'dormant-pruning', type: 'prune', priority: 2, when: { rel: 'lastFrost', weeks: [-8, -5] }, categories: ['shrub', 'fruit'],
    title: 'Prune summer-blooming shrubs while they are bare',
    detail: 'Late winter is the time for panicle hydrangeas and other shrubs that bloom on new growth. Leave lilacs, azaleas, forsythia and bigleaf hydrangeas alone, because they already hold this year\'s flower buds. Leave butterfly bush until new growth shows in May.',
  },

  // Early spring
  {
    id: 'soil-test', type: 'soil', priority: 2, when: { rel: 'lastFrost', weeks: [-6, -3] },
    title: 'Test your soil',
    detail: 'A soil test tells you exactly what to add, and is worth doing every three years or so. Mix small scoops from several spots in a bed and send them to a soil lab; the Purdue Extension office for your county can point you to one.',
  },
  {
    id: 'wet-soil', type: 'soil', priority: 2, when: { rel: 'lastFrost', weeks: [-5, -4] },
    title: 'Wait for the soil to dry before you dig',
    detail: 'Digging or walking on wet clay packs it into hard clods that last all year. Squeeze a handful: if it crumbles when you poke it, you can dig, and if it stays in a sticky ball, wait.',
  },
  {
    id: 'cut-back-perennials', type: 'cleanup', priority: 2, when: { rel: 'lastFrost', weeks: [-4, -1] }, categories: ['perennial'],
    title: 'Cut back last year\'s perennial stems',
    detail: 'Cut dead stems down before new growth gets tall. Leaving 12 to 18 inches of hollow stem gives native bees a place to nest.',
  },
  {
    id: 'bed-prep', type: 'soil', priority: 2, when: { rel: 'lastFrost', weeks: [-4, -1] },
    title: 'Add compost to your beds',
    detail: 'Pull any weeds, then spread 1 to 2 inches of compost over the soil once it is dry enough to work. Mix it into the top few inches of empty beds, and just lay it around plants that are already growing.',
  },
  {
    id: 'lawn-crabgrass', type: 'lawn', priority: 3, when: { rel: 'lastFrost', weeks: [-3, 0] },
    title: 'Put down crabgrass preventer if you need it',
    detail: 'The time is right when forsythia is blooming. Skip it anywhere you plan to sow grass seed this spring, because it stops that too.',
  },
  {
    id: 'bulb-foliage', type: 'cleanup', priority: 3, when: { rel: 'lastFrost', weeks: [-1, 1] }, categories: ['bulb'],
    title: 'Snip faded spring flowers but leave the leaves',
    detail: 'Cut off the spent blooms of tulips and daffodils. Let the leaves turn yellow on their own, because they are feeding next year\'s flowers.',
  },
  {
    id: 'divide-spring', type: 'divide', priority: 3, when: { rel: 'lastFrost', weeks: [-2, 1] }, categories: ['perennial'],
    title: 'Divide crowded summer and fall bloomers',
    detail: 'Hostas, daylilies and sedum are easy to split when the new shoots are a few inches tall. Leave spring bloomers and peonies until fall.',
  },
  {
    id: 'lawn-first-mow', type: 'lawn', priority: 3, when: { rel: 'lastFrost', weeks: [-2, 0] },
    title: 'Start mowing, and keep the grass tall',
    detail: 'Set the mower to about 3 inches and never take off more than a third of the height at once. Leave the clippings, because they feed the lawn.',
  },
  {
    id: 'harden-off', type: 'protect', priority: 1, when: { rel: 'lastFrost', weeks: [-1, 2] }, categories: SEED_GROWN,
    title: 'Get indoor seedlings used to the outdoors',
    detail: 'One to two weeks before planting, set seedlings outside in shade for an hour or two, then a little longer and sunnier each day. Bring them in if the night will drop below 50 degrees.',
  },
  {
    id: 'late-frost-watch', type: 'protect', priority: 1, when: { rel: 'lastFrost', weeks: [0, 3] },
    title: 'Keep old sheets ready for a late frost',
    detail: 'The last frost date is only an average, and frost in early May is not rare here. On cold nights, cover tender plants down to the ground before dark and uncover them in the morning.',
  },

  // Late spring
  {
    id: 'prune-spring-bloomers', type: 'prune', priority: 2, when: { rel: 'lastFrost', weeks: [3, 6] }, categories: ['shrub'],
    title: 'Prune spring-blooming shrubs after the flowers fade',
    detail: 'Lilacs, azaleas and forsythia set next year\'s buds over the summer. Prune within a few weeks of blooming, or you will cut those buds off.',
  },
  {
    id: 'mulch', type: 'mulch', priority: 2, when: { rel: 'lastFrost', weeks: [4, 7] },
    title: 'Mulch your beds now the soil is warm',
    detail: 'Spread 2 to 3 inches of shredded bark, straw or leaves to hold in water and keep weeds down. Keep it a couple of inches away from stems and trunks.',
  },
  {
    id: 'pot-care', type: 'water', priority: 2, when: { rel: 'lastFrost', weeks: [5, 7] },
    title: 'Get into a routine with pots and hanging baskets',
    detail: 'Pots dry out much faster than beds and may need water every day once it is hot. Water until it runs out of the bottom, and feed every two weeks.',
  },
  {
    id: 'weeding', type: 'cleanup', priority: 3, when: { months: [5, 6, 7, 8, 9], every: '2weeks' },
    title: 'Pull weeds while they are small',
    detail: 'A few minutes after a rain, when the soil is soft, saves hours later. Get them before they make seeds.',
  },

  // Summer
  {
    id: 'deep-watering', type: 'water', priority: 2, when: { months: [6, 7, 8], every: 'week' },
    title: 'Check if your beds need water',
    detail: 'Most beds need about 1 inch a week, counting rain. Water deeply once or twice in the morning, aiming at the soil instead of the leaves.',
  },
  {
    id: 'lawn-summer', type: 'lawn', priority: 3, when: { rel: 'lastFrost', weeks: [7, 9] },
    title: 'Raise the mower for summer',
    detail: 'Cut at 3 to 4 inches so the grass shades its own roots. Do not fertilize in summer heat, and do not worry if the lawn turns tan in a dry spell, because it usually greens up again.',
  },
  {
    id: 'mums-pinch', type: 'prune', priority: 3, when: { rel: 'lastFrost', weeks: [5, 7] }, categories: ['perennial'],
    title: 'Trim back tall fall bloomers',
    detail: 'Cut asters, mums and tall sedum back by about a third for bushier plants that do not flop over. Stop by early July so they have time to make buds.',
  },
  {
    id: 'japanese-beetles', type: 'pest', priority: 2, when: { months: [7], every: 'week' },
    title: 'Look for Japanese beetles',
    detail: 'These shiny green and copper beetles chew roses, raspberries, beans and zinnias. Knock them into a bucket of soapy water in the morning, and skip the bag traps because they draw in more beetles.',
  },
  {
    id: 'japanese-beetles-first', type: 'pest', priority: 2, when: { rel: 'lastFrost', weeks: [9, 10] },
    title: 'Start watching for the first Japanese beetles',
    detail: 'They usually show up in the second half of June. Picking off the first few each morning helps, because feeding beetles attract others.',
  },
  {
    id: 'deadhead', type: 'prune', priority: 3, when: { months: [6, 7, 8], every: '2weeks' }, categories: ['annual', 'perennial'],
    title: 'Snip off faded flowers',
    detail: 'Many plants keep blooming if you remove the old flowers. In late summer, leave some coneflower and black-eyed Susan seed heads for the birds.',
  },
  {
    id: 'herb-harvest', type: 'harvest', priority: 3, when: { months: [7, 8], every: 'month' }, categories: ['herb'],
    title: 'Cut herbs to use or dry',
    detail: 'Cut in the morning, just before the plants flower, when the flavor is strongest. Take no more than a third of the plant so it can grow back.',
  },
  {
    id: 'fall-garden-plan', type: 'plan', priority: 2, when: { rel: 'firstFrost', weeks: [-13, -11] }, categories: ['vegetable'],
    title: 'Plan a fall vegetable crop',
    detail: 'Lettuce, spinach, radishes and kale all do well in the cooler weather ahead. Clear out finished plants and mix in some compost so a bed is ready.',
  },
  {
    id: 'stop-shrub-feeding', type: 'feed', priority: 3, when: { rel: 'firstFrost', weeks: [-10, -8] }, categories: ['shrub'],
    title: 'Stop feeding shrubs and roses',
    detail: 'Fertilizer now pushes out soft new growth that winter will kill. Keep watering in dry spells, but let them slow down.',
  },

  // Late summer and fall
  {
    id: 'lawn-overseed', type: 'lawn', priority: 2, when: { rel: 'firstFrost', weeks: [-8, -4] },
    title: 'Sow grass seed in thin patches',
    detail: 'Late August to mid September is the best time of year for new grass here. Rake the bare spots, sow a tall fescue or bluegrass mix, and keep the soil damp until it is up.',
  },
  {
    id: 'order-bulbs', type: 'plan', priority: 3, when: { rel: 'firstFrost', weeks: [-7, -5] },
    title: 'Buy spring bulbs while the choice is good',
    detail: 'Tulips, daffodils and crocus go in the ground in October. Pick firm, heavy bulbs, and remember that deer and squirrels leave daffodils alone.',
  },
  {
    id: 'lawn-feed-september', type: 'lawn', priority: 2, when: { months: [9], every: 'once' },
    title: 'Feed the lawn',
    detail: 'This is the most useful feeding of the year for cool-season grass. Follow the rate on the bag, and sweep any spills off the driveway and back onto the grass.',
  },
  {
    id: 'divide-fall', type: 'divide', priority: 3, when: { rel: 'firstFrost', weeks: [-5, -3] }, categories: ['perennial'],
    title: 'Divide crowded spring and early summer bloomers',
    detail: 'Early fall is the time for peonies and other plants that bloomed before July. Finish about a month before the ground freezes and keep them watered.',
  },
  {
    id: 'bring-in-houseplants', type: 'protect', priority: 2, when: { rel: 'firstFrost', weeks: [-4, -2] },
    title: 'Bring houseplants and tender pots inside',
    detail: 'Move them in before nights drop below 50 degrees. Check under the leaves and rinse them off first so you do not bring bugs in too.',
  },
  {
    id: 'first-frost-ready', type: 'protect', priority: 1, when: { rel: 'firstFrost', weeks: [-2, 0] },
    title: 'Get ready for the first frost',
    detail: 'Keep sheets or frost cloth handy to cover tender plants on cold nights. One cold night is often followed by a couple more warm weeks, so covering is worth it.',
  },
  {
    id: 'last-tender-harvest', type: 'harvest', priority: 1, when: { rel: 'firstFrost', weeks: [-1, 0] }, categories: ['vegetable', 'herb'],
    title: 'Pick tender vegetables and basil before frost',
    detail: 'Bring in tomatoes, peppers, squash and basil before the first freezing night. Green tomatoes that have started to change color will ripen on the counter.',
  },
  {
    id: 'plant-spring-bulbs', type: 'plant', priority: 2, when: { rel: 'firstFrost', weeks: [-1, 3] },
    title: 'Plant bulbs for spring flowers',
    detail: 'Plant them about three times as deep as the bulb is tall, pointed end up, in a spot that does not stay soggy. Water once after planting.',
  },
  {
    id: 'clear-vegetable-beds', type: 'cleanup', priority: 2, when: { rel: 'firstFrost', weeks: [0, 3] }, categories: ['vegetable', 'annual'],
    title: 'Clear out plants killed by frost',
    detail: 'Pull up finished vegetables and annual flowers. Compost the healthy ones, and bag anything that had spots, mildew or blight so it does not come back next year.',
  },
  {
    id: 'leaves-to-mulch', type: 'cleanup', priority: 2, when: { rel: 'firstFrost', weeks: [2, 5] },
    title: 'Put fallen leaves to work',
    detail: 'Mow over them and let the bits feed the lawn, or pile them on empty beds and under shrubs. Just do not leave a thick wet layer on the grass.',
  },
  {
    id: 'pollinator-cleanup', type: 'cleanup', priority: 3, when: { rel: 'firstFrost', weeks: [2, 4] }, categories: BORDER,
    title: 'Leave some stems and leaves for the bees and birds',
    detail: 'Cut back only what looked diseased, like peony leaves with dark spots. Seed heads feed birds, and hollow stems and leaves shelter bees and butterflies until spring.',
  },
  {
    id: 'water-before-freeze', type: 'water', priority: 2, when: { rel: 'firstFrost', weeks: [3, 5] }, categories: ['shrub', 'perennial', 'fruit'],
    title: 'Water shrubs before the ground freezes',
    detail: 'If the fall has been dry, give shrubs and anything planted this year a deep soak. Evergreens like boxwood need it most, because they lose water all winter.',
  },
  {
    id: 'drain-hoses', type: 'cleanup', priority: 1, when: { rel: 'firstFrost', weeks: [2, 4] },
    title: 'Drain and put away the hoses',
    detail: 'Unhook hoses from the house before a hard freeze, because a connected hose can make the pipe burst. Shut off the outdoor tap from inside if you have a valve.',
  },
  {
    id: 'lawn-feed-november', type: 'lawn', priority: 3, when: { months: [11], every: 'once' },
    title: 'Give the lawn its last feeding',
    detail: 'Feed once the grass has nearly stopped growing but is still green. It stores the food in its roots and greens up sooner in spring.',
  },
  {
    id: 'clean-pots', type: 'cleanup', priority: 3, when: { rel: 'firstFrost', weeks: [3, 5] },
    title: 'Empty and store your pots',
    detail: 'Clay and ceramic pots crack when wet soil freezes inside them. Tip out the soil, scrub them, and keep them somewhere dry.',
  },
  {
    id: 'winter-mulch', type: 'mulch', priority: 2, when: { rel: 'firstFrost', weeks: [6, 9] }, categories: ['perennial', 'shrub', 'fruit', 'bulb'],
    title: 'Add winter mulch once the ground is frozen',
    detail: 'Cover new perennials, strawberries and the base of roses with a few inches of straw or leaves. Waiting for frozen ground keeps mice out and stops plants being pushed up by thaws.',
  },

  // All winter
  {
    id: 'bird-feeders', type: 'cleanup', priority: 3, when: { months: [12, 1, 2], every: 'month' },
    title: 'Clean and fill the bird feeders',
    detail: 'Scrub feeders with one part bleach to nine parts water, rinse, and let them dry before refilling. Black oil sunflower seed suits the most birds.',
  },
  {
    id: 'snow-and-salt', type: 'protect', priority: 3, when: { months: [12], every: 'once' },
    title: 'Protect plants from snow and salt',
    detail: 'Brush heavy snow off shrubs gently with a broom, pushing upward. Use sand instead of salt near beds, because salt harms plants along walks and the street.',
  },
  {
    id: 'garden-notes', type: 'plan', priority: 3, when: { rel: 'firstFrost', weeks: [4, 6] }, categories: FOOD,
    title: 'Write down how this year went',
    detail: 'Note which plants did well, what had trouble and where things grew while you still remember. It makes next year\'s planning much easier.',
  },
];
