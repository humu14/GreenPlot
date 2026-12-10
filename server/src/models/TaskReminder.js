const { Schema, model } = require('mongoose');

const schema = new Schema({
  gardener: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  booking: { type: Schema.Types.ObjectId, ref: 'PlotBooking', required: true },
  garden: { type: Schema.Types.ObjectId, ref: 'Garden', required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  startsAt: { type: Date, required: true },
  repeatDays: { type: Number, required: true, min: 1, max: 90, validate: Number.isInteger },
  reminderMinutes: { type: Number, required: true, min: 0, max: 1440, validate: Number.isInteger },
  nextDueAt: { type: Date, required: true },
  lastCompletedAt: Date,
  cancelledAt: Date,
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ gardener: 1, nextDueAt: 1 });
schema.index({ garden: 1, nextDueAt: 1 });

module.exports = model('TaskReminder', schema);
