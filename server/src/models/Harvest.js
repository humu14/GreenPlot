const { Schema, model } = require('mongoose');

const harvestSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  crop: { type: String, trim: true, required: true, maxlength: 100 },
  season: { type: String, trim: true, required: true, maxlength: 100 },
  date: { type: Date, required: true },
  quantity: { type: Number, required: true, min: 0.001, max: 1000000 },
  unit: { type: String, required: true, enum: ['kg', 'count'] },
  quality: { type: String, required: true, enum: ['excellent', 'good', 'fair', 'poor'] },
  note: { type: String, trim: true, maxlength: 2000, default: '' },
}, { timestamps: true, optimisticConcurrency: true });

harvestSchema.index({ owner: 1, date: -1, _id: -1 });

module.exports = model('Harvest', harvestSchema);
