const fs = require('fs');
const path = require('path');
const CropJournal = require('../models/CropJournal');
const { HttpError, asyncHandler } = require('../middleware/error');
const { requireUser } = require('../middleware/user');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
const fileUrl = (file) => `/uploads/${file.filename}`;
const removeFiles = (urls = []) =>
  urls.forEach((u) => {
    if (!u || !u.startsWith('/uploads/')) return;
    fs.unlink(path.join(UPLOAD_DIR, path.basename(u)), () => {});
  });

const loadJournal = async (id) => {
  const journal = await CropJournal.findById(id).populate('owner', 'name area');
  if (!journal) throw new HttpError(404, 'Crop journal not found');
  return journal;
};

const JOURNAL_FIELDS = ['cropType', 'variety', 'sowingDate', 'seedSource', 'garden', 'plot', 'status', 'visibility'];
const pick = (src, keys) => Object.fromEntries(keys.filter((k) => src[k] !== undefined).map((k) => [k, src[k]]));

// GET /api/journals?owner=&garden=&cropType=&status=&search=
const listJournals = asyncHandler(async (req, res) => {
  const { owner, garden, cropType, status, search } = req.query;
  const filter = {};

  // With owner: that gardener's journals. Without: the shared garden feed.
  if (owner) filter.owner = (await requireUser(owner, 'owner'))._id;
  else filter.visibility = 'garden';

  if (garden) filter.garden = new RegExp(`^${escapeRegex(garden)}$`, 'i');
  if (cropType) filter.cropType = new RegExp(`^${escapeRegex(cropType)}$`, 'i');
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ cropType: rx }, { variety: rx }, { garden: rx }, { plot: rx }];
  }

  const journals = await CropJournal.find(filter).populate('owner', 'name area').sort({ updatedAt: -1 }).lean();

  res.json(
    journals.map(({ entries, ...j }) => {
      entries.sort((a, b) => b.date - a.date || b.createdAt - a.createdAt);
      return {
        ...j,
        entryCount: entries.length,
        lastEntryAt: entries[0]?.date ?? null,
        latestPhoto: j.coverPhoto || entries.find((e) => e.photos.length)?.photos[0] || '',
      };
    })
  );
});

// GET /api/journals/:id
const getJournal = asyncHandler(async (req, res) => {
  const journal = await loadJournal(req.params.id);
  if (journal.visibility === 'private' && !journal.owner?._id.equals(req.query.owner)) {
    throw new HttpError(404, 'Crop journal not found');
  }
  journal.entries.sort((a, b) => b.date - a.date);
  res.json(journal);
});

// POST /api/journals  (JSON or multipart with optional "coverPhoto" file)
const createJournal = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const owner = await requireUser(body.owner, 'owner');
  const data = pick(body, JOURNAL_FIELDS);
  if (req.file) data.coverPhoto = fileUrl(req.file);
  const journal = await CropJournal.create({ ...data, owner: owner._id });
  res.locals.uploadsSaved = true;
  res.status(201).json(await journal.populate('owner', 'name area'));
});

// PUT /api/journals/:id
const updateJournal = asyncHandler(async (req, res) => {
  const journal = await loadJournal(req.params.id);

  const previousCover = journal.coverPhoto;
  Object.assign(journal, pick(req.body ?? {}, JOURNAL_FIELDS));
  if (req.file) journal.coverPhoto = fileUrl(req.file);
  await journal.save();
  res.locals.uploadsSaved = true;
  if (req.file) removeFiles([previousCover]);
  res.json(journal);
});

// DELETE /api/journals/:id
const deleteJournal = asyncHandler(async (req, res) => {
  const journal = await loadJournal(req.params.id);

  const result = await CropJournal.deleteOne({ _id: journal._id, __v: journal.__v ?? { $exists: false } });
  if (!result.deletedCount) throw new HttpError(409, 'Journal changed. Reload it and try again.');
  removeFiles([journal.coverPhoto, ...journal.entries.flatMap((e) => e.photos)]);
  res.json({ message: 'Crop journal deleted', id: journal._id });
});

// POST /api/journals/:id/entries  (multipart: date, note, stage, photos[])
const addEntry = asyncHandler(async (req, res) => {
  const journal = await loadJournal(req.params.id);

  const { date, note, stage } = req.body ?? {};
  journal.entries.push({ date: date || new Date(), note, stage, photos: (req.files || []).map(fileUrl) });
  await journal.save();
  res.locals.uploadsSaved = true;
  res.status(201).json(journal.entries[journal.entries.length - 1]);
});

// PUT /api/journals/:id/entries/:entryId  (multipart: date, note, stage, photos[], removePhotos)
const updateEntry = asyncHandler(async (req, res) => {
  const journal = await loadJournal(req.params.id);

  const entry = journal.entries.id(req.params.entryId);
  if (!entry) throw new HttpError(404, 'Entry not found');

  const { date, note, stage, removePhotos } = req.body ?? {};
  if (date !== undefined) entry.date = date;
  if (note !== undefined) entry.note = note;
  if (stage !== undefined) entry.stage = stage;

  // removePhotos may arrive as a JSON array string, a single value or repeated fields
  let remove = removePhotos || [];
  if (typeof remove === 'string') {
    try {
      remove = JSON.parse(remove);
    } catch {
      remove = [remove];
    }
  }
  if (!Array.isArray(remove)) remove = [remove];
  const toRemove = entry.photos.filter((p) => remove.includes(p));
  entry.photos = entry.photos.filter((p) => !remove.includes(p)).concat((req.files || []).map(fileUrl));
  if (entry.photos.length > 5 && req.files?.length) throw new HttpError(400, 'An entry can have up to five photos');

  await journal.save();
  res.locals.uploadsSaved = true;
  removeFiles(toRemove);
  res.json(entry);
});

// DELETE /api/journals/:id/entries/:entryId
const deleteEntry = asyncHandler(async (req, res) => {
  const journal = await loadJournal(req.params.id);

  const entry = journal.entries.id(req.params.entryId);
  if (!entry) throw new HttpError(404, 'Entry not found');

  const photos = [...entry.photos];
  entry.deleteOne();
  await journal.save();
  removeFiles(photos);
  res.json({ message: 'Entry deleted', id: req.params.entryId });
});

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanupUploads(err, req, res, next) {
  if (!res.locals.uploadsSaved) {
    const files = req.file ? [req.file] : req.files || [];
    removeFiles(files.map(fileUrl));
  }
  next(err);
}

module.exports = {
  listJournals,
  getJournal,
  createJournal,
  updateJournal,
  deleteJournal,
  addEntry,
  updateEntry,
  deleteEntry,
  cleanupUploads,
  escapeRegex,
};
