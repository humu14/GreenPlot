const { HttpError } = require('../middleware/error');

const areaKey = (area) => area.toLowerCase();
const coordinatorAreaKeys = (user) => (user.coordinatorAreas ?? []).map(areaKey);

function readArea(value) {
  const area = typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  if (!area || area.length > 120) throw new HttpError(400, 'Enter a neighborhood or area of up to 120 characters');
  return area;
}

module.exports = { areaKey, coordinatorAreaKeys, readArea };
