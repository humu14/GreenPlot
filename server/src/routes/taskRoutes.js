const router = require('express').Router();
const Garden = require('../models/Garden');
const PlotBooking = require('../models/PlotBooking');
const TaskReminder = require('../models/TaskReminder');
const { HttpError } = require('../middleware/error');
const { requireSession, requireRole } = require('../middleware/session');
const { readText } = require('../middleware/text');
const { bookingEnd, dayKey, dayMs, localDay, readDateTime } = require('../services/gardenTime');
const { coordinatorAreaKeys } = require('../services/gardenArea');
const { syncCalendar } = require('../services/googleCalendar');

const missedDays = 3;
const bookingFields = 'status startsOn endsOn plotNumber garden';
const currentBookings = (date = localDay()) => ({ startsOn: { $lte: date }, endsOn: { $gte: date }, status: 'approved' });

function taskView(task, now) {
  const { booking, garden } = task;
  const inactive = booking?.status !== 'approved' || garden?.status !== 'approved'
    || now > bookingEnd(booking) || task.nextDueAt > bookingEnd(booking);
  const status = task.cancelledAt ? 'cancelled' : inactive ? 'ended' : task.nextDueAt <= now ? 'due' : 'upcoming';
  return {
    _id: task._id, booking: booking?._id, plotNumber: booking?.plotNumber, gardenName: garden?.name, gardener: task.gardener,
    title: task.title, repeatDays: task.repeatDays, startsAt: task.startsAt, reminderMinutes: task.reminderMinutes,
    nextDueAt: task.nextDueAt, lastCompletedAt: task.lastCompletedAt, status,
    flagged: status === 'due' && now - task.nextDueAt >= missedDays * dayMs,
  };
}

router.use(requireSession);

router.get('/', async (req, res) => {
  const now = new Date();
  const [tasks, bookings] = await Promise.all([
    TaskReminder.find({ gardener: req.user._id }).populate('booking', bookingFields).populate('garden', 'name status').sort('nextDueAt').lean(),
    PlotBooking.find({ ...currentBookings(), gardener: req.user._id }).populate('garden', 'name status').lean(),
  ]);
  res.json({
    tasks: tasks.map((task) => taskView(task, now)),
    bookings: bookings.filter((booking) => booking.garden?.status === 'approved').map(({ _id, garden, plotNumber, endsOn }) => ({
      _id, garden: garden.name, plotNumber, endsOn,
    })),
  });
});

router.get('/flags', requireRole('admin', 'coordinator'), async (req, res) => {
  const now = new Date();
  const filter = { status: 'approved' };
  if (req.user.role === 'coordinator') filter.areaKey = { $in: coordinatorAreaKeys(req.user) };
  const gardens = await Garden.distinct('_id', filter);
  const bookings = await PlotBooking.distinct('_id', { ...currentBookings(), garden: { $in: gardens } });
  const tasks = await TaskReminder.find({
    booking: { $in: bookings }, cancelledAt: null, nextDueAt: { $lte: new Date(now - missedDays * dayMs) },
  }).populate('booking', bookingFields).populate('garden', 'name status').populate('gardener', 'name').sort('nextDueAt').lean();
  res.json(tasks.map((task) => taskView(task, now)).filter((task) => task.flagged));
});

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const { repeatDays, reminderMinutes } = body;
  if (!Number.isInteger(repeatDays) || repeatDays < 1 || repeatDays > 90
    || !Number.isInteger(reminderMinutes) || reminderMinutes < 0 || reminderMinutes > 1440) {
    throw new HttpError(400, 'Choose a repeat interval of 1 to 90 days and a reminder of 0 to 1440 minutes');
  }
  const title = readText(body.title, 'task name', 120, true);
  const startsAt = readDateTime(body.startsAt, 'first due date and time');
  const booking = await PlotBooking.findOne({ _id: body.booking, gardener: req.user._id, ...currentBookings() })
    .populate('garden', 'status').lean();
  if (booking?.garden?.status !== 'approved') throw new HttpError(404, 'Choose one of your active plot bookings');
  if (dayKey(startsAt) < dayKey() || startsAt > bookingEnd(booking)) {
    throw new HttpError(400, 'Choose a first date between today and the last day of your booking');
  }
  const task = await TaskReminder.create({
    gardener: req.user._id, garden: booking.garden._id, booking: booking._id, title, startsAt,
    nextDueAt: startsAt, repeatDays, reminderMinutes,
  });
  res.status(201).json({ id: task._id, calendar: await syncCalendar(req.user._id) });
});

router.put('/:id/complete', async (req, res) => {
  const task = await TaskReminder.findOne({ _id: req.params.id, gardener: req.user._id, cancelledAt: null })
    .populate('booking', bookingFields).populate('garden', 'status');
  if (!task) throw new HttpError(404, 'Task not found');
  const now = new Date();
  if (taskView(task, now).status !== 'due') throw new HttpError(409, 'This task is no longer due');
  const interval = task.repeatDays * dayMs;
  const intervals = Math.floor((now - task.nextDueAt) / interval) + 1;
  task.lastCompletedAt = now;
  task.nextDueAt = new Date(Number(task.nextDueAt) + intervals * interval);
  await task.save();
  res.sendStatus(204);
});

router.delete('/:id', async (req, res) => {
  const task = await TaskReminder.findOne({ _id: req.params.id, gardener: req.user._id });
  if (!task) throw new HttpError(404, 'Task not found');
  if (!task.cancelledAt) {
    task.cancelledAt = new Date();
    await task.save();
  }
  res.json({ calendar: await syncCalendar(req.user._id) });
});

module.exports = router;
