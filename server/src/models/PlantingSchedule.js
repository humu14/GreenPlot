const { Schema, model } = require('mongoose');

const months = {
  type: [{ type: Number, min: 1, max: 12, validate: Number.isInteger }],
  validate: (values) => values.length <= 12 && new Set(values).size === values.length,
};

const schema = new Schema({
  crop: { type: String, required: true, trim: true, maxlength: 100 },
  season: { type: String, required: true, trim: true, maxlength: 100 },
  sowMonths: { ...months, validate: (values) => values.length > 0 && months.validate(values) },
  transplantMonths: months,
  harvestMonths: { ...months, validate: (values) => values.length > 0 && months.validate(values) },
  transplantDays: { type: Number, min: 1, max: 730, validate: (value) => value == null || Number.isSafeInteger(value) },
  harvestDays: { type: Number, required: true, min: 1, max: 730, validate: Number.isSafeInteger },
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ crop: 1, season: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

module.exports = model('PlantingSchedule', schema);
