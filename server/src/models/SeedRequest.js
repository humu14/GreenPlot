const mongoose = require('mongoose');

const seedRequestSchema = new mongoose.Schema(
  {
    seed: { type: mongoose.Schema.Types.ObjectId, ref: 'Seed', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    borrower: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    quantity: { type: Number, required: [true, 'Quantity is required'], min: [1, 'Quantity must be at least 1'] },
    message: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'declined', 'returned', 'cancelled'],
      default: 'pending',
    },
    decidedAt: Date,
    returnedAt: Date,
    returnedQuantity: { type: Number, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SeedRequest', seedRequestSchema);
