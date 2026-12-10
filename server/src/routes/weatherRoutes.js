const router = require('express').Router();
const Garden = require('../models/Garden');
const PlotBooking = require('../models/PlotBooking');
const WeatherForecast = require('../models/WeatherForecast');
const { requireSession } = require('../middleware/session');
const { HttpError } = require('../middleware/error');
const { dayMs, localDay } = require('../services/gardenTime');
const { weatherFor, forecastView, gardenFields } = require('../services/weather');

router.use(requireSession);

router.get('/alerts', async (req, res) => {
  const today = localDay();
  const booked = await PlotBooking.distinct('garden', {
    gardener: req.user._id, status: 'approved', startsOn: { $lte: today }, endsOn: { $gte: today },
  });
  const gardens = await Garden.find({
    _id: { $in: [...req.user.gardenMemberships, ...booked] }, status: 'approved',
  }).select('name').lean();
  const records = await WeatherForecast.find({
    _id: { $in: gardens.map((garden) => garden._id) }, checkedAt: { $gte: new Date(Date.now() - 2 * dayMs) },
  }).lean();
  const names = new Map(gardens.map((garden) => [String(garden._id), garden.name]));
  const alerts = records.flatMap((record) => forecastView(record).days.flatMap((day) => day.alerts.map((alert) => ({
    ...alert, date: day.date, garden: record._id, gardenName: names.get(String(record._id)),
  }))));
  res.json({ configured: Boolean(process.env.OPENWEATHER_API_KEY?.trim()), alerts: alerts.sort((a, b) => a.date.localeCompare(b.date)) });
});

router.get('/gardens/:id', async (req, res) => {
  const garden = await Garden.findOne({ _id: req.params.id, status: 'approved' }).select(gardenFields).lean();
  if (!garden) throw new HttpError(404, 'Approved garden not found');
  res.json(forecastView(await weatherFor(garden)));
});

module.exports = router;
