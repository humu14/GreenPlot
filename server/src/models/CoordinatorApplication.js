const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  garden: { type: mongoose.Schema.Types.ObjectId, ref: 'Garden' },
  requestNewGarden: { type: Boolean, default: false },
  gardenName: { type: String, trim: true, maxlength: 120, required() { return this.requestNewGarden; } },
  gardenAddress: { type: String, trim: true, maxlength: 250, required() { return this.requestNewGarden; } },
  area: { type: String, maxlength: 120 },
  note: { type: String, required: true, trim: true, maxlength: 1200 },
  proofUrl: { type: String, required: true, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
}, { timestamps: true });

schema.index({ applicant: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
module.exports = mongoose.model('CoordinatorApplication', schema);
