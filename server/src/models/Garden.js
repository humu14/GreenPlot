const mongoose = require('mongoose');

const plot = new mongoose.Schema({
  number: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  size: { type: Number, required: true, min: 0.01 },
  sunlight: { type: String, required: true, enum: ['full sun', 'partial shade', 'full shade'] },
  available: { type: Boolean, default: true },
}, { _id: false });

const photo = new mongoose.Schema({
  contentType: { type: String, required: true },
  data: { type: Buffer, required: true },
});

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  type: { type: String, required: true, trim: true, maxlength: 80 },
  address: { type: String, required: true, trim: true, maxlength: 250 },
  area: { type: String, maxlength: 120 },
  areaKey: { type: String, index: true },
  totalArea: { type: Number, required: true, min: 0.01 },
  waterSource: { type: String, required: true, trim: true, maxlength: 160 },
  rules: { type: String, required: true, trim: true, maxlength: 3000 },
  latitude: { type: Number, required: true, min: -85, max: 85 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
  coordinator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  additionalCoordinators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  contactEmail: { type: String, required: true, trim: true, match: /^\S+@\S+\.\S+$/, maxlength: 254 },
  visitInstructions: { type: String, default: '', trim: true, maxlength: 600 },
  plots: {
    type: [plot],
    validate: {
      validator(plots) {
        return plots.length > 0 && plots.length <= 100
          && new Set(plots.map(({ number }) => number)).size === plots.length
          && Math.round(plots.reduce((area, item) => area + item.size, 0) * 100) <= Math.round(this.totalArea * 100);
      },
      message: 'Enter 1 to 100 uniquely numbered plots whose combined size fits the garden',
    },
  },
  photos: [photo],
  bookingRevision: { type: Number, default: 0, select: false },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
}, { timestamps: true, optimisticConcurrency: true });

module.exports = mongoose.model('Garden', schema);
