const router = require('express').Router();
const { CalendarConnection } = require('../models/CalendarConnection');
const { requireSession } = require('../middleware/session');
const google = require('../services/googleCalendar');

router.use(requireSession);

router.get('/', async (req, res) => {
  res.json({ configured: google.configured(), connected: Boolean(await CalendarConnection.exists({ _id: req.user._id })) });
});

router.get('/connect', async (req, res) => res.redirect(await google.authorize(req.user._id)));

router.get('/callback', async (req, res) => {
  res.set('Referrer-Policy', 'no-referrer');
  let result = 'failed';
  try {
    await google.connect(req.user._id, req.query);
    result = await google.syncCalendar(req.user._id);
  } catch {
    // Keep Google authorization codes and tokens out of application logs and redirects.
  }
  res.redirect(`/tasks?calendar=${result}`);
});

router.post('/sync', async (req, res) => res.json({ calendar: await google.syncCalendar(req.user._id) }));
router.delete('/', async (req, res) => {
  await CalendarConnection.deleteOne({ _id: req.user._id });
  res.sendStatus(204);
});

module.exports = router;
