const router = require('express').Router();
const PlantingSchedule = require('../models/PlantingSchedule');
const { requireSession, requireRole } = require('../middleware/session');
const { HttpError, asyncHandler } = require('../middleware/error');
const { readDate, dateOnly, addDays } = require('../middleware/dates');

router.use(requireSession);
const admin = requireRole('admin');

function scheduleInput(body = {}) {
  const { crop, season, sowMonths, transplantMonths = [], harvestMonths, transplantDays, harvestDays } = body ?? {};
  if (typeof crop !== 'string' || typeof season !== 'string') throw new HttpError(400, 'Enter a crop type and growing season');
  if (![sowMonths, transplantMonths, harvestMonths].every((months) =>
    Array.isArray(months) && months.every((month) => Number.isInteger(month) && month >= 1 && month <= 12))) {
    throw new HttpError(400, 'Choose valid calendar months');
  }
  if (!sowMonths.length || !harvestMonths.length || !Number.isSafeInteger(harvestDays) || harvestDays < 1) {
    throw new HttpError(400, 'Choose sowing and harvest months and enter days to harvest');
  }
  const hasTransplant = transplantMonths.length > 0 || transplantDays != null;
  if (hasTransplant && (!transplantMonths.length || !Number.isSafeInteger(transplantDays)
    || transplantDays < 1 || transplantDays >= harvestDays)) {
    throw new HttpError(400, 'Choose transplant months and enter days to transplant before harvest');
  }
  return {
    crop, season, harvestDays, transplantDays: transplantDays ?? null,
    sowMonths: [...new Set(sowMonths)].sort((a, b) => a - b),
    transplantMonths: [...new Set(transplantMonths)].sort((a, b) => a - b),
    harvestMonths: [...new Set(harvestMonths)].sort((a, b) => a - b),
  };
}

async function loadSchedule(id) {
  const schedule = await PlantingSchedule.findById(id);
  if (!schedule) throw new HttpError(404, 'Planting schedule not found');
  return schedule;
}

router.route('/')
  .get(asyncHandler(async (req, res) => {
    res.json(await PlantingSchedule.find().sort({ crop: 1, season: 1 }));
  }))
  .post(admin, asyncHandler(async (req, res) => {
    res.status(201).json(await PlantingSchedule.create(scheduleInput(req.body)));
  }));

router.patch('/:id', admin, asyncHandler(async (req, res) => {
  const schedule = await loadSchedule(req.params.id);
  Object.assign(schedule, scheduleInput(req.body));
  await schedule.save();
  res.json(schedule);
}));

router.delete('/:id', admin, asyncHandler(async (req, res) => {
  const schedule = await loadSchedule(req.params.id);
  const result = await PlantingSchedule.deleteOne({ _id: schedule._id, __v: schedule.__v ?? { $exists: false } });
  if (!result.deletedCount) throw new HttpError(409, 'Schedule changed. Reload it and try again.');
  res.status(204).end();
}));

router.get('/:id/estimate', asyncHandler(async (req, res) => {
  const sowing = readDate(req.query.sowingDate, 'sowing date');
  const schedule = await loadSchedule(req.params.id);
  const transplant = schedule.transplantDays == null ? null : addDays(sowing, schedule.transplantDays);
  res.json({
    sowingDate: dateOnly(sowing),
    inSowingSeason: schedule.sowMonths.includes(sowing.getUTCMonth() + 1),
    transplantDate: transplant && dateOnly(transplant),
    harvestDate: dateOnly(addDays(sowing, schedule.harvestDays)),
  });
}));

module.exports = router;
