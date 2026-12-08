const { HttpError } = require('../middleware/error');
const AreaCoordinator = require('../models/AreaCoordinator');
const User = require('../models/User');

const normalizeArea = (area) => area.normalize('NFKC').trim().replace(/\s+/g, ' ');
const areaKey = (area) => normalizeArea(area).toLowerCase();
const coordinatorAreaKeys = (user) => (user.coordinatorAreas ?? []).map(areaKey);

async function assignedAreas(user) {
  if (user.role !== 'coordinator') return [];
  const assignments = await AreaCoordinator.find({ coordinator: user._id }).select('area -_id').sort('area').lean();
  return assignments.map(({ area }) => area);
}

async function importAreaApprovals() {
  await AreaCoordinator.init();
  const coordinators = User.collection.find(
    { role: 'coordinator', suspended: { $ne: true }, 'coordinatorAreas.0': { $exists: true } },
    { projection: { coordinatorAreas: 1 }, sort: { _id: 1 } },
  );
  for await (const { _id, coordinatorAreas } of coordinators) {
    for (const value of coordinatorAreas) {
      if (typeof value !== 'string') continue;
      const area = normalizeArea(value);
      if (!area || area.length > 120) continue;
      await AreaCoordinator.updateOne(
        { _id: areaKey(area) }, { $setOnInsert: { area, coordinator: _id } }, { upsert: true },
      );
    }
  }
}

function readArea(value) {
  const area = typeof value === 'string' ? normalizeArea(value) : '';
  if (!area || area.length > 120) throw new HttpError(400, 'Enter a neighborhood or area of up to 120 characters');
  return area;
}

module.exports = { areaKey, assignedAreas, coordinatorAreaKeys, importAreaApprovals, readArea };
