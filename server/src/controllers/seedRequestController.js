const Seed = require('../models/Seed');
const SeedRequest = require('../models/SeedRequest');
const { HttpError, asyncHandler } = require('../middleware/error');
const { requireOwnFilter } = require('../middleware/user');

const POPULATE = [
  { path: 'seed', select: 'cropType variety unit available' },
  { path: 'owner', select: 'name area' },
  { path: 'borrower', select: 'name area' },
];

const ensureParticipant = (request, role, userId) => {
  if (!request) throw new HttpError(404, 'Seed request not found');
  if (!request[role].equals(userId)) throw new HttpError(403, `Only the ${role} can perform this action`);
};

const transition = async (id, role, userId, changes, session) => {
  const request = await SeedRequest.findOneAndUpdate(
    { _id: id, [role]: userId, status: 'pending' },
    { $set: changes },
    { new: true, session }
  );
  if (request) return request;

  const current = await SeedRequest.findById(id).session(session ?? null);
  ensureParticipant(current, role, userId);
  throw new HttpError(400, `Request is already ${current.status}`);
};

// GET /api/seed-requests?type=incoming|outgoing&status=
const listRequests = asyncHandler(async (req, res) => {
  const { owner, borrower, type = owner ? 'incoming' : 'outgoing', status } = req.query;
  requireOwnFilter(owner, req.user);
  requireOwnFilter(borrower, req.user);
  if (!['incoming', 'outgoing'].includes(type)) throw new HttpError(400, 'type must be incoming or outgoing');

  const filter = { [type === 'incoming' ? 'owner' : 'borrower']: req.user._id };
  if (owner) filter.owner = req.user._id;
  if (borrower) filter.borrower = req.user._id;
  if (typeof status === 'string' && status) filter.status = status;

  const requests = await SeedRequest.find(filter).populate(POPULATE).sort({ createdAt: -1 });
  res.json(requests);
});

// PATCH /api/seed-requests/:id/approve   (seed owner)
const approveRequest = asyncHandler(async (req, res) => {
  const r = await Seed.db.transaction(async (session) => {
    const request = await transition(req.params.id, 'owner', req.user._id, { status: 'approved', decidedAt: new Date() }, session);
    const result = await Seed.updateOne(
      { _id: request.seed, available: { $gte: request.quantity } },
      { $inc: { available: -request.quantity } },
      { session }
    );
    if (!result.matchedCount) throw new HttpError(400, 'Not enough stock left to approve this request');
    return request;
  });
  r.$session(null);
  res.json(await r.populate(POPULATE));
});

// PATCH /api/seed-requests/:id/decline   (seed owner)
const declineRequest = asyncHandler(async (req, res) => {
  const r = await transition(req.params.id, 'owner', req.user._id, { status: 'declined', decidedAt: new Date() });
  res.json(await r.populate(POPULATE));
});

// PATCH /api/seed-requests/:id/cancel   (borrower, while pending)
const cancelRequest = asyncHandler(async (req, res) => {
  const r = await transition(req.params.id, 'borrower', req.user._id, { status: 'cancelled' });
  res.json(await r.populate(POPULATE));
});

// PATCH /api/seed-requests/:id/return   (borrower) body: { returnedQuantity? }
const returnSeeds = asyncHandler(async (req, res) => {
  const r = await Seed.db.transaction(async (session) => {
    const request = await SeedRequest.findById(req.params.id).session(session);
    ensureParticipant(request, 'borrower', req.user._id);
    if (request.status !== 'approved') throw new HttpError(400, 'Only approved (borrowed) seeds can be returned');

    const { returnedQuantity = request.quantity } = req.body ?? {};
    const quantity = typeof returnedQuantity === 'string' && returnedQuantity.trim() ? Number(returnedQuantity) : returnedQuantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new HttpError(400, 'returnedQuantity must be a whole number ≥ 0');
    }
    request.status = 'returned';
    request.returnedAt = new Date();
    request.returnedQuantity = quantity;
    await request.save();

    const result = await Seed.updateOne(
      { _id: request.seed },
      { $inc: { available: quantity, quantity: quantity - request.quantity } },
      { session }
    );
    if (!result.matchedCount) throw new HttpError(404, 'Seed listing not found');
    return request;
  });
  r.$session(null);
  res.json(await r.populate(POPULATE));
});

module.exports = { listRequests, approveRequest, declineRequest, cancelRequest, returnSeeds };
