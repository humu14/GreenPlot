const Seed = require('../models/Seed');
const SeedRequest = require('../models/SeedRequest');
const { HttpError, asyncHandler } = require('../middleware/error');
const { requireUser } = require('../middleware/user');

const POPULATE = [
  { path: 'seed', select: 'cropType variety unit available' },
  { path: 'owner', select: 'name area' },
  { path: 'borrower', select: 'name area' },
];

const transition = async (id, from, changes, session) => {
  const request = await SeedRequest.findOneAndUpdate(
    { _id: id, status: from },
    { $set: changes },
    { new: true, session }
  );
  if (request) return request;

  const current = await SeedRequest.findById(id).session(session ?? null);
  if (!current) throw new HttpError(404, 'Seed request not found');
  throw new HttpError(400, `Request is already ${current.status}`);
};

// GET /api/seed-requests?owner=<userId>  (incoming)  or  ?borrower=<userId>  (outgoing)  &status=
const listRequests = asyncHandler(async (req, res) => {
  const { owner, borrower, status } = req.query;
  if (!owner && !borrower) throw new HttpError(400, 'Provide owner (incoming) or borrower (outgoing) user id');

  const filter = {};
  if (owner) filter.owner = (await requireUser(owner, 'owner'))._id;
  if (borrower) filter.borrower = (await requireUser(borrower, 'borrower'))._id;
  if (status) filter.status = status;

  const requests = await SeedRequest.find(filter).populate(POPULATE).sort({ createdAt: -1 });
  res.json(requests);
});

// PATCH /api/seed-requests/:id/approve   (seed owner)
const approveRequest = asyncHandler(async (req, res) => {
  const r = await Seed.db.transaction(async (session) => {
    const request = await transition(req.params.id, 'pending', { status: 'approved', decidedAt: new Date() }, session);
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
  const r = await transition(req.params.id, 'pending', { status: 'declined', decidedAt: new Date() });
  res.json(await r.populate(POPULATE));
});

// PATCH /api/seed-requests/:id/cancel   (borrower, while pending)
const cancelRequest = asyncHandler(async (req, res) => {
  const r = await transition(req.params.id, 'pending', { status: 'cancelled' });
  res.json(await r.populate(POPULATE));
});

// PATCH /api/seed-requests/:id/return   (borrower) body: { returnedQuantity? }
const returnSeeds = asyncHandler(async (req, res) => {
  const r = await Seed.db.transaction(async (session) => {
    const request = await SeedRequest.findById(req.params.id).session(session);
    if (!request) throw new HttpError(404, 'Seed request not found');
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
