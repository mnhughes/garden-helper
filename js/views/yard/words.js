// Plain-word labels and soil advice for beds.

export const SUN = { full: 'Full sun', part: 'Part sun', shade: 'Shade' };
export const KIND = { 'in-ground': 'In the ground', raised: 'Raised bed', container: 'Pots' };
export const AREA = { front: 'Front yard', back: 'Backyard', side: 'Side' };
export const DRAINAGE = { well: 'Drains well', average: 'Average', wet: 'Stays wet after rain' };
export const SOIL = { clay: 'Heavy clay', loam: 'Loam', sandy: 'Sandy', 'raised-mix': 'Raised-bed mix', unknown: 'Not sure' };

export const STATUS = { existing: 'Already there', planned: 'Planning to add' };

/** Is this bed only an idea so far? Beds saved before there was a choice count as already there. */
export const isPlanned = (bed) => bed.status === 'planned';

const BEFORE_PLANTING = {
  'in-ground': 'Before you plant, lift or smother the grass and pull out the roots of any weeds.',
  raised: 'Before you plant, set the frame level and lay cardboard over the grass inside to smother it.',
  container: 'Before you plant, set the pots where they will stay, because they get heavy once they are full.',
};

export const beforePlanting = (bed) => BEFORE_PLANTING[bed.kind] || BEFORE_PLANTING['in-ground'];

/** Two to five sentences about looking after the soil in this bed. */
export function soilTips(bed) {
  const tips = tipsFor(bed);
  return isPlanned(bed) ? [beforePlanting(bed), ...tips] : tips;
}

function tipsFor(bed) {
  const wet = bed.drainage === 'wet';
  if (bed.kind === 'container') {
    return [
      'Fill pots with bagged potting mix, not soil from the yard, which packs down hard.',
      'Pots dry out fast, so check them every day in summer and water when the top inch feels dry.',
      wet ? 'These stay wet, so make sure each pot has holes in the bottom and is not sitting in a saucer of water.'
        : 'Make sure each pot has holes in the bottom so the roots do not sit in water.',
      'Feed every couple of weeks, because watering washes the plant food out.',
    ];
  }
  const tips = [];
  if (bed.kind === 'raised') {
    tips.push('Top up with an inch or two of compost each spring, because the soil settles over the year.');
    if (bed.soil === 'clay') tips.push('Mix bagged raised-bed soil into the clay so roots can spread and water can drain.');
    else if (bed.soil === 'sandy') tips.push('Compost also helps sandy soil hold on to water.');
    tips.push('Raised beds dry out faster than the ground, so water a little more often in hot weather.');
    if (wet) tips.push('If water still pools here, loosen the ground underneath with a fork or add more height.');
    return tips;
  }
  if (bed.soil === 'clay') {
    tips.push('Spread two to three inches of compost on top and mix it into the top eight inches.');
    tips.push('Wait until a handful of soil crumbles before you dig. Working clay while it is wet makes it set like brick.');
    if (wet) tips.push('Because this spot stays wet, build the soil up into a low mound or use a raised bed so roots do not rot.');
    else tips.push('Do not add sand to clay. It makes the soil harder.');
  } else if (bed.soil === 'sandy') {
    tips.push('Mix in two to three inches of compost each spring so the soil holds water and plant food.');
    tips.push('Water a little more often, and cover bare soil with mulch to keep it from drying out.');
    if (wet) tips.push('Sandy soil that stays wet usually sits low, so raising the bed a few inches will help.');
  } else if (bed.soil === 'loam' || bed.soil === 'raised-mix') {
    tips.push('This is good soil to start with. Add an inch of compost each spring to keep it that way.');
    tips.push('Cover bare soil with two inches of mulch to hold water and keep weeds down.');
    if (wet) tips.push('Because this spot stays wet, raise the soil a few inches or choose plants that like wet feet.');
  } else {
    tips.push('Most yards around here have clay. Squeeze a damp handful: if it makes a sticky ribbon, it is clay.');
    tips.push('Either way, two inches of compost mixed in each spring will help.');
    if (wet) tips.push('Because this spot stays wet, build the soil up a few inches or use a raised bed so roots do not rot.');
    else tips.push('A soil test from your county extension office will tell you exactly what it needs.');
  }
  return tips;
}
