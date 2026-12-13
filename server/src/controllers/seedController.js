const Seed = require('../models/Seed');
const SeedRequest = require('../models/SeedRequest');
const { HttpError, asyncHandler } = require('../middleware/error');
const { requireOwnFilter } = require('../middleware/user');
const { escapeRegex } = require('./journalController');

const SEED_FIELDS = ['cropType', 'variety', 'quantity', 'unit', 'harvestYear', 'growingNotes'];
const pick = (src, keys) => Object.fromEntries(keys.filter((k) => src[k] !== undefined).map((k) => [k, src[k]]));

const positiveQuantity = (value) => {
  const quantity = typeof value === 'string' ? Number(value) : value;
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new HttpError(400, 'Quantity must be a positive whole number');
  }
  return quantity;
};

const loadSeed = async (id, session) => {
  const seed = await Seed.findById(id).session(session ?? null).populate('owner', 'name area');
  if (!seed) throw new HttpError(404, 'Seed listing not found');
  return seed;
};

const ensureOwner = (seed, user) => {
  if (!seed.owner?._id.equals(user._id)) throw new HttpError(403, 'Only the owner can manage this listing');
};

// GET /api/seeds?search=&cropType=&availableOnly=true&mine=true
const listSeeds = asyncHandler(async (req, res) => {
  const { search, cropType, availableOnly, mine, owner } = req.query;
  const filter = {};
  if (cropType) filter.cropType = new RegExp(`^${escapeRegex(cropType)}$`, 'i');
  if (availableOnly === 'true') filter.available = { $gt: 0 };
  requireOwnFilter(owner, req.user);
  if (mine === 'true' || owner) filter.owner = req.user._id;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ cropType: rx }, { variety: rx }, { growingNotes: rx }];
  }

  const seeds = await Seed.find(filter).populate('owner', 'name area').sort({ createdAt: -1 }).lean();

  // Attach borrow counts for the "borrowing history" summary
  const counts = await SeedRequest.aggregate([
    { $match: { seed: { $in: seeds.map((s) => s._id) }, status: { $in: ['approved', 'returned'] } } },
    { $group: { _id: '$seed', timesBorrowed: { $sum: 1 } } },
  ]);
  const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.timesBorrowed]));

  res.json(seeds.map((s) => ({ ...s, timesBorrowed: countMap[String(s._id)] || 0 })));
});

// GET /api/seeds/crop-types
const listCropTypes = asyncHandler(async (req, res) => {
  const types = await Seed.distinct('cropType');
  res.json(types.sort((a, b) => a.localeCompare(b)));
});

// GET /api/seeds/:id
const getSeed = asyncHandler(async (req, res) => {
  res.json(await loadSeed(req.params.id));
});

// GET /api/seeds/:id/history
const getSeedHistory = asyncHandler(async (req, res) => {
  const seed = await loadSeed(req.params.id);

  const historyQuery = SeedRequest.find({ seed: seed._id, status: { $in: ['approved', 'returned'] } })
    .populate('borrower', 'name area')
    .sort({ createdAt: -1 });
  if (!seed.owner?._id.equals(req.user._id)) historyQuery.select('-message');
  const history = await historyQuery;

  res.json({
    seed: { _id: seed._id, cropType: seed.cropType, variety: seed.variety, quantity: seed.quantity, available: seed.available },
    totalLoans: history.length,
    currentlyBorrowed: history.filter((h) => h.status === 'approved').reduce((n, h) => n + h.quantity, 0),
    history,
  });
});

// POST /api/seeds
const createSeed = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const seed = await Seed.create({ ...pick(body, SEED_FIELDS), quantity: positiveQuantity(body.quantity), owner: req.user._id });
  res.status(201).json(await seed.populate('owner', 'name area'));
});

// PUT /api/seeds/:id
const updateSeed = asyncHandler(async (req, res) => {
  const data = pick(req.body ?? {}, SEED_FIELDS);
  const seed = await Seed.db.transaction(async (session) => {
    const listing = await loadSeed(req.params.id, session);
    ensureOwner(listing, req.user);
    if (data.unit !== undefined && data.unit !== listing.unit && await SeedRequest.exists({
      seed: listing._id, status: { $in: ['pending', 'approved'] },
    }).session(session)) {
      throw new HttpError(409, 'Resolve pending requests and outstanding loans before changing the unit');
    }
    if (data.quantity !== undefined) {
      const quantity = data.quantity === 0 || data.quantity === '0' ? 0 : positiveQuantity(data.quantity);
      const loans = await SeedRequest.find({ seed: listing._id, status: 'approved' }).session(session).select('quantity');
      const lentOut = loans.reduce((total, loan) => total + loan.quantity, 0);
      if (quantity < lentOut) {
        throw new HttpError(400, `Quantity cannot be less than ${lentOut} (currently lent out)`);
      }
      listing.available = quantity - lentOut;
    }
    Object.assign(listing, data);
    await listing.save();
    return listing;
  });
  res.json(seed);
});

// DELETE /api/seeds/:id
const deleteSeed = asyncHandler(async (req, res) => {
  const id = await Seed.db.transaction(async (session) => {
    const seed = await loadSeed(req.params.id, session);
    ensureOwner(seed, req.user);
    await seed.deleteOne({ session });

    const outstanding = await SeedRequest.exists({ seed: seed._id, status: 'approved' }).session(session);
    if (outstanding) throw new HttpError(400, 'Cannot delete: some seeds are still lent out');

    await SeedRequest.updateMany({ seed: seed._id, status: 'pending' }, { status: 'cancelled' }, { session });
    return seed._id;
  });
  res.json({ message: 'Seed listing deleted', id });
});

// POST /api/seeds/:id/requests   body: { quantity, message }
const requestSeed = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const borrower = req.user._id;
  const quantity = positiveQuantity(body.quantity === undefined ? 1 : body.quantity);

  const request = await Seed.db.transaction(async (session) => {
    // A write to the listing serializes request creation with deletion and other requests.
    const seed = await Seed.findByIdAndUpdate(req.params.id, { $inc: { __v: 1 } }, { session, timestamps: false });
    if (!seed) throw new HttpError(404, 'Seed listing not found');
    if (seed.owner.equals(borrower)) throw new HttpError(400, 'You cannot request your own seeds');
    if (quantity > seed.available) throw new HttpError(400, `Only ${seed.available} ${seed.unit}(s) available`);

    const dup = await SeedRequest.exists({ seed: seed._id, borrower, status: 'pending' }).session(session);
    if (dup) throw new HttpError(409, 'You already have a pending request for this seed');

    return new SeedRequest({
      seed: seed._id,
      owner: seed.owner,
      borrower,
      quantity,
      message: body.message,
    }).save({ session });
  });
  res.status(201).json(request);
});

module.exports = { listSeeds, listCropTypes, getSeed, getSeedHistory, createSeed, updateSeed, deleteSeed, requestSeed };
