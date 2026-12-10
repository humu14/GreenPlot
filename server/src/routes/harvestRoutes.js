const router = require('express').Router();
const Harvest = require('../models/Harvest');
const { readDate } = require('../middleware/dates');
const { HttpError } = require('../middleware/error');
const { requireSession } = require('../middleware/session');
const { readText, exactText } = require('../middleware/text');

router.use(requireSession);

function harvestFields(body = {}) {
  const { unit, quantity, quality } = body;
  if (!['kg', 'count'].includes(unit)) throw new HttpError(400, 'Choose kilograms or count');
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity < 0.001 || quantity > 1000000
    || (unit === 'count' && !Number.isInteger(quantity))) {
    throw new HttpError(400, 'Enter a positive quantity up to 1,000,000. Counts must be whole numbers.');
  }
  if (!['excellent', 'good', 'fair', 'poor'].includes(quality)) throw new HttpError(400, 'Choose a quality');
  return {
    crop: readText(body.crop, 'crop', 100, true),
    season: readText(body.season, 'season', 100, true),
    date: readDate(body.date, 'harvest date'),
    quantity,
    unit,
    quality,
    note: readText(body.note, 'note', 2000),
  };
}

router.get('/', async (req, res) => {
  const { _id: owner } = req.user;
  const crop = readText(req.query.crop, 'crop filter', 100);
  const season = readText(req.query.season, 'season filter', 100);
  const year = readText(req.query.year, 'year filter', 4);
  const filter = { owner };
  if (crop) filter.crop = exactText(crop);
  if (season) filter.season = exactText(season);
  if (year) {
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 9998) {
      throw new HttpError(400, 'Enter a valid harvest year');
    }
    filter.date = { $gte: new Date(`${year}-01-01`), $lt: new Date(`${Number(year) + 1}-01-01`) };
  }
  const [records, crops, seasons] = await Promise.all([
    Harvest.find(filter).sort({ date: -1, _id: -1 }).lean(),
    Harvest.distinct('crop', { owner }).collation({ locale: 'en', strength: 2 }),
    Harvest.distinct('season', { owner }).collation({ locale: 'en', strength: 2 }),
  ]);
  const totals = new Map();
  for (const record of records) {
    const key = record.crop.toLowerCase();
    const total = totals.get(key) ?? { crop: record.crop, kg: 0, count: 0 };
    total[record.unit] += record.quantity;
    totals.set(key, total);
  }
  res.json({ records, crops: crops.sort(), seasons: seasons.sort(), totals: [...totals.values()] });
});

router.post('/', async (req, res) => {
  const harvest = await Harvest.create({ ...harvestFields(req.body ?? {}), owner: req.user._id });
  res.status(201).json(harvest);
});

router.put('/:id', async (req, res) => {
  const harvest = await Harvest.findOne({ _id: req.params.id, owner: req.user._id });
  if (!harvest) throw new HttpError(404, 'Harvest record not found');
  Object.assign(harvest, harvestFields(req.body ?? {}));
  res.json(await harvest.save());
});

router.delete('/:id', async (req, res) => {
  const result = await Harvest.deleteOne({ _id: req.params.id, owner: req.user._id });
  if (!result.deletedCount) throw new HttpError(404, 'Harvest record not found');
  res.sendStatus(204);
});

module.exports = router;
