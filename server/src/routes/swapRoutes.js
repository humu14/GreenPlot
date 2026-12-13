const router = require('express').Router();
const Garden = require('../models/Garden');
const HarvestSwap = require('../models/HarvestSwap');
const { manages } = require('../controllers/gardenController');
const { HttpError } = require('../middleware/error');
const { requireSession } = require('../middleware/session');
const { readPhoto, sendPhoto, upload } = require('../middleware/modulePhotos');
const { readText } = require('../middleware/text');
const { readDateTime, dayMs } = require('../services/gardenTime');
const { coordinatorAreaKeys } = require('../services/gardenArea');
const email = require('../services/swapEmail');

router.use(requireSession);

const gardenFields = 'name areaKey status';
const same = (a, b) => a != null && b != null && String(a._id ?? a) === String(b._id ?? b);
const accepted = (swap) => swap.requests.find((request) => same(request._id, swap.acceptedRequest));
const participant = (swap, user) => same(swap.owner, user._id) || same(accepted(swap)?.requester, user._id);
const canView = (swap, user) => swap.garden && (same(swap.owner, user._id) || manages(swap.garden, user)
  || swap.requests.some((request) => same(request.requester, user._id)) || (swap.garden.status === 'approved' && swap.status === 'open'));

async function loadSwap(id, withPhoto = null) {
  const swap = await HarvestSwap.findById(id).select(withPhoto ? '+pickupDetails' : '+pickupDetails -photos.data')
    .populate('garden', gardenFields);
  if (!swap) throw new HttpError(404, 'Swap listing not found');
  return swap;
}

function reviewAccess(swap, user) {
  return swap.garden?.status === 'approved' && manages(swap.garden, user);
}

function viewSwap(swap, user, scores) {
  const owns = same(swap.owner, user._id);
  const canReview = reviewAccess(swap, user);
  const { _id, owner, garden, mode, produce, quantity, description, pickupStartsAt, pickupEndsAt, photos } = swap;
  const status = ['pending', 'open'].includes(swap.status) && pickupEndsAt <= new Date() ? 'expired' : swap.status;
  const ownRequest = swap.requests.find((request) => same(request.requester, user._id) && !request.withdrawn);
  const requestView = (request) => ({
    _id: request._id, name: request.requester?.name ?? 'Former member', message: request.message,
    trust: scores.get(String(request.requester?._id)), requestedAt: request.requestedAt, status: request.withdrawn ? 'withdrawn'
      : same(request._id, swap.acceptedRequest) ? 'accepted' : status === 'open' ? 'pending' : 'closed',
  });
  return {
    _id, owner: owner?.name ?? 'Former member', trust: scores.get(String(owner?._id)),
    garden: { _id: garden._id, name: garden.name }, mode, produce, quantity, description, pickupStartsAt, pickupEndsAt, status,
    photos: photos.map((photo) => `/api/harvest-swaps/${_id}/photos/${photo._id}`),
    owns, canReview, requests: owns ? swap.requests.map(requestView) : [],
    ownRequest: ownRequest && requestView(ownRequest),
    pickupDetails: participant(swap, user) ? swap.pickupDetails : undefined,
    canRate: status === 'completed' && participant(swap, user) && !swap.ratings.some((rating) => same(rating.by, user._id)),
    confirmation: participant(swap, user) && swap.acceptedAt ? (
      swap.confirmationSentAt ? 'sent' : Date.now() - swap.acceptedAt >= dayMs ? 'expired' : email.configured() ? 'retry' : 'unconfigured'
    ) : undefined,
  };
}

async function trustScores(ids) {
  const rows = await HarvestSwap.aggregate([
    { $match: { status: 'completed', 'ratings.forMember': { $in: ids } } },
    { $unwind: '$ratings' },
    { $match: { 'ratings.forMember': { $in: ids } } },
    { $group: { _id: '$ratings.forMember', average: { $avg: '$ratings.score' }, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map(({ _id, average, count }) => [String(_id), { average, count }]));
}

router.get('/', async (req, res) => {
  const approvedGardenIds = await Garden.distinct('_id', { status: 'approved' });
  const choices = [
    { garden: { $in: approvedGardenIds }, status: 'open', pickupEndsAt: { $gt: new Date() } },
    { owner: req.user._id },
    { 'requests.requester': req.user._id },
  ];
  if (req.user.role === 'admin') choices.push({ status: 'pending', garden: { $in: approvedGardenIds } });
  if (req.user.role === 'coordinator') {
    const gardenIds = await Garden.distinct('_id', { status: 'approved', areaKey: { $in: coordinatorAreaKeys(req.user) } });
    choices.push({ status: 'pending', garden: { $in: gardenIds } });
  }
  const filter = { $or: req.query.mine === 'true' ? choices.slice(1, 3) : choices };
  const swaps = await HarvestSwap.find(filter).select('+pickupDetails -photos.data').populate('garden', gardenFields)
    .populate('owner requests.requester', 'name').sort({ createdAt: -1 }).limit(100).lean();
  const visible = swaps.filter((swap) => canView(swap, req.user));
  const ids = visible.flatMap((swap) => [swap.owner?._id, ...swap.requests.map((request) => request.requester?._id)]).filter(Boolean);
  const scores = await trustScores(ids);
  res.json(visible.map((swap) => viewSwap(swap, req.user, scores)));
});

router.post('/', upload.array('photos', 3), async (req, res) => {
  let body;
  try { body = JSON.parse(req.body?.listing); } catch { throw new HttpError(400, 'Enter the listing details'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Enter the listing details');
  const garden = await Garden.exists({ _id: body.garden, status: 'approved' });
  if (!garden) throw new HttpError(404, 'Approved garden not found');
  if (!['swap', 'giveaway'].includes(body.mode)) throw new HttpError(400, 'Choose swap or giveaway');
  const pickupStartsAt = readDateTime(body.pickupStartsAt, 'pickup start');
  const pickupEndsAt = readDateTime(body.pickupEndsAt, 'pickup end');
  if (pickupStartsAt <= new Date() || pickupEndsAt <= pickupStartsAt) throw new HttpError(400, 'Choose a future pickup window');
  const photos = (req.files ?? []).map(readPhoto);
  if (!photos.length) throw new HttpError(400, 'Add at least one photo');
  const swap = await HarvestSwap.create({
    owner: req.user._id, garden: garden._id, mode: body.mode, photos, pickupStartsAt, pickupEndsAt,
    produce: readText(body.produce, 'produce name', 120, true),
    description: readText(body.description, 'description', 1500),
    quantity: readText(body.quantity, 'quantity', 80, true),
    pickupDetails: readText(body.pickupDetails, 'pickup details', 500, true),
  });
  res.status(201).json({ id: swap._id });
});

router.get('/:id/photos/:photoId', async (req, res) => {
  const swap = await loadSwap(req.params.id, true);
  if (!canView(swap, req.user)) throw new HttpError(404, 'Photo not found');
  const photo = swap.photos.id(req.params.photoId);
  if (!photo) throw new HttpError(404, 'Photo not found');
  sendPhoto(res, photo);
});

router.put('/:id/review', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (!reviewAccess(swap, req.user) || same(swap.owner, req.user._id)) throw new HttpError(403, 'A different area coordinator or administrator must review this listing');
  const { status } = req.body ?? {};
  if (!['open', 'rejected'].includes(status)) throw new HttpError(400, 'Choose approve or reject');
  if (swap.status !== 'pending') throw new HttpError(409, 'This listing was already reviewed');
  if (status === 'open' && swap.pickupEndsAt <= new Date()) throw new HttpError(409, 'The pickup window has passed');
  swap.status = status;
  await swap.save();
  res.sendStatus(204);
});

router.post('/:id/requests', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (swap.garden?.status !== 'approved' || swap.status !== 'open' || swap.pickupEndsAt <= new Date()) throw new HttpError(404, 'Open swap listing not found');
  if (same(swap.owner, req.user._id)) throw new HttpError(403, 'You own this listing');
  if (swap.requests.some((request) => same(request.requester, req.user._id) && !request.withdrawn)) {
    throw new HttpError(409, 'You already requested this listing');
  }
  if (swap.requests.length >= 200) throw new HttpError(409, 'This listing has reached its request limit');
  swap.requests.push({ requester: req.user._id, message: readText(req.body?.message, 'message', 1000) });
  await swap.save();
  res.sendStatus(201);
});

router.delete('/:id/requests/:requestId', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  const request = swap.requests.id(req.params.requestId);
  if (!request || !same(request.requester, req.user._id)) throw new HttpError(404, 'Request not found');
  if (swap.status !== 'open' || swap.pickupEndsAt <= new Date()) throw new HttpError(409, 'This request can no longer be withdrawn');
  request.withdrawn = true;
  await swap.save();
  res.sendStatus(204);
});

router.put('/:id/requests/:requestId/accept', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (!same(swap.owner, req.user._id)) throw new HttpError(403, 'Only the lister can accept a request');
  const request = swap.requests.id(req.params.requestId);
  if (!request || request.withdrawn) throw new HttpError(404, 'Active request not found');
  if (swap.status === 'accepted' && same(swap.acceptedRequest, request._id)) {
    return res.json({ email: await email.confirmPickup(swap) });
  }
  if (swap.garden?.status !== 'approved' || swap.status !== 'open' || swap.pickupEndsAt <= new Date()) throw new HttpError(409, 'This listing is no longer open');
  swap.status = 'accepted';
  swap.acceptedRequest = request._id;
  swap.acceptedAt = new Date();
  await swap.save();
  res.json({ email: await email.confirmPickup(swap) });
});

router.post('/:id/confirmation', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (!participant(swap, req.user) || !swap.acceptedAt) throw new HttpError(404, 'Confirmed pickup not found');
  res.json({ email: await email.confirmPickup(swap) });
});

router.put('/:id/complete', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (!same(swap.owner, req.user._id)) throw new HttpError(403, 'Only the lister can mark the pickup complete');
  if (swap.status !== 'accepted' || swap.pickupStartsAt > new Date()) throw new HttpError(409, 'Complete the exchange once the pickup window has started');
  swap.status = 'completed';
  await swap.save();
  res.sendStatus(204);
});

router.put('/:id/rating', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (!participant(swap, req.user)) throw new HttpError(404, 'Exchange not found');
  if (swap.status !== 'completed') throw new HttpError(409, 'Rate a completed exchange');
  const { score } = req.body ?? {};
  if (!Number.isInteger(score) || score < 1 || score > 5) throw new HttpError(400, 'Choose a score from 1 to 5');
  if (swap.ratings.some((rating) => same(rating.by, req.user._id))) throw new HttpError(409, 'You already rated this exchange');
  const forMember = same(swap.owner, req.user._id) ? accepted(swap).requester : swap.owner;
  swap.ratings.push({ by: req.user._id, forMember, score });
  await swap.save();
  res.sendStatus(204);
});

router.delete('/:id', async (req, res) => {
  const swap = await loadSwap(req.params.id);
  if (!same(swap.owner, req.user._id)) throw new HttpError(403, 'Only the lister can cancel this listing');
  if (!['open', 'pending'].includes(swap.status)) throw new HttpError(409, 'This listing can no longer be cancelled');
  swap.status = 'cancelled';
  await swap.save();
  res.sendStatus(204);
});

module.exports = router;
