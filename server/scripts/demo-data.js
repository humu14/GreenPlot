const gardeners = [
  ['nabila', 'Nabila Chowdhury', 'Dhanmondi', 'gardener', ['dhanmondi', 'mohakhali']],
  ['farhana', 'Farhana Karim', 'Dhanmondi', 'coordinator', ['dhanmondi', 'mohakhali']],
  ['imran', 'Imran Hasan', 'Mohakhali', 'coordinator', ['mohakhali', 'banani']],
  ['tahsin', 'Tahsin Rahman', 'Mirpur', 'coordinator', ['mirpur']],
  ['sadia', 'Sadia Ahmed', 'Mohakhali', 'gardener', ['mohakhali', 'dhanmondi']],
  ['arman', 'Arman Hossain', 'Banani', 'gardener', ['banani', 'dhanmondi']],
  ['meher', 'Meher Anjum', 'Mirpur', 'gardener', ['mirpur', 'banani']],
];

const gardens = [
  {
    key: 'dhanmondi', name: 'Dhanmondi Lake Rooftop Garden', type: 'Rooftop', address: 'Dhanmondi, Dhaka', area: 'Dhanmondi',
    latitude: 23.7467, longitude: 90.3787, coordinator: 'farhana', image: 'rooftop',
    waterSource: 'Rain barrel and rooftop tap', totalArea: 135, sizes: [6, 8, 10, 12, 9, 14, 8],
    rules: 'Keep the central walkway clear. Close the shared tap after watering and take clean seed trays home.',
    status: 'approved',
  },
  {
    key: 'mohakhali', name: 'Mohakhali Community Beds', type: 'Community plot', address: 'Mohakhali, Dhaka', area: 'Mohakhali',
    latitude: 23.7792, longitude: 90.4056, coordinator: 'imran', image: 'community',
    waterSource: 'Shared hose and compost station', totalArea: 225, sizes: [14, 16, 12, 10, 9, 15, 10, 11],
    rules: 'Use only the marked paths between beds. Saturday morning is for shared compost and tool maintenance.',
    status: 'approved',
  },
  {
    key: 'banani', name: 'Banani Terrace Growers', type: 'Rooftop', address: 'Banani, Dhaka', area: 'Banani',
    latitude: 23.7947, longitude: 90.4043, coordinator: 'imran', image: 'rooftop',
    waterSource: 'Drip line and covered storage tank', totalArea: 112, sizes: [5, 7, 8, 9, 10, 6],
    rules: 'Tie tall plants to a trellis and secure loose pots before windy weather.',
    status: 'approved',
  },
  {
    key: 'mirpur', name: 'Mirpur Neighbourhood Food Garden', type: 'Community plot', address: 'Mirpur, Dhaka', area: 'Mirpur',
    latitude: 23.8089, longitude: 90.3665, coordinator: 'tahsin', image: 'community',
    waterSource: 'Ground-level tap and watering cans', totalArea: 190, sizes: [15, 14, 11, 8, 12, 14, 9],
    rules: 'Water early, label shared tools, and leave one path wide enough for a wheelbarrow.',
    status: 'approved',
  },
  {
    key: 'uttara', name: 'Uttara School Garden', type: 'School garden', address: 'Uttara, Dhaka', area: 'Uttara',
    latitude: 23.8710, longitude: 90.3996, coordinator: 'farhana', image: 'community',
    waterSource: 'School courtyard tap', totalArea: 80, sizes: [6, 8, 8, 10],
    rules: 'Visits are by arrangement. Keep tools in the locked shed after each session.',
    status: 'pending',
  },
];

// Crop, variety, photo, and two observations for timeline entries.
const crops = [
  ['Tomato', 'Roma', 'tomato', 'Tied the main stem to a bamboo stake and mulched with dry leaves.',
    'The first truss has started to colour. Watered the soil deeply and left the leaves dry.'],
  ['Chili', 'Bombay Morich', 'chili', 'Moved the strongest plants into grow bags near the south wall.',
    'Picked the first ripe peppers and left several healthy pods for saving seed.'],
  ['Red Amaranth', 'Lal Shak', 'greens', 'Thinned the closest seedlings to give the rows more air.',
    'Cut the outer leaves and watered lightly after the morning harvest.'],
];

// Crop, season, sowing months, transplant months, harvest months, and days from sowing.
const schedules = [
  ['Tomato', 'Cool dry season', [10, 11, 12], [11, 12, 1], [1, 2, 3], 25, 90],
  ['Chili', 'Cool dry season', [9, 10, 11], [10, 11, 12], [1, 2, 3], 30, 105],
  ['Chili', 'Warm season', [2, 3], [3, 4], [5, 6, 7], 28, 100],
  ['Red Amaranth', 'Warm season', [3, 4, 5, 6, 7, 8, 9], [], [4, 5, 6, 7, 8, 9, 10], null, 25],
  ['Red Amaranth', 'Cool dry season', [11, 12, 1], [], [12, 1, 2], null, 35],
  ['Okra', 'Warm season', [2, 3, 4, 5], [], [4, 5, 6, 7, 8], null, 55],
  ['Radish', 'Cool dry season', [10, 11, 12, 1], [], [11, 12, 1, 2], null, 40],
  ['Cucumber', 'Early warm season', [2, 3, 4], [3, 4, 5], [4, 5, 6], 18, 55],
  ['Eggplant', 'Cool dry season', [9, 10, 11], [10, 11, 12], [12, 1, 2, 3], 28, 95],
  ['Basil', 'Warm season', [2, 3, 4], [3, 4, 5], [4, 5, 6, 7], 20, 55],
  ['Coriander', 'Cool dry season', [10, 11, 12, 1], [], [11, 12, 1, 2], null, 34],
  ['Bottle Gourd', 'Warm season', [2, 3, 4], [3, 4, 5], [5, 6, 7, 8], 18, 85],
  ['Bush Bean', 'Cool dry season', [10, 11, 12], [], [12, 1, 2], null, 55],
];

// Key, listing owner, crop, variety, starting stock, unit, and growing notes.
const seeds = [
  ['roma', 'nabila', 'Tomato', 'Roma', 12, 'packet', 'Start in a shallow tray and stake the plants after transplanting.'],
  ['chili', 'farhana', 'Chili', 'Bombay Morich', 7, 'packet', 'Choose a sunny position and pick fully ripe pods for seed.'],
  ['amaranth', 'sadia', 'Red Amaranth', 'Lal Shak', 35, 'gram', 'Make shallow rows and cover the seed with a fine layer of soil.'],
  ['okra', 'imran', 'Okra', 'Green Finger', 8, 'packet', 'Sow directly and pick tender pods regularly.'],
  ['radish', 'arman', 'Radish', 'White Icicle', 11, 'packet', 'Loosen the bed well and thin early for straighter roots.'],
  ['cucumber', 'meher', 'Cucumber', 'Green Long', 6, 'packet', 'Use a bamboo structure to keep the cucumbers off the soil.'],
  ['bean', 'tahsin', 'Bush Bean', 'Provider', 5, 'packet', 'Sow in small batches to extend the picking window.'],
  ['eggplant', 'farhana', 'Eggplant', 'Purple Long', 9, 'packet', 'Transplant after the seedlings develop a sturdy set of leaves.'],
  ['coriander', 'nabila', 'Coriander', 'Leaf Select', 16, 'gram', 'Sow in shallow bands for repeated leaf harvests.'],
  ['gourd', 'sadia', 'Bottle Gourd', 'Long Green', 2, 'packet', 'Build a sturdy trellis before vines spread across the plot.'],
];

// Key, seed key, borrower, quantity, request state, and message.
const loans = [
  ['roma-return', 'roma', 'sadia', 2, 'returned', 'Returned after saving seeds from the strongest plants.'],
  ['roma-active', 'roma', 'arman', 3, 'approved', 'For the bamboo trellis beside the stairwell.'],
  ['roma-request', 'roma', 'meher', 2, 'pending', 'I have space for four plants on the terrace.'],
  ['chili-active', 'chili', 'nabila', 2, 'approved', 'Trying peppers in two containers beside the front rail.'],
  ['chili-request', 'chili', 'arman', 1, 'pending', 'I can pick up a packet at the next compost session.'],
  ['amaranth-return', 'amaranth', 'farhana', 5, 'returned', 'Saved extra seed from the last row of Lal Shak.'],
  ['radish-request', 'radish', 'nabila', 1, 'pending', 'Looking for a quick crop between tomato plantings.'],
  ['bean-decline', 'bean', 'meher', 2, 'declined', 'For a shared climbing bed near the north gate.'],
  ['cucumber-cancel', 'cucumber', 'sadia', 1, 'cancelled', 'No longer needed after our planting plan changed.'],
  ['gourd-active', 'gourd', 'imran', 2, 'approved', 'The new overhead trellis is ready for two vines.'],
  ['eggplant-return', 'eggplant', 'tahsin', 1, 'returned', 'Returned one packet after harvest.'],
];

const journals = [
  ['nabila', 'dhanmondi', 1, 0, 'active', 'garden', -74],
  ['nabila', 'dhanmondi', 2, 1, 'active', 'private', -75],
  ['nabila', 'mohakhali', 3, 2, 'harvested', 'garden', -38],
  ['farhana', 'dhanmondi', 4, 2, 'active', 'garden', -34],
  ['imran', 'banani', 1, 0, 'harvested', 'garden', -98],
  ['sadia', 'mohakhali', 4, 1, 'active', 'garden', -92],
  ['arman', 'banani', 3, 0, 'active', 'garden', -65],
  ['meher', 'mirpur', 2, 2, 'harvested', 'garden', -42],
  ['tahsin', 'mirpur', 5, 1, 'active', 'garden', -78],
];

module.exports = { journals, gardeners, gardens, crops, schedules, seeds, loans };
