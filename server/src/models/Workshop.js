const { Schema, model } = require('mongoose');

const registration = new Schema({
  member: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
  status: { type: String, enum: ['confirmed', 'waitlisted', 'cancelled'], required: true },
  registeredAt: { type: Date, required: true, default: Date.now },
  attendance: { type: String, enum: ['present', 'absent'] },
});

const schema = new Schema({
  garden: { type: Schema.Types.ObjectId, ref: 'Garden', required: true },
  organizer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, maxlength: 120 },
  description: { type: String, required: true, maxlength: 3000 },
  location: { type: String, required: true, maxlength: 250 },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  capacity: { type: Number, required: true, min: 1, max: 500, validate: Number.isInteger },
  registrations: [registration],
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ garden: 1, startsAt: 1 });
schema.index({ 'registrations.member': 1, startsAt: 1 });

module.exports = model('Workshop', schema);
