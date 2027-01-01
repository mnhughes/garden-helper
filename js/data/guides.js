// How-to guides for a zone 6a garden in west-central Indiana. Pure data: no DOM, safe to import in Node.
// Each guide: { id, title, summary, group, minutes, sections: [{ heading, body?, steps?, tips? }] }
// `steps` is only for things done in order. `minutes` is worked out from the length at the bottom of this file.

export const GUIDE_GROUPS = ['Soil', 'Planting', 'Through the season'];

const CONTENT = [
  // ---------- Soil ----------
  {
    id: 'know-your-soil',
    title: 'Get to know your soil',
    summary: 'Two simple tests, done with your hands and a bucket of water, that tell you what you are working with.',
    group: 'Soil',
    sections: [
      {
        heading: 'What Indiana clay is like',
        body: [
          'Much of the soil around Terre Haute has a lot of clay in it, though yards vary. Ground near the river can be sandy, and soil around a house is often a mixture left behind by the builders.',
          'Clay is made of very fine particles that pack tightly together. It holds water and plant food well, which is a real advantage in July. The trouble is that it drains slowly, warms up late in spring, sticks to everything when wet and sets hard when dry.',
        ],
      },
      {
        heading: 'The squeeze test',
        body: ['This tells you roughly how much clay you have. Try it in each place you plan to plant, because soil can change from one side of a yard to the other.'],
        steps: [
          'Dig down about 6 inches and take a small handful of soil. Pick out any stones and roots.',
          'Wet it a little at a time and knead it until it feels like putty.',
          'Squeeze it into a ball. If it will not hold together at all, your soil is sandy.',
          'If it holds, push the ball out between your thumb and finger to make a flat ribbon, and let it hang until it breaks.',
          'Measure the ribbon. Under 1 inch means loam, which is an easy mix to garden in. From 1 to 2 inches means a fair amount of clay. Longer than 2 inches means heavy clay.',
        ],
      },
      {
        heading: 'The drainage test',
        body: ['This shows whether roots will sit in water after rain. Do it when the ground is damp but not soaked.', 'Write down what you find on the My soil page in the Yard tab, and the advice will fit your yard.'],
        steps: [
          'Dig a hole about 12 inches deep and 6 to 12 inches wide. Roughen the sides with a fork so they are not smooth.',
          'Fill it with water and let it drain completely. This wets the soil around it. In heavy clay, leave it overnight.',
          'Fill it again and lay a stick across the top. Measure from the stick down to the water.',
          'Measure again after an hour to see how far the water has dropped.',
        ],
        tips: [
          'A drop of about 1 to 3 inches an hour suits most plants.',
          'Less than 1 inch an hour is slow. Use a raised bed or choose plants that like damp soil.',
          'More than 4 inches an hour is fast. Add compost, and expect to water more often.',
        ],
      },
      {
        heading: 'Wait until the soil is ready',
        body: [
          'Digging, tilling or even walking on wet clay squeezes the air out of it. It then dries into hard clods, and the damage can last for years.',
          'Before you dig, squeeze a handful from about 4 inches down and then poke the ball. If it crumbles, go ahead. If it stays in a sticky lump or smears, give it a few more dry days and try again. In a wet spring that can mean waiting into May.',
        ],
      },
    ],
  },
  {
    id: 'soil-test',
    title: 'How to take a soil test',
    summary: 'A lab test takes the guesswork out of feeding your garden. Here is how to collect a good sample and read the results.',
    group: 'Soil',
    sections: [
      {
        heading: 'Why and when',
        body: [
          'A soil test tells you the pH, which is how acid or alkaline your soil is, and how much of the main plant foods it holds. Without one it is easy to spend money on things your soil already has plenty of.',
          'Fall is the best time, because it leaves the winter for changes to work. Early spring is fine too, before you add any fertilizer. Every three years or so is often enough.',
        ],
      },
      {
        heading: 'Collect the sample',
        body: ['You send the soil to a lab, and the lab does the testing. Your county Purdue Extension office can point you to one and explain the results. Check the lab’s own instructions first, including how much soil it wants.'],
        steps: [
          'Use a clean trowel and a clean plastic bucket. A galvanized or brass bucket can throw off the results.',
          'Scrape aside mulch and grass. Take a slice of soil from the surface down to about 6 to 8 inches.',
          'Do the same in 8 to 10 spots scattered around the same bed, and put it all in the bucket.',
          'Break up the lumps, take out stones and roots, and mix it well.',
          'Let it dry on clean paper indoors, without heating it.',
          'Put the amount the lab asks for, often about 2 cups, in its bag or a clean one. Label it with the name of the bed.',
        ],
        tips: [
          'Send separate samples for areas you treat differently, such as the vegetable bed, the front flower bed and the lawn.',
          'Tell the lab what you plan to grow there. Its advice depends on it.',
        ],
      },
      {
        heading: 'Read the results',
        body: [
          'pH runs from 0 to 14, and 7 is neutral. Lower numbers are acid and higher numbers are alkaline. Most vegetables and flowers do well between about 6.0 and 7.0.',
          'Nitrogen (N) makes leafy growth. It washes through the soil quickly, so many basic tests leave it out and give a general recommendation instead.',
          'Phosphorus (P) helps roots, flowers and seeds. Established gardens often have enough already, and the extra can wash into streams.',
          'Potassium (K) keeps plants sturdy and helps them cope with dry spells and cold.',
          'Organic matter is the rotted plant material in your soil. More is usually better for clay, and compost is how you raise it.',
          'Copy your results onto the My soil page in the Yard tab, and the advice will fit your yard.',
        ],
        tips: [
          'Do not spread lime just because a neighbor does. It raises the pH, and many gardens here do not need it.',
          'If the report only gives amounts for a farm field, ask the lab or the Extension office to turn them into amounts for your bed.',
        ],
      },
      {
        heading: 'If your house is older',
        body: ['Homes built before 1978 may have been painted with lead paint, and flakes can stay in the soil close to the walls. Before growing food right beside an older house, ask the lab for a lead test as well. It is usually a separate test. Flowers are a good choice for that spot in the meantime.'],
      },
    ],
  },
  {
    id: 'improve-clay',
    title: 'Improving heavy clay',
    summary: 'Compost, mulch and a little patience will turn sticky clay into soil that is a pleasure to dig.',
    group: 'Soil',
    sections: [
      {
        heading: 'Compost is the answer',
        body: [
          'Compost helps clay particles clump into crumbs, with gaps between them for air, water and roots. Nothing else works as well.',
          'For a bed you are starting, spread 2 to 3 inches of finished compost and mix it into the top 6 to 8 inches. After that, add about an inch a year in spring or fall. You can leave it on the surface, and worms will carry it down.',
        ],
      },
      {
        heading: 'Leave out the sand',
        body: [
          'Adding sand to clay sounds sensible, but it usually makes things worse. Unless you add a huge amount, the clay fills the gaps between the grains and the mixture sets hard.',
          'Gypsum is often sold for clay too. It helps with a salty kind of soil that is rare here, so compost is a better use of your money.',
        ],
      },
      {
        heading: 'Get roots up out of the wet',
        body: ['If water stands after rain, pull the soil into raised rows 6 to 8 inches high with paths between them, or build a raised bed. Raised soil drains sooner and warms up earlier in spring.'],
      },
      {
        heading: 'Keep it covered and keep off it',
        body: [
          'Bare clay gets pounded by rain and then bakes into a crust. Keep 2 to 3 inches of mulch on it during the growing season. Shredded leaves are free and work very well.',
          'Make beds no wider than about 4 feet so you can reach the middle from the sides without stepping in them. A board to stand on spreads your weight if you do have to.',
        ],
      },
      {
        heading: 'Let roots do some of the work',
        body: [
          'A cover crop is something you grow to help the soil rather than to eat. Oats are an easy one to start with. Sow them in an empty bed from mid-August to mid-September. They usually die over the winter here and leave a mat of straw you can plant through in spring.',
          'Cereal rye can be sown later, but it lives through the winter. You have to cut it down and dig it in a few weeks before planting.',
        ],
        tips: [
          'Expect to see a difference after the first year and a big one after three to five.',
          'Never work clay when it is wet. One muddy afternoon can undo a season of improvement.',
        ],
      },
    ],
  },
  {
    id: 'new-bed',
    title: 'Getting a new bed ready',
    summary: 'Turn a patch of lawn into a planting bed, either slowly with cardboard or in a weekend with a spade.',
    group: 'Soil',
    sections: [
      {
        heading: 'Before you start',
        body: [
          'Watch the spot for a day and count the hours of direct sun. Vegetables and most bright flowers want at least 6.',
          'Call 811 or use its website before you dig, even for a garden bed. It is free, and someone will come and mark buried gas, electric and phone lines. Ask at least two full working days ahead. They do not mark lines that belong to you, such as a wire running to a garage.',
          'Stay well away from big trees. Their roots will compete with your plants, and digging can hurt the tree.',
        ],
      },
      {
        heading: 'The easy way: smother the grass in fall',
        body: ['Start in September or October, and the grass will be mostly gone by spring. There is no digging, and the old roots feed the soil.'],
        steps: [
          'Mow the grass as short as you can.',
          'Lay plain brown cardboard over it, with the edges overlapping by at least 6 inches. Take off all tape, labels and staples first.',
          'Soak the cardboard with a hose.',
          'Cover it with 3 to 4 inches of compost, then 2 to 3 inches of shredded leaves or wood chips.',
          'Leave it for the winter. In spring, pull the mulch aside and plant through what is left of the cardboard.',
        ],
        tips: ['This works well for young plants and large seeds. For carrots and other tiny seeds, give the bed a full year first or use a deep layer of compost.'],
      },
      {
        heading: 'The quick way: lift the sod',
        body: ['Sod is the top layer of grass and roots. Lifting it is hard work, but you can plant the same week.'],
        steps: [
          'Check that the soil crumbles in your hand. If it is sticky, wait.',
          'Mark the shape with a hose or string, then cut around it with a sharp spade.',
          'Slice the grass into strips about a foot wide. Slide the spade under each one, about 2 inches down, and roll it up.',
          'Loosen the soil underneath 8 to 10 inches deep with a garden fork.',
          'Spread 2 to 3 inches of compost and mix it into the top 6 to 8 inches.',
          'Rake it level, water it and let it settle for a few days before planting.',
        ],
        tips: ['Stack the strips grass side down in a corner. In a year or so they will have rotted into good soil.'],
      },
      {
        heading: 'Keep the lawn from creeping back',
        body: ['Cut a clean edge around the bed, about 4 inches deep, with a spade or half-moon edger. Touch it up each spring and again in midsummer. Metal, brick or stone edging also helps, as long as it goes a few inches into the ground.'],
      },
    ],
  },
  {
    id: 'raised-beds-pots',
    title: 'Raised beds and pots',
    summary: 'How deep to make them, what to fill them with and how to keep them from drying out.',
    group: 'Soil',
    sections: [
      {
        heading: 'Why they suit clay',
        body: ['A raised bed lifts roots above slow-draining ground, and you choose the soil. It also warms up earlier in spring and is easier on your back. Pots do the same job on a porch or patio.'],
      },
      {
        heading: 'How deep to go',
        body: [
          'These are the depths of loose soil that roots want. In a raised bed with an open bottom, roots can also grow into the ground below if you loosen it first.',
          'About 6 to 8 inches: lettuce, spinach, radishes and most small herbs.',
          'About 10 to 12 inches: green beans, peppers, beets, onions, kale and short carrots.',
          'About 12 to 18 inches: tomatoes, eggplant, cucumbers, zucchini, potatoes and long carrots.',
        ],
        tips: ['Give one full-size tomato a pot that holds at least 10 gallons, or 5 gallons for a small patio type. Bigger pots dry out more slowly.'],
      },
      {
        heading: 'What to fill them with',
        body: [
          'For a raised bed, use about two thirds good topsoil and one third compost. Many garden centers sell a ready-made raised bed mix. Straight compost sinks a lot and can be too rich to grow in by itself.',
          'For pots, always use potting mix. Garden soil packs down in a pot and keeps air from the roots, and clay is the worst of all.',
          'Raised beds sink a little each year. Top them up with an inch or two of compost every spring.',
        ],
      },
      {
        heading: 'Drainage',
        body: [
          'Every pot needs a hole in the bottom. If a pretty pot has none, keep the plant in a plain plastic one and set that inside. Tip out any water that collects.',
          'Skip the layer of gravel. It does not help water drain, and it takes up room the roots could use. A piece of window screen over the hole keeps the soil in.',
        ],
      },
      {
        heading: 'Watering and feeding',
        body: [
          'Push a finger 2 inches into the soil. If it is dry there, water until it runs out of the bottom. In hot July weather a pot can need water every day, and small ones twice. Raised beds need it more often than the ground does, but less often than pots.',
          'All that watering washes plant food away. Feed plants in pots every two weeks or so in summer with a liquid fertilizer, following the label.',
        ],
      },
      {
        heading: 'Choosing materials',
        body: ['Cedar, stone, brick and metal all work well. Pressure-treated lumber sold today is generally considered safe for garden beds. For food, avoid old railroad ties and treated wood made before 2004, which can contain things you do not want in your soil.'],
      },
    ],
  },
  {
    id: 'compost-mulch',
    title: 'Compost and mulch',
    summary: 'Compost feeds the soil and mulch protects it. Here is what to use, how much, and where to keep it away from.',
    group: 'Soil',
    sections: [
      {
        heading: 'What is the difference',
        body: [
          'Compost is plant material that has already rotted into something dark and crumbly. You mix it in or spread it on top to feed the soil.',
          'Mulch is a cover you lay on the surface. It holds in water, keeps weeds down and stops mud from splashing onto leaves, which helps prevent disease.',
        ],
      },
      {
        heading: 'Make your own compost',
        body: [
          'Mix about three parts dry brown material with one part fresh green material. Browns are fallen leaves, straw and torn cardboard. Greens are grass clippings, vegetable peelings, coffee grounds and pulled weeds that have not gone to seed.',
          'Make a pile about 3 feet wide and 3 feet high, and keep it as damp as a wrung-out sponge. Turn it with a fork every week or two for compost in a few months. If you leave it alone it will take about a year.',
          'It is ready when it is dark, smells like earth and you can no longer tell what went in.',
        ],
        tips: [
          'Leave out meat, dairy, grease, pet waste, diseased plants and weeds with seeds.',
          'If the pile smells bad, it is too wet. Mix in dry leaves.',
        ],
      },
      {
        heading: 'Choosing a mulch',
        body: [
          'For vegetables, use shredded leaves or clean straw. Ask for straw rather than hay, because hay is full of seeds.',
          'For shrubs, perennials and around trees, use shredded bark or wood chips.',
          'Grass clippings are fine in thin layers of an inch or less, left to dry between layers. Do not use them if the lawn has been treated with weed killer recently. Check the product label for how long to wait.',
        ],
      },
      {
        heading: 'How thick, and where',
        body: [
          'Spread mulch 2 to 3 inches deep. Thinner lets weeds through, and much thicker can keep air and rain from getting to the roots.',
          'Keep it 2 to 3 inches back from plant stems and at least 3 to 6 inches back from tree trunks. Mulch piled against bark keeps it damp, which invites rot, insects and mice. You should be able to see where the trunk widens at the ground.',
          'In the vegetable garden, wait until the soil has warmed up in late May. Mulch put down too early keeps clay cold.',
        ],
      },
      {
        heading: 'Take care with manure',
        body: [
          'Fresh manure can burn plants and carry germs. Use manure that has been fully composted. If you only have fresh, dig it in during fall, at least four months before you will pick anything.',
          'Some hay and manure carries traces of weed killer from treated pasture, and it can twist and stunt tomatoes and beans. Ask the seller. To check a batch, grow a few bean seeds in a pot of it and see whether the leaves come up normal.',
        ],
      },
    ],
  },
  {
    id: 'acid-lovers',
    title: 'Soil pH for acid-lovers',
    summary: 'What blueberries and azaleas need, and how soil changes the color of some hydrangeas.',
    group: 'Soil',
    sections: [
      {
        heading: 'Why some plants struggle here',
        body: [
          'A few plants can only take up iron and other foods from acid soil. Much of the garden soil in this area is only slightly acid to neutral, so they can starve in ground that suits everything else.',
          'The usual sign is new leaves that turn yellow while the veins stay green.',
        ],
      },
      {
        heading: 'What they like',
        body: [
          'Blueberries: pH 4.5 to 5.2.',
          'Azaleas and rhododendrons: about 4.5 to 6.0.',
          'Most other garden plants: about 6.0 to 7.0. Do not make the whole garden more acid for the sake of a few.',
        ],
      },
      {
        heading: 'Test first, then plan a year ahead',
        body: ['Garden sulfur lowers pH, but soil life has to change it into acid first. That takes months, and only happens while the soil is warm.'],
        steps: [
          'Have the soil tested by a lab the year before you want to plant.',
          'Follow the amount on the lab report. Clay needs more sulfur than sandy soil, and too much can harm roots.',
          'Mix it into the top 6 to 8 inches of the whole bed in spring or early summer.',
          'Test again after about six months to a year, before you plant.',
          'Check the pH every year or two after that. It slowly creeps back up.',
        ],
        tips: [
          'Coffee grounds and pine needles are fine as compost or mulch, but they hardly change the pH.',
          'Tap water here can be hard, which slowly raises pH. Rainwater is better for blueberries.',
          'Do not use lime or wood ashes near these plants. Both raise the pH.',
        ],
      },
      {
        heading: 'The easier way with blueberries',
        body: [
          'In heavy clay, a big pot or a raised bed is often simpler than changing the ground. Use a potting mix made for acid-loving plants, in a pot that holds at least 15 gallons.',
          'Plant two different kinds that bloom together and you will get more and bigger berries. Roots in a pot get colder than roots in the ground, so move pots against a sheltered wall or into an unheated garage for the winter.',
        ],
      },
      {
        heading: 'Hydrangea color',
        body: [
          'Only bigleaf hydrangeas and their close relative, mountain hydrangeas, change color with the soil. White ones such as Annabelle, and the cone-shaped panicle and oakleaf kinds, do not.',
          'Acid soil, below about 5.5, lets the plant take up aluminum and gives blue flowers. Above about 6.5 they are pink. In between you may get purple, or both colors on one plant.',
          'To turn flowers bluer, use a product with aluminum sulfate made for hydrangeas and follow the label exactly. Too much damages roots. Avoid fertilizer high in phosphorus, which blocks aluminum. The change can take a season or more.',
        ],
      },
    ],
  },

  // ---------- Planting ----------
  {
    id: 'seeds-indoors',
    title: 'Starting seeds indoors',
    summary: 'Get a head start on tomatoes, peppers and flowers, with sturdy seedlings instead of spindly ones.',
    group: 'Planting',
    sections: [
      {
        heading: 'Count back from the last frost',
        body: [
          'Seed packets say things like “start 6 to 8 weeks before last frost”. The average last frost in Terre Haute is around the middle of April. Your exact date is in Settings, and the app uses it to work out your planting times.',
          'Peppers and eggplant: start about 8 weeks before.',
          'Tomatoes, broccoli and cabbage: start about 6 weeks before.',
          'Cucumbers, zucchini and pumpkins: start only 2 to 3 weeks before they go outside, or sow them straight into the garden. They dislike having their roots disturbed.',
        ],
        tips: [
          'Starting too early is the most common mistake. A young, stocky plant does better than a tall one that has been stuck in a small pot.',
          'Sow carrots, radishes, beans and peas outside. They do not like to be moved.',
        ],
      },
      {
        heading: 'Sow the seeds',
        steps: [
          'Wash used pots and trays, soak them for 10 minutes in one part bleach to nine parts water, then rinse well. Use bleach in a room with fresh air, and never mix it with other cleaners.',
          'Fill them with fresh seed-starting mix that you have dampened first. Do not use garden soil.',
          'Plant each seed about twice as deep as it is wide. Press very tiny seeds onto the surface without covering them.',
          'Cover the tray loosely with clear plastic and keep it at about 70 to 75 degrees. The top of a refrigerator or a seedling heat mat works well.',
          'As soon as you see green, take off the plastic and move the tray under a light.',
        ],
      },
      {
        heading: 'Give them plenty of light',
        body: [
          'Even a sunny window is rarely bright enough in March, and seedlings grow tall and floppy reaching for it. An ordinary LED shop light works well.',
          'Hang it 2 to 4 inches above the leaves, raise it as they grow, and keep it on for 14 to 16 hours a day. With a strong grow light, use the distance given by the maker. A cheap plug-in timer takes care of the hours.',
        ],
      },
      {
        heading: 'Prevent damping off',
        body: ['Damping off is a disease that makes seedlings pinch at the soil line and fall over. It cannot be cured, but it is easy to avoid. Use clean pots and fresh mix, water from below by pouring it into the tray, let the surface dry a little between waterings, and run a small fan on low nearby.'],
      },
      {
        heading: 'Pot up and feed',
        body: [
          'The first pair of leaves are seed leaves. Once the next set appears, feed once a week with liquid fertilizer mixed at half strength.',
          'When there are two sets of those later leaves, move each seedling into its own 3 or 4 inch pot. Hold it by a leaf and never by the stem, because a broken stem cannot regrow. Tomatoes can be planted deeper than before, up to their lowest leaves.',
        ],
      },
    ],
  },
  {
    id: 'harden-transplant',
    title: 'Hardening off and transplanting',
    summary: 'Help young plants get used to life outside, then settle them into the garden without a setback.',
    group: 'Planting',
    sections: [
      {
        heading: 'What hardening off means',
        body: ['Plants raised indoors have never met real sun or wind. Hardening off is getting them used to it over 7 to 10 days. Skip it and the leaves can scorch white in an afternoon. Plants from a store need it too if they were kept inside a greenhouse.'],
      },
      {
        heading: 'Day by day',
        steps: [
          'Days 1 and 2: put them outside in full shade, out of the wind, for 1 to 2 hours. Bring them back in.',
          'Days 3 and 4: give them 3 to 4 hours, with a little gentle morning sun.',
          'Days 5 and 6: give them 5 to 6 hours, with a few hours of sun.',
          'Days 7 and 8: leave them out all day in the kind of light they will have in the garden.',
          'Days 9 and 10: leave them out day and night, as long as the night stays above 50 degrees for tomatoes, peppers and other warm-weather plants.',
        ],
        tips: ['Check the soil each day. Small pots dry out quickly in wind.'],
      },
      {
        heading: 'When to plant out',
        body: [
          'Broccoli, cabbage, kale, lettuce and onions can take a light frost once hardened off. They can go out 2 to 4 weeks before the average last frost.',
          'Tomatoes, peppers, basil, cucumbers and other warm-weather plants are killed by frost. On the average last frost date there is still about an even chance of another one, so wait 2 to 3 weeks longer. In Terre Haute that is usually the first half of May. Peppers, eggplant and basil are happiest when nights stay above 55.',
        ],
      },
      {
        heading: 'Plant them',
        body: ['Choose a cloudy day or late afternoon, so they have a cool night to recover.'],
        steps: [
          'Water the pots an hour or two beforehand.',
          'Dig a hole about twice as wide as the pot and the same depth.',
          'Push the plant out from below. If the roots circle around, loosen them gently with your fingers.',
          'Set it at the same depth it was growing. Tomatoes are the exception: bury the stem up to the lowest leaves, and it will grow more roots.',
          'Fill in, press lightly and water slowly until the soil is soaked.',
        ],
        tips: [
          'Water every day or two for the first week, then ease off as new growth appears.',
          'A little wilting in the first few days is normal. An upturned box on a stake gives shade if the sun is strong.',
          'Wrap a collar of cardboard around the stems of cabbage and tomatoes, an inch into the soil and 2 inches above it. It stops cutworms, which chew through stems at night.',
        ],
      },
    ],
  },
  {
    id: 'sow-outside',
    title: 'Sowing seeds outside',
    summary: 'Which seeds go straight into the ground, when the soil is warm enough, and how to get them up.',
    group: 'Planting',
    sections: [
      {
        heading: 'Go by the soil, not just the date',
        body: [
          'Cold, wet soil rots seeds. An inexpensive soil thermometer pushed in 2 inches deep in the morning tells you more than the calendar.',
          'Cool-weather seeds such as peas, spinach, lettuce and radishes can start once the soil reaches about 40 to 45 degrees and is dry enough to crumble. That is often late March or early April.',
          'Warm-weather seeds such as beans, sweet corn, cucumbers, zucchini, zinnias and sunflowers want at least 60 degrees and no more frost, usually from early to mid-May. Pumpkins like it nearer 65 or 70.',
        ],
      },
      {
        heading: 'Sow a row',
        steps: [
          'Pull the weeds and rake the top inch or two until it is fine and level.',
          'Draw a shallow groove with a stick or the edge of a hoe. Water it if the soil is dry.',
          'Place the seeds as far apart as the packet says.',
          'Cover them about two to three times as deep as the seed is wide. In clay, go to the shallow end.',
          'Firm the soil gently with your hand so the seeds touch it all around.',
          'Water with a soft spray and mark the row with the name and date.',
        ],
      },
      {
        heading: 'Keep clay from crusting over',
        body: ['Rain can pack the surface of clay into a hard skin that small seedlings cannot break through. Cover the seeds with compost or potting mix instead of garden soil, and keep the surface damp with a light sprinkle every day until they are up. Carrots take two to three weeks, so a board laid over the row helps. Look under it every day and take it away as soon as you see green.'],
      },
      {
        heading: 'Thin them out',
        body: ['Thinning means removing extra seedlings so the rest have room. It feels wasteful, but crowded plants never grow well. When they have two or three leaves, snip the extras off at soil level with scissors. Pulling them can disturb the ones you want to keep.'],
        tips: [
          'Thinnings of lettuce, spinach, beet and radish are good in a salad.',
          'For a longer harvest, sow a short row of lettuce, radishes or beans every two weeks instead of all at once.',
          'Rabbits love new beans, peas and lettuce. Put a low fence of chicken wire around them from the first day.',
        ],
      },
    ],
  },
  {
    id: 'perennials-shrubs-bulbs',
    title: 'Planting perennials, shrubs and bulbs',
    summary: 'Plants that come back every year deserve a good start. The hole and the first year of water matter most.',
    group: 'Planting',
    sections: [
      {
        heading: 'When to plant',
        body: [
          'Perennials are plants that come back each year from the roots. Plant them, and shrubs, in spring from April to early June, or in fall from September to mid-October. Fall planting gives roots about six weeks to settle before the ground freezes.',
          'Spring-flowering bulbs such as tulips and daffodils go in from October to mid-November. Bulbs that flower in summer, such as dahlias and gladiolus, wait until frost is over in May.',
        ],
      },
      {
        heading: 'Perennials and shrubs, step by step',
        steps: [
          'Water the plant well in its pot.',
          'Dig a hole two to three times as wide as the pot, but no deeper than the roots. Wide matters because most roots grow sideways.',
          'Roughen the sides of the hole with a fork. A spade leaves clay smooth and shiny, and roots have trouble getting through.',
          'Slide the plant out. If roots circle the pot, loosen them or make a few shallow cuts down the sides.',
          'Set the top of the root ball level with the ground, or an inch or two higher in heavy clay. Shrubs planted too deep often fail slowly.',
          'Fill in with the same soil you dug out, breaking up lumps. Water halfway through, then finish.',
          'Water again and spread 2 to 3 inches of mulch, kept a few inches away from the stems.',
        ],
      },
      {
        heading: 'Do not fill just the hole with compost',
        body: ['In clay, a hole full of rich, loose soil acts like a bathtub. Water runs in and cannot get out, and the roots stay inside it instead of spreading. Either improve the whole bed before you plant or use the soil you dug out and spread compost on top.'],
      },
      {
        heading: 'Water through the first year',
        body: [
          'New plants live on the small ball of roots they came with. Water every two or three days for the first couple of weeks, then about once a week whenever there has been less than an inch of rain. Check the root ball itself, because it can be dry while the soil around it is damp.',
          'Keep going until the ground freezes, especially for evergreens. Most shrubs need help in dry spells for two years.',
        ],
      },
      {
        heading: 'Bulbs',
        body: [
          'Plant a bulb two to three times as deep as it is tall, measured to the bottom of the hole. That is about 6 inches for tulips and daffodils, and 3 to 4 inches for crocus. In clay, go a little shallower.',
          'Put the pointed end up and the flat or hairy end down. If you cannot tell, lay it on its side and it will find its way.',
          'Bulbs rot in soggy ground, so choose a spot that drains well.',
        ],
        tips: [
          'After the flowers fade, leave the leaves alone until they turn yellow, about six weeks. They are feeding next year’s flowers.',
          'Squirrels and deer love tulips and crocus but leave daffodils alone. Chicken wire laid flat just under the soil keeps squirrels from digging.',
          'Daffodils and many other bulbs are poisonous to dogs and cats if chewed. Keep them out of reach while you work.',
        ],
      },
    ],
  },

  // ---------- Through the season ----------
  {
    id: 'watering',
    title: 'Watering well',
    summary: 'How much, how often and the best time of day, with an easy way to tell when your garden is thirsty.',
    group: 'Through the season',
    sections: [
      {
        heading: 'About an inch a week',
        body: [
          'Most gardens need about 1 inch of water a week in the growing season, counting rain. In hot, dry spells it can be closer to 2 for vegetables. A straight-sided can or a rain gauge in the garden shows how much fell.',
          'An inch of water over a 4 by 8 foot bed is about 20 gallons.',
        ],
      },
      {
        heading: 'Check before you water',
        body: [
          'Push a finger or a trowel 2 to 3 inches into the soil. If it is damp, wait. If it is dry, water. Clay can look dry and cracked on top and still be wet underneath, and too much water kills plants as surely as too little.',
          'Leaves that droop on a hot afternoon and perk up by evening are just coping with the heat. Leaves that are still limp in the morning usually mean the plant needs water, unless the soil is soggy. In that case the roots are short of air.',
        ],
      },
      {
        heading: 'Water deeply, early and low',
        body: [
          'One or two long soaks a week are better than a sprinkle every day. Deep water brings roots down where it stays cooler and damper.',
          'Early morning is best. Less is lost to the sun, and leaves dry quickly, which helps prevent disease. If evening is your only chance, water the soil and keep the leaves dry.',
          'Aim at the ground. A soaker hose, which seeps along its length, does this for you. Lay it under the mulch.',
        ],
        tips: [
          'Clay soaks water up slowly. If it starts to run off, stop for half an hour and then go on.',
          'To see how long your sprinkler or hose takes, set out a few empty tuna cans and time how long it takes to get an inch in them.',
        ],
      },
      {
        heading: 'Who needs extra',
        body: [
          'Seeds and seedlings: a light sprinkle every day until they are growing well.',
          'Pots and hanging baskets: check every day in summer.',
          'Anything planted this year: weekly soaks in dry weather until the ground freezes.',
          'Tomatoes and peppers: keep the water even. Swinging from dry to soaked leads to split fruit and blossom end rot, a dark sunken patch on the bottom of the fruit.',
          'Established herbs such as thyme, sage and oregano, and most native flowers, need far less.',
        ],
      },
    ],
  },
  {
    id: 'frost-protection',
    title: 'Frost and freeze protection',
    summary: 'What 36, 32 and 28 degrees mean for your plants, what to cover them with and what to bring inside.',
    group: 'Through the season',
    sections: [
      {
        heading: 'What the numbers mean',
        body: [
          '36 degrees: frost is possible. Forecasts are for the air about 5 feet up, and on a clear, still night it can be several degrees colder at the ground. Cover tender plants.',
          '32 degrees: a freeze. Basil, tomatoes, peppers, beans, cucumbers, zucchini, impatiens and other tender plants will be badly hurt or killed if they are not covered. Lettuce, peas, kale, broccoli and pansies are usually fine once they are used to the cold.',
          '28 degrees or lower for a few hours: a hard freeze. Covers are usually not enough to save tender plants. Even lettuce can be damaged, and so can open fruit blossoms. Kale, spinach and established perennials normally come through.',
        ],
      },
      {
        heading: 'Cover your plants',
        body: ['A cover works by trapping the warmth that rises from the ground, so it has to reach all the way down.'],
        steps: [
          'Water dry soil earlier in the day. Damp soil holds more warmth than dry soil.',
          'Put in stakes or a tomato cage so the cover will not flatten the plants.',
          'Before sunset, drape an old sheet, a light blanket or garden frost cloth over them, right down to the soil.',
          'Hold the edges down with bricks, boards or soil.',
          'Take covers off in the morning once it is above freezing. Plants can cook underneath on a sunny day.',
        ],
        tips: [
          'Plastic is a poor choice. Leaves freeze where it touches them. If it is all you have, keep it up off the plant.',
          'A bucket or cardboard box with a brick on top is fine for a single plant.',
          'Do not put heaters, candles or lamps under covers. They are a fire risk.',
        ],
      },
      {
        heading: 'What to bring inside',
        body: [
          'Move pots of tender plants into the house or garage for the night. For a light frost, a spot against the house under the porch roof may be enough.',
          'Houseplants that spent the summer outside should come in before nights drop below about 50 degrees, usually in September. Check under the leaves for insects first.',
          'Rosemary rarely lives through an Indiana winter in the ground, so grow it in a pot and bring it in before hard freezes.',
        ],
      },
      {
        heading: 'If frost is coming in fall',
        body: ['Pick tomatoes, peppers, beans, zucchini and basil beforehand. Green tomatoes that have begun to turn pale or pink will ripen on the kitchen counter. Pumpkins should come in before a hard freeze. Leave kale and carrots where they are, as cold makes them sweeter.'],
      },
      {
        heading: 'If plants get caught',
        body: ['Do not prune straight away. Wait a few days to see what is really dead. Perennials and shrubs nipped in spring nearly always grow new leaves. Tomatoes that turned black and mushy down to the ground need replacing.'],
      },
    ],
  },
  {
    id: 'fall-cleanup',
    title: 'Putting the garden to bed in fall',
    summary: 'What to clear away, what to leave for birds and bees, and when to add winter mulch.',
    group: 'Through the season',
    sections: [
      {
        heading: 'Clear these away',
        body: [
          'Pull out dead vegetable plants, especially tomatoes, squash and cucumbers. Diseases and insects spend the winter in them. Pick up fallen fruit too.',
          'Cut back any perennial that was sick this year. That often means peonies, bee balm and garden phlox with spotted or white powdery leaves, and iris leaves, where borers lay their eggs.',
          'Put diseased plants in the trash or yard waste. A home compost pile rarely gets hot enough to kill disease.',
          'Pull weeds now, before they drop seed, and you will have fewer next year.',
        ],
      },
      {
        heading: 'Leave these standing',
        body: [
          'Coneflowers, black-eyed Susans and sunflowers have seeds that goldfinches and other birds eat all winter.',
          'Hollow and pithy stems shelter small native bees. In spring, cut them to different heights, between 8 and 24 inches, and leave the stubble for new bees to nest in.',
          'Ornamental grasses look good in the snow and protect their own roots. Cut them down in late winter.',
          'Leaves under shrubs and trees are a winter home for butterflies, moths and fireflies. Move them off the lawn and into the beds.',
        ],
      },
      {
        heading: 'Do not prune shrubs now',
        body: ['Cutting in early fall can start soft growth that the winter will kill. Lilacs, azaleas and bigleaf hydrangeas have already made next spring’s flower buds, so pruning now removes the flowers. Take off only dead or broken branches.'],
      },
      {
        heading: 'Feed the soil',
        body: ['Once a vegetable bed is empty, spread an inch or two of compost and cover it with shredded leaves. Run the mower over dry leaves to shred them, because whole ones can mat into a soggy layer. Fall is also a good time for a soil test.'],
      },
      {
        heading: 'Add winter mulch after the ground freezes',
        body: [
          'Winter mulch is there to keep the ground cold, not warm. Our winters freeze and thaw over and over, and that can push shallow roots up out of the soil.',
          'Wait until the top inch or two is frozen, usually in December. Then put 2 to 4 inches of straw, shredded leaves or evergreen branches over new perennials and strawberries. Too early and it traps warmth and gives mice a home.',
          'Pull it back little by little in early spring when you see new growth. Garlic is the exception: mulch it soon after planting.',
        ],
      },
      {
        heading: 'Last jobs before winter',
        steps: [
          'Keep watering new shrubs and evergreens in dry weather until the ground freezes.',
          'After the first frost blackens the leaves, dig up dahlias, cannas and gladiolus. Let them dry, then store them somewhere cool that does not freeze.',
          'Put a cylinder of wire mesh around the trunks of young trees to keep rabbits from chewing the bark.',
          'Empty clay and ceramic pots and bring them in so they do not crack.',
          'Drain the hoses, unhook them from the house and store them inside.',
          'Clean the soil off your tools and wipe the metal with a little oil.',
        ],
      },
    ],
  },
];

/** A comfortable, unhurried pace for reading instructions. */
const WORDS_PER_MINUTE = 180;

function readingMinutes(guide) {
  const text = guide.sections
    .flatMap((s) => [s.heading, ...(s.body || []), ...(s.steps || []), ...(s.tips || [])])
    .join(' ');
  return Math.max(1, Math.round(text.split(/\s+/).length / WORDS_PER_MINUTE));
}

export const GUIDES = CONTENT.map((g) => ({ ...g, minutes: readingMinutes(g) }));
