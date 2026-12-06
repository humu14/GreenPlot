const { Schema, model } = require('mongoose');

const schema = new Schema({
  garden: { type: Schema.Types.ObjectId, ref: 'Garden', required: true },
  plotNumber: { type: Number, required: true, min: 1 },
  gardener: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  startsOn: { type: Date, required: true },
  endsOn: { type: Date, required: true },
  status: {
    type: String,
    enum: ['pending', 'waitlisted', 'approved', 'declined', 'cancelled', 'released'],
    default: 'pending',
  },
  approvedAt: Date,
  lastTendedAt: Date,
  warnedAt: Date,
  releaseAfter: Date,
  releasedAt: Date,
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ garden: 1, plotNumber: 1, status: 1, startsOn: 1, endsOn: 1 });
schema.index({ gardener: 1, createdAt: -1 });

module.exports = model('PlotBooking', schema);
