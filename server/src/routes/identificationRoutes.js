const router = require('express').Router();
const Identification = require('../models/PlantIdentification');
const { memberGarden } = require('../controllers/gardenController');
const { requireSession } = require('../middleware/session');
const { HttpError, asyncHandler } = require('../middleware/error');
const { upload, readPhoto, sendPhoto } = require('../middleware/modulePhotos');
const { identify } = require('../services/plantId');

const lowConfidenceThreshold = 0.6;
router.use(requireSession);

function view(record, user) {
  return {
    _id: record._id,
    photoUrl: `/api/identifications/${record._id}/photo`,
    suggestions: record.suggestions,
    lowConfidence: record.lowConfidence,
    sharedAt: record.sharedAt,
    garden: record.garden,
    createdAt: record.createdAt,
    confirmations: record.confirmations.map(({ species }) => species),
    canConfirm: !record.owner.equals(user._id) && !record.confirmations.some(({ member }) => member.equals(user._id)),
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const records = await Identification.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json(records.map((record) => view(record, req.user)));
}));

router.post('/', upload.single('photo'), asyncHandler(async (req, res) => {
  const photo = readPhoto(req.file);
  const suggestions = await identify(photo);
  const record = await Identification.create({
    owner: req.user._id,
    photo,
    suggestions,
    lowConfidence: (suggestions[0]?.confidence ?? 0) < lowConfidenceThreshold,
  });
  res.status(201).json(view(record, req.user));
}));

router.get('/garden/:gardenId', asyncHandler(async (req, res) => {
  const garden = await memberGarden(req.params.gardenId, req.user);
  const records = await Identification.find({ garden: garden._id, sharedAt: { $exists: true } }).sort({ sharedAt: -1 });
  res.json(records.map((record) => view(record, req.user)));
}));

router.get('/:id/photo', asyncHandler(async (req, res) => {
  const record = await Identification.findById(req.params.id).select('owner garden sharedAt');
  if (!record) throw new HttpError(404, 'Identification not found');
  if (!record.owner.equals(req.user._id)) {
    if (!record.sharedAt) throw new HttpError(404, 'Identification not found');
    await memberGarden(record.garden, req.user);
  }
  const photo = await Identification.findById(record._id).select('photo.contentType +photo.data');
  if (!photo) throw new HttpError(404, 'Photo not found');
  sendPhoto(res, photo.photo);
}));

router.put('/:id/share', asyncHandler(async (req, res) => {
  const { gardenId } = req.body ?? {};
  if (typeof gardenId !== 'string' || !gardenId) throw new HttpError(400, 'Choose a garden');
  const record = await Identification.findOne({ _id: req.params.id, owner: req.user._id });
  if (!record) throw new HttpError(404, 'Identification not found');
  if (!record.lowConfidence) throw new HttpError(400, 'Only low-confidence results can be shared for confirmation');
  const garden = await memberGarden(gardenId, req.user);
  const shared = await Identification.findOneAndUpdate({
    _id: record._id,
    sharedAt: { $exists: false },
  }, { garden: garden._id, sharedAt: new Date() }, { returnDocument: 'after' });
  if (!shared) throw new HttpError(409, 'This identification has already been shared');
  res.json(view(shared, req.user));
}));

router.post('/:id/confirmations', asyncHandler(async (req, res) => {
  const species = req.body?.species;
  if (typeof species !== 'string' || !species.trim() || species.trim().length > 180) {
    throw new HttpError(400, 'Enter a plant name of up to 180 characters');
  }
  const record = await Identification.findOne({ _id: req.params.id, sharedAt: { $exists: true } });
  if (!record) throw new HttpError(404, 'Shared identification not found');
  await memberGarden(record.garden, req.user);
  if (record.owner.equals(req.user._id)) throw new HttpError(403, 'Another garden member must confirm this result');
  const updated = await Identification.findOneAndUpdate({
    _id: record._id,
    'confirmations.member': { $ne: req.user._id },
  }, { $push: { confirmations: { member: req.user._id, species: species.trim() } } }, { returnDocument: 'after', runValidators: true });
  if (!updated) throw new HttpError(409, 'You have already responded to this identification');
  res.status(201).json(view(updated, req.user));
}));

module.exports = router;
