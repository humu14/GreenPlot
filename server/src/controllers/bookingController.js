const Garden = require('../models/Garden');
const PlotBooking = require('../models/PlotBooking');
const { manages } = require('./gardenController');
const { HttpError, asyncHandler } = require('../middleware/error');
const { today, addDays, readDate } = require('../middleware/dates');
const { coordinatorAreaKeys } = require('../services/gardenArea');
const calendar = require('../services/googleCalendar');

const queueStatuses = ['pending', 'waitlisted'];
const inactivityDays = 21;
const noticeDays = 7;
const queueOrder = { createdAt: 1, _id: 1 };
const datesOverlap = (startsOn, endsOn) => ({ startsOn: { $lte: endsOn }, endsOn: { $gte: startsOn } });
const currentPeriod = (booking, date) => booking.startsOn <= date && booking.endsOn >= date;
const bookingPlot = ({ garden, plotNumber, startsOn, endsOn }) => ({ garden, plotNumber, ...datesOverlap(startsOn, endsOn) });

function activity(booking, now, date) {
  const active = booking.status === 'approved' && currentPeriod(booking, date);
  const lastActivity = Math.max(booking.startsOn.getTime(), booking.approvedAt?.getTime() ?? 0, booking.lastTendedAt?.getTime() ?? 0);
  const unattended = active && now >= addDays(new Date(lastActivity), inactivityDays);
  return {
    active,
    canWarn: unattended && !booking.warnedAt,
    canRelease: unattended && Boolean(booking.releaseAfter) && now >= booking.releaseAfter,
  };
}

function season({ startsOn, endsOn }) {
  const start = readDate(startsOn, 'season start date');
  const end = readDate(endsOn, 'season end date');
  if (start < today() || end < start) throw new HttpError(400, 'Choose a season starting today or later and ending on or after its start');
  return { startsOn: start, endsOn: end };
}

async function lockGarden(id, session) {
  // Serializes booking decisions for this garden, including concurrent approvals for the same plot.
  const garden = await Garden.findOneAndUpdate(
    { _id: id, status: 'approved' }, { $inc: { bookingRevision: 1 } },
    { session, timestamps: false },
  ).select('name areaKey plots');
  if (!garden) throw new HttpError(404, 'Approved garden not found');
  return garden;
}

const browse = asyncHandler(async (req, res) => {
  const { startsOn, endsOn } = season(req.query);
  const { garden, sunlight, minSize } = req.query;
  const threshold = minSize === undefined || minSize === '' ? 0 : Number(minSize);
  if (!Number.isFinite(threshold) || threshold < 0) throw new HttpError(400, 'Enter a valid minimum plot size');
  if (sunlight && !['full sun', 'partial shade', 'full shade'].includes(sunlight)) {
    throw new HttpError(400, 'Choose a valid sunlight level');
  }

  const gardens = await Garden.find({ status: 'approved', ...(garden && { _id: garden }) }).select('name plots').sort('name').lean();
  const booked = await PlotBooking.find({
    garden: { $in: gardens.map(({ _id }) => _id) }, status: { $in: ['approved', ...queueStatuses] },
    ...datesOverlap(startsOn, endsOn),
  }).select('garden plotNumber').lean();
  const unavailable = new Set(booked.map((booking) => `${booking.garden}:${booking.plotNumber}`));
  const plots = gardens.flatMap(({ _id, name, plots }) => plots
    .filter((plot) => plot.available && plot.size >= threshold && (!sunlight || plot.sunlight === sunlight))
    .sort((a, b) => a.number - b.number)
    .map(({ number, size, sunlight }) => ({
      garden: { _id, name }, number, size, sunlight, free: !unavailable.has(`${_id}:${number}`),
    })));
  res.json(plots);
});

const list = asyncHandler(async (req, res) => {
  const filter = { gardener: req.user._id };
  if (req.query.manage === 'true') {
    if (!['admin', 'coordinator'].includes(req.user.role)) throw new HttpError(403, 'Only coordinators can manage bookings');
    const gardenFilter = { status: 'approved' };
    if (req.user.role === 'coordinator') gardenFilter.areaKey = { $in: coordinatorAreaKeys(req.user) };
    const gardens = await Garden.find(gardenFilter).select('_id').lean();
    delete filter.gardener;
    filter.garden = { $in: gardens.map(({ _id }) => _id) };
  }
  const records = await PlotBooking.find(filter).populate('garden', 'name').populate('gardener', 'name').sort(queueOrder).lean();
  const date = today();
  const now = new Date();
  res.json(records.map((booking) => ({ ...booking, ...activity(booking, now, date) })));
});

const create = asyncHandler(async (req, res) => {
  const { garden: gardenId, plotNumber, ...dates } = req.body ?? {};
  if (typeof gardenId !== 'string' || !Number.isSafeInteger(plotNumber) || plotNumber < 1) {
    throw new HttpError(400, 'Choose a garden and plot');
  }
  const period = season(dates);
  const booking = await PlotBooking.db.transaction(async (session) => {
    const garden = await lockGarden(gardenId, session);
    if (!garden.plots.some(({ number, available }) => number === plotNumber && available)) {
      throw new HttpError(409, 'This plot is not open for bookings');
    }
    const slot = { garden: garden._id, plotNumber, ...datesOverlap(period.startsOn, period.endsOn) };
    const active = await PlotBooking.find({ ...slot, status: { $in: ['approved', ...queueStatuses] } })
      .select('gardener').session(session);
    if (active.some(({ gardener }) => gardener.equals(req.user._id))) {
      throw new HttpError(409, 'You already have a request or booking for this plot during these dates');
    }
    const record = new PlotBooking({
      ...period, garden: garden._id, plotNumber, gardener: req.user._id,
      status: active.length ? 'waitlisted' : 'pending',
    });
    return record.save({ session });
  });
  res.status(201).json(booking);
});

async function approve(booking, garden, session, date) {
  if (!queueStatuses.includes(booking.status) || booking.endsOn < date) {
    throw new HttpError(409, 'Only current or future requests can be approved');
  }
  if (!garden.plots.some(({ number, available }) => number === booking.plotNumber && available)) {
    throw new HttpError(409, 'This plot is not open for bookings');
  }
  const slot = bookingPlot(booking);
  slot.endsOn.$gte = booking.startsOn > date ? booking.startsOn : date;
  if (await PlotBooking.exists({ ...slot, status: 'approved' }).session(session)) {
    throw new HttpError(409, 'This plot is already booked for part of the requested season');
  }
  const next = await PlotBooking.findOne({ ...slot, status: { $in: queueStatuses } }).sort(queueOrder).session(session);
  if (!next?._id.equals(booking._id)) throw new HttpError(409, 'Handle the earlier overlapping request first');
  booking.status = 'approved';
}

const change = asyncHandler(async (req, res) => {
  const ownerActions = ['cancel', 'tend'];
  const managerActions = ['approve', 'decline', 'warn', 'release'];
  const { action } = req.params;
  if (![...ownerActions, ...managerActions].includes(action)) throw new HttpError(404, 'Booking action not found');

  const { updated, ended } = await PlotBooking.db.transaction(async (session) => {
    const booking = await PlotBooking.findById(req.params.id).session(session);
    if (!booking) throw new HttpError(404, 'Plot booking not found');
    const garden = await lockGarden(booking.garden, session);
    if (ownerActions.includes(action) ? !booking.gardener.equals(req.user._id) : !manages(garden, req.user)) {
      throw new HttpError(403, 'You do not have access to change this booking');
    }

    const date = today();
    const now = new Date();
    const ended = booking.status === 'approved' && ['cancel', 'release'].includes(action);
    const { active, canWarn, canRelease } = activity(booking, now, date);
    if (action === 'approve') {
      await approve(booking, garden, session, date);
      booking.approvedAt = now;
    } else if (action === 'decline' || action === 'cancel') {
      const canCancel = action === 'cancel' && booking.status === 'approved' && booking.endsOn >= date;
      if (!queueStatuses.includes(booking.status) && !canCancel) throw new HttpError(409, 'This booking can no longer be changed');
      booking.status = action === 'cancel' ? 'cancelled' : 'declined';
    } else if (action === 'tend') {
      if (!active) throw new HttpError(409, 'Only an active booking can record plot activity');
      booking.lastTendedAt = now;
      booking.warnedAt = undefined;
      booking.releaseAfter = undefined;
    } else if (action === 'warn') {
      if (!canWarn) throw new HttpError(409, 'A warning requires 21 days of inactivity and no existing warning');
      booking.warnedAt = now;
      booking.releaseAfter = addDays(now, noticeDays);
    } else {
      if (!canRelease) {
        throw new HttpError(409, 'Release requires an inactivity warning and seven days for the gardener to respond');
      }
      booking.status = 'released';
      booking.releasedAt = now;
    }
    await booking.save();
    return { updated: booking, ended };
  });
  if (ended) {
    const result = await calendar.syncCalendar(updated.gardener);
    if (action === 'cancel' && result === 'retry') res.set('X-Calendar-Sync', result);
  }
  res.json(updated);
});

module.exports = { browse, list, create, change };
