const router = require('express').Router();
const Garden = require('../models/Garden');
const Workshop = require('../models/Workshop');
const { manages } = require('../controllers/gardenController');
const { HttpError } = require('../middleware/error');
const { requireSession } = require('../middleware/session');
const { readText } = require('../middleware/text');
const { readDateTime } = require('../services/gardenTime');
const { syncCalendar } = require('../services/googleCalendar');

router.use(requireSession);

const active = (item) => item.status !== 'cancelled';
const confirmed = (item) => item.status === 'confirmed';
const memberOf = (garden, user) => manages(garden, user) || user.gardenMemberships.some((id) => id.equals(garden._id));
const gardenFields = 'name areaKey status';

async function getWorkshop(id) {
  const workshop = await Workshop.findById(id).populate('garden', gardenFields);
  if (workshop?.garden?.status !== 'approved') throw new HttpError(404, 'Workshop not found');
  return workshop;
}

function workshopView(workshop, user) {
  const { _id, garden, title, description, location, startsAt, endsAt, capacity, registrations } = workshop;
  const own = registrations.find((item) => active(item) && item.member.equals(user._id));
  return {
    _id, garden: { _id: garden._id, name: garden.name }, title, description, location, startsAt, endsAt, capacity,
    seatsLeft: capacity - registrations.filter(confirmed).length,
    waitlisted: registrations.filter((item) => item.status === 'waitlisted').length,
    registration: own?.status ?? null, attendance: own?.attendance ?? null,
    canManage: manages(garden, user), canRegister: memberOf(garden, user),
  };
}

async function updateWorkshop(id, change) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const workshop = await getWorkshop(id);
    const result = change(workshop);
    try {
      if (workshop.isModified()) await workshop.save();
      return result;
    } catch (error) {
      if (error.name !== 'VersionError' || attempt === 3) throw error;
    }
  }
}

router.get('/', async (req, res) => {
  const filter = req.query.garden ? { garden: req.query.garden } : {};
  if (req.query.mine === 'true') {
    filter.registrations = { $elemMatch: { member: req.user._id, status: { $ne: 'cancelled' } } };
  }
  const gardenFilter = { status: 'approved' };
  if (filter.garden) gardenFilter._id = filter.garden;
  filter.garden = { $in: await Garden.distinct('_id', gardenFilter) };
  if (req.query.past === 'true') filter.endsAt = { $lte: new Date() };
  else filter.endsAt = { $gt: new Date() };
  const workshops = await Workshop.find(filter).populate('garden', gardenFields)
    .sort({ startsAt: req.query.past === 'true' ? -1 : 1 }).limit(100).lean();
  res.json(workshops.filter((item) => item.garden?.status === 'approved').map((item) => workshopView(item, req.user)));
});

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const garden = await Garden.findOne({ _id: body.garden, status: 'approved' }).select(gardenFields);
  if (!garden) throw new HttpError(404, 'Approved garden not found');
  if (!manages(garden, req.user)) throw new HttpError(403, 'Only this garden’s coordinator or an administrator can host an event');
  const startsAt = readDateTime(body.startsAt, 'start date and time');
  const endsAt = readDateTime(body.endsAt, 'end date and time');
  const { capacity } = body;
  if (startsAt <= new Date() || endsAt <= startsAt) throw new HttpError(400, 'Choose a future start and an end after it');
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw new HttpError(400, 'Enter 1 to 500 seats');
  const event = await Workshop.create({
    garden: garden._id, organizer: req.user._id, startsAt, endsAt, capacity,
    title: readText(body.title, 'event title', 120, true),
    location: readText(body.location, 'location', 250, true),
    description: readText(body.description, 'description', 3000, true),
  });
  res.status(201).json({ id: event._id });
});

router.put('/:id/registration', async (req, res) => {
  const user = req.user._id;
  const status = await updateWorkshop(req.params.id, (workshop) => {
    if (!memberOf(workshop.garden, req.user)) throw new HttpError(403, 'Join the garden before registering');
    if (workshop.startsAt <= new Date()) throw new HttpError(409, 'Registration has closed');
    const existing = workshop.registrations.find((item) => active(item) && item.member.equals(user));
    if (existing) return existing.status;
    const status = workshop.registrations.filter(confirmed).length < workshop.capacity ? 'confirmed' : 'waitlisted';
    workshop.registrations.push({ member: user, status });
    return status;
  });
  res.json({ status, calendar: status === 'confirmed' ? await syncCalendar(user) : 'waitlisted' });
});

router.delete('/:id/registration', async (req, res) => {
  const user = req.user._id;
  const promoted = await updateWorkshop(req.params.id, (workshop) => {
    if (workshop.startsAt <= new Date()) throw new HttpError(409, 'This event has already started');
    const current = workshop.registrations.find((item) => active(item) && item.member.equals(user));
    if (!current) return null;
    const heldSeat = confirmed(current);
    current.status = 'cancelled';
    if (!heldSeat) return null;
    const next = workshop.registrations.find((item) => item.status === 'waitlisted');
    if (!next) return null;
    next.status = 'confirmed';
    return next.member;
  });
  const [calendar] = await Promise.all([syncCalendar(user), promoted && syncCalendar(promoted)]);
  res.json({ calendar });
});

router.get('/:id/roster', async (req, res) => {
  const workshop = await getWorkshop(req.params.id);
  if (!manages(workshop.garden, req.user)) throw new HttpError(403, 'Only the event coordinator can see the roster');
  await workshop.populate('registrations.member', 'name');
  res.json(workshop.registrations.filter(active).map(({ _id, member, status, attendance }) => ({
    _id, name: member?.name ?? 'Former member', status, attendance,
  })));
});

router.put('/:id/roster/:registrationId', async (req, res) => {
  const { attendance } = req.body ?? {};
  if (!['present', 'absent'].includes(attendance)) throw new HttpError(400, 'Choose present or absent');
  await updateWorkshop(req.params.id, (workshop) => {
    if (!manages(workshop.garden, req.user)) throw new HttpError(403, 'Only the event coordinator can mark attendance');
    if (workshop.endsAt > new Date()) throw new HttpError(409, 'Attendance opens after the event');
    const item = workshop.registrations.id(req.params.registrationId);
    if (item?.status !== 'confirmed') throw new HttpError(404, 'Confirmed registration not found');
    item.attendance = attendance;
  });
  res.sendStatus(204);
});

module.exports = router;
