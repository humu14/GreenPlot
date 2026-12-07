const Garden = require('../models/Garden');
const User = require('../models/User');
const PlotBooking = require('../models/PlotBooking');
const { HttpError, asyncHandler } = require('../middleware/error');
const { readPhoto, sendPhoto } = require('../middleware/modulePhotos');
const { today } = require('../middleware/dates');
const { areaKey, coordinatorAreaKeys, coordinatorGardenScopes, readArea } = require('../services/gardenArea');

const manages = (garden, user) => user.role === 'admin' || (
  user.role === 'coordinator' && (garden.coordinator.equals(user._id)
    || garden.additionalCoordinators.some((id) => id.equals(user._id))
    || coordinatorAreaKeys(user).includes(garden.areaKey))
);
const isMember = (garden, user) => manages(garden, user) || user.gardenMemberships.some((id) => id.equals(garden._id));

const view = (garden, user) => {
  const { _id, name, type, address, area, totalArea, waterSource, rules, latitude, longitude, contactEmail, visitInstructions, plots, photos, status } = garden;
  return {
    _id, name, type, address, area, totalArea, waterSource, rules, latitude, longitude, contactEmail, visitInstructions, plots, status,
    freePlots: plots.filter((plot) => plot.available).length,
    photos: photos.map((photo) => `/api/gardens/${_id}/photos/${photo._id}`),
    canManage: manages(garden, user),
    isMember: isMember(garden, user),
  };
};

async function loadGarden(id, user, includePhotos = false, session = null) {
  const query = Garden.findById(id).session(session);
  if (!includePhotos) query.select('-photos.data');
  const garden = await query;
  if (!garden || (garden.status !== 'approved' && !manages(garden, user))) throw new HttpError(404, 'Garden not found');
  return garden;
}

async function memberGarden(id, user) {
  const garden = await Garden.findOne({ _id: id, status: 'approved' }).select('coordinator additionalCoordinators areaKey name');
  if (!garden || !isMember(garden, user)) throw new HttpError(404, 'Garden membership is required');
  return garden;
}

function gardenInput(req) {
  let body;
  try { body = JSON.parse(req.body?.garden); } catch { throw new HttpError(400, 'Garden details are required'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Invalid garden details');
  const { name, type, address, area, totalArea, waterSource, rules, latitude, longitude, contactEmail, visitInstructions, plots } = body;
  if (![name, type, address, waterSource, rules, contactEmail].every((value) => typeof value === 'string')) {
    throw new HttpError(400, 'Enter a garden name, type, address, water source, rules, and contact email');
  }
  if (![totalArea, latitude, longitude].every(Number.isFinite)
      || !Array.isArray(plots) || !plots.every((plot) => plot && Number.isSafeInteger(plot.number)
        && Number.isFinite(plot.size) && typeof plot.available === 'boolean')) {
    throw new HttpError(400, 'Enter valid coordinates, garden area, plot numbers, and plot sizes');
  }
  if (visitInstructions !== undefined && typeof visitInstructions !== 'string') {
    throw new HttpError(400, 'Enter visit instructions as text');
  }
  return {
    name, type, address, area, totalArea, waterSource, rules, latitude, longitude, contactEmail, visitInstructions,
    plots: plots.map(({ number, size, sunlight, available }) => ({ number, size, sunlight, available })),
  };
}

const list = asyncHandler(async (req, res) => {
  const filter = { status: 'approved' };
  if (req.query.manage === 'true') {
    if (req.user.role === 'admin') delete filter.status;
    else if (req.user.role === 'coordinator') {
      delete filter.status;
      filter.$or = coordinatorGardenScopes(req.user);
    } else throw new HttpError(403, 'Only coordinators can manage gardens');
  }
  const gardens = await Garden.find(filter).select('-photos.data').sort('name');
  res.json(gardens.map((garden) => view(garden, req.user)));
});

const get = asyncHandler(async (req, res) => res.json(view(await loadGarden(req.params.id, req.user), req.user)));

const create = asyncHandler(async (req, res) => {
  const input = gardenInput(req);
  const area = readArea(input.area);
  const key = areaKey(area);
  if (req.user.role !== 'admin' && !coordinatorAreaKeys(req.user).includes(key)) {
    throw new HttpError(403, 'You can only register gardens in an area approved for you');
  }
  const garden = await Garden.create({
    ...input,
    area,
    areaKey: key,
    coordinator: req.user._id,
    photos: (req.files ?? []).map(readPhoto),
  });
  res.status(201).json(view(garden, req.user));
});

const update = asyncHandler(async (req, res) => {
  const { area, visitInstructions, ...input } = gardenInput(req);
  const name = area === undefined ? undefined : readArea(area);
  const photos = req.files?.length && req.files.map(readPhoto);
  const garden = await Garden.db.transaction(async (session) => {
    const record = await loadGarden(req.params.id, req.user, true, session);
    if (!manages(record, req.user)) throw new HttpError(403, 'Only this garden’s coordinators can edit it');
    if (name !== undefined) {
      const key = areaKey(name);
      if (req.user.role === 'admin') {
        record.area = name;
        record.areaKey = key;
      } else if (key !== record.areaKey) throw new HttpError(403, 'Only an administrator can change a garden’s area');
    }
    const removed = record.plots.filter(({ number }) => !input.plots.some((plot) => plot.number === number));
    if (removed.length && await PlotBooking.exists({
      garden: record._id, plotNumber: { $in: removed.map(({ number }) => number) },
      status: { $in: ['pending', 'waitlisted', 'approved'] }, endsOn: { $gte: today() },
    }).session(session)) {
      throw new HttpError(409, 'Cancel or decline outstanding bookings before removing their plots');
    }
    Object.assign(record, input);
    if (visitInstructions !== undefined) record.visitInstructions = visitInstructions;
    if (photos) record.photos = photos;
    if (record.status === 'rejected') record.status = 'pending';
    await record.save();
    return record;
  });
  res.json(view(garden, req.user));
});

const review = asyncHandler(async (req, res) => {
  const status = req.body?.status;
  if (!['approved', 'rejected'].includes(status)) throw new HttpError(400, 'Choose approval or rejection');
  const garden = await Garden.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status }, $inc: { __v: 1 } }, { returnDocument: 'after' })
    .select('-photos.data');
  if (!garden) throw new HttpError(409, 'This garden is no longer pending review');
  res.json(view(garden, req.user));
});

const join = asyncHandler(async (req, res) => {
  const garden = await Garden.findOne({ _id: req.params.id, status: 'approved' }).select('name');
  if (!garden) throw new HttpError(404, 'Garden not found');
  await User.updateOne({ _id: req.user._id }, { $addToSet: { gardenMemberships: garden._id } });
  res.status(204).end();
});

const photo = asyncHandler(async (req, res) => {
  const garden = await loadGarden(req.params.id, req.user);
  const authorizedPhoto = garden.photos.id(req.params.photoId);
  if (!authorizedPhoto) throw new HttpError(404, 'Photo not found');
  const sameVersion = await Garden.findOne({ _id: garden._id, __v: garden.__v, 'photos._id': authorizedPhoto._id }, { photos: { $elemMatch: { _id: authorizedPhoto._id } } });
  if (!sameVersion?.photos[0]) throw new HttpError(404, 'Photo not found');
  sendPhoto(res, sameVersion.photos[0]);
});

module.exports = { list, get, create, update, review, join, photo, memberGarden, manages };
