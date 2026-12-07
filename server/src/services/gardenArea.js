const { HttpError } = require('../middleware/error');

const areaKey = (area) => area.toLowerCase();
const coordinatorAreaKeys = (user) => (user.coordinatorAreas ?? []).map(areaKey);
const coordinatorGardenScopes = (user) => [
  { coordinator: user._id },
  { additionalCoordinators: user._id },
  { areaKey: { $in: coordinatorAreaKeys(user) } },
];

function readArea(value) {
  const area = typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  if (!area || area.length > 120) throw new HttpError(400, 'Enter a neighborhood or area of up to 120 characters');
  return area;
}

module.exports = { areaKey, coordinatorAreaKeys, coordinatorGardenScopes, readArea };
