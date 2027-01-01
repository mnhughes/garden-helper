// The canonical list of plants in the library: id, display name and category.
// The id is also the icon file name (icons/plants/<id>.svg) and the key used in saved data,
// so ids never change once shipped. Full details for each plant live in js/data/plants/<file>.js.

export const CATEGORIES = [
  { id: 'vegetable', label: 'Vegetables', file: 'vegetables.js' },
  { id: 'herb', label: 'Herbs', file: 'herbs.js' },
  { id: 'fruit', label: 'Fruit', file: 'fruit.js' },
  { id: 'annual', label: 'Annual flowers', file: 'annuals.js' },
  { id: 'perennial', label: 'Perennials', file: 'perennials.js' },
  { id: 'bulb', label: 'Bulbs', file: 'bulbs.js' },
  { id: 'shrub', label: 'Shrubs and vines', file: 'shrubs.js' },
];

export const PLANT_INDEX = [
  // Vegetables (20)
  { id: 'tomato', name: 'Tomato', category: 'vegetable' },
  { id: 'pepper', name: 'Pepper', category: 'vegetable' },
  { id: 'cucumber', name: 'Cucumber', category: 'vegetable' },
  { id: 'zucchini', name: 'Zucchini', category: 'vegetable' },
  { id: 'green-bean', name: 'Green bean', category: 'vegetable' },
  { id: 'pea', name: 'Pea', category: 'vegetable' },
  { id: 'lettuce', name: 'Lettuce', category: 'vegetable' },
  { id: 'spinach', name: 'Spinach', category: 'vegetable' },
  { id: 'kale', name: 'Kale', category: 'vegetable' },
  { id: 'carrot', name: 'Carrot', category: 'vegetable' },
  { id: 'radish', name: 'Radish', category: 'vegetable' },
  { id: 'beet', name: 'Beet', category: 'vegetable' },
  { id: 'onion', name: 'Onion', category: 'vegetable' },
  { id: 'garlic', name: 'Garlic', category: 'vegetable' },
  { id: 'potato', name: 'Potato', category: 'vegetable' },
  { id: 'sweet-corn', name: 'Sweet corn', category: 'vegetable' },
  { id: 'pumpkin', name: 'Pumpkin', category: 'vegetable' },
  { id: 'broccoli', name: 'Broccoli', category: 'vegetable' },
  { id: 'cabbage', name: 'Cabbage', category: 'vegetable' },
  { id: 'eggplant', name: 'Eggplant', category: 'vegetable' },

  // Herbs (10)
  { id: 'basil', name: 'Basil', category: 'herb' },
  { id: 'parsley', name: 'Parsley', category: 'herb' },
  { id: 'cilantro', name: 'Cilantro', category: 'herb' },
  { id: 'dill', name: 'Dill', category: 'herb' },
  { id: 'chives', name: 'Chives', category: 'herb' },
  { id: 'mint', name: 'Mint', category: 'herb' },
  { id: 'oregano', name: 'Oregano', category: 'herb' },
  { id: 'thyme', name: 'Thyme', category: 'herb' },
  { id: 'rosemary', name: 'Rosemary', category: 'herb' },
  { id: 'sage', name: 'Sage', category: 'herb' },

  // Fruit (3)
  { id: 'strawberry', name: 'Strawberry', category: 'fruit' },
  { id: 'raspberry', name: 'Raspberry', category: 'fruit' },
  { id: 'blueberry', name: 'Blueberry', category: 'fruit' },

  // Annual flowers (10)
  { id: 'marigold', name: 'Marigold', category: 'annual' },
  { id: 'zinnia', name: 'Zinnia', category: 'annual' },
  { id: 'petunia', name: 'Petunia', category: 'annual' },
  { id: 'impatiens', name: 'Impatiens', category: 'annual' },
  { id: 'sunflower', name: 'Sunflower', category: 'annual' },
  { id: 'cosmos', name: 'Cosmos', category: 'annual' },
  { id: 'geranium', name: 'Geranium', category: 'annual' },
  { id: 'begonia', name: 'Begonia', category: 'annual' },
  { id: 'nasturtium', name: 'Nasturtium', category: 'annual' },
  { id: 'pansy', name: 'Pansy', category: 'annual' },

  // Perennials (13)
  { id: 'coneflower', name: 'Purple coneflower', category: 'perennial' },
  { id: 'black-eyed-susan', name: 'Black-eyed Susan', category: 'perennial' },
  { id: 'daylily', name: 'Daylily', category: 'perennial' },
  { id: 'hosta', name: 'Hosta', category: 'perennial' },
  { id: 'peony', name: 'Peony', category: 'perennial' },
  { id: 'bee-balm', name: 'Bee balm', category: 'perennial' },
  { id: 'garden-phlox', name: 'Garden phlox', category: 'perennial' },
  { id: 'sedum', name: 'Sedum', category: 'perennial' },
  { id: 'coral-bells', name: 'Coral bells', category: 'perennial' },
  { id: 'fern', name: 'Fern', category: 'perennial' },
  { id: 'lavender', name: 'Lavender', category: 'perennial' },
  { id: 'butterfly-weed', name: 'Butterfly weed', category: 'perennial' },
  { id: 'bearded-iris', name: 'Bearded iris', category: 'perennial' },

  // Bulbs (6)
  { id: 'tulip', name: 'Tulip', category: 'bulb' },
  { id: 'daffodil', name: 'Daffodil', category: 'bulb' },
  { id: 'crocus', name: 'Crocus', category: 'bulb' },
  { id: 'hyacinth', name: 'Hyacinth', category: 'bulb' },
  { id: 'allium', name: 'Allium', category: 'bulb' },
  { id: 'dahlia', name: 'Dahlia', category: 'bulb' },

  // Shrubs and vines (7)
  { id: 'hydrangea-bigleaf', name: 'Bigleaf hydrangea', category: 'shrub' },
  { id: 'hydrangea-panicle', name: 'Panicle hydrangea', category: 'shrub' },
  { id: 'rose', name: 'Rose', category: 'shrub' },
  { id: 'lilac', name: 'Lilac', category: 'shrub' },
  { id: 'boxwood', name: 'Boxwood', category: 'shrub' },
  { id: 'azalea', name: 'Azalea', category: 'shrub' },
  { id: 'clematis', name: 'Clematis', category: 'shrub' },
];
