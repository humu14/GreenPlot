const mongoose = require('mongoose');

const entrySchema = new mongoose.Schema(
  {
    date: { type: Date, required: [true, 'Entry date is required'] },
    note: { type: String, required: [true, 'Entry note is required'], trim: true },
    stage: {
      type: String,
      enum: ['seed', 'germination', 'seedling', 'vegetative', 'flowering', 'fruiting', 'harvest', 'other'],
      default: 'other',
    },
    photos: [{ type: String }], // URL paths under /uploads
  },
  { timestamps: true }
);

const cropJournalSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cropType: { type: String, required: [true, 'Crop type is required'], trim: true },
    variety: { type: String, trim: true, default: '' },
    sowingDate: { type: Date, required: [true, 'Sowing date is required'] },
    seedSource: { type: String, trim: true, default: '' },
    garden: { type: String, required: [true, 'Garden is required'], trim: true },
    plot: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['active', 'harvested', 'failed'], default: 'active' },
    visibility: { type: String, enum: ['garden', 'private'], default: 'garden' },
    coverPhoto: { type: String, default: '' },
    entries: [entrySchema],
  },
  { timestamps: true, optimisticConcurrency: true }
);

cropJournalSchema.index({ garden: 1, cropType: 1 });

module.exports = mongoose.model('CropJournal', cropJournalSchema);
