const mongoose = require('mongoose');

const seedSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cropType: { type: String, required: [true, 'Crop type is required'], trim: true },
    variety: { type: String, required: [true, 'Variety is required'], trim: true },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: 0,
      validate: {
        validator(value) {
          return Number.isSafeInteger(value) && (!this.isNew || value >= 1);
        },
        message: 'Quantity must be a positive whole number for a new listing',
      },
    },
    available: { type: Number, min: 0 },
    unit: { type: String, enum: ['packet', 'gram', 'seed'], default: 'packet' },
    harvestYear: {
      type: Number,
      required: [true, 'Harvest year is required'],
      min: [1990, 'Harvest year too old'],
      max: [2100, 'Harvest year invalid'],
    },
    growingNotes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

// New listings start fully available
seedSchema.pre('save', function setAvailable() {
  if (this.isNew && this.available == null) this.available = this.quantity;
});

seedSchema.index({ cropType: 1, variety: 1 });

module.exports = mongoose.model('Seed', seedSchema);
