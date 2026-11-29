const mongoose = require('mongoose');

const suggestion = new mongoose.Schema({
  species: { type: String, required: true },
  confidence: { type: Number, required: true, min: 0, max: 1 },
  commonNames: [String],
  care: [String],
}, { _id: false });

const confirmation = new mongoose.Schema({
  member: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  species: { type: String, required: true, trim: true, maxlength: 180 },
}, { _id: false });

const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  garden: { type: mongoose.Schema.Types.ObjectId, ref: 'Garden' },
  photo: {
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  suggestions: [suggestion],
  lowConfidence: { type: Boolean, required: true },
  sharedAt: Date,
  confirmations: [confirmation],
}, { timestamps: true });

schema.index({ owner: 1, createdAt: -1 });
schema.index({ garden: 1, sharedAt: -1 });
module.exports = mongoose.model('PlantIdentification', schema);
