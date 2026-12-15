const { Schema, model } = require('mongoose');

const requestSchema = new Schema({
  requester: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, maxlength: 1000 },
  requestedAt: { type: Date, default: Date.now },
  withdrawn: { type: Boolean, default: false },
});

const schema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  garden: { type: Schema.Types.ObjectId, ref: 'Garden', required: true },
  produce: { type: String, required: true, maxlength: 120 },
  quantity: { type: String, required: true, maxlength: 80 },
  mode: { type: String, enum: ['swap', 'giveaway'], required: true },
  description: { type: String, maxlength: 1500 },
  pickupDetails: { type: String, required: true, maxlength: 500, select: false },
  pickupStartsAt: { type: Date, required: true },
  pickupEndsAt: { type: Date, required: true },
  photos: [{ contentType: String, data: Buffer }],
  status: { type: String, enum: ['pending', 'open', 'rejected', 'accepted', 'completed', 'cancelled'], default: 'pending' },
  requests: [requestSchema],
  acceptedRequest: Schema.Types.ObjectId,
  acceptedAt: Date,
  confirmationSentAt: Date,
  confirmationLeaseUntil: Date,
  confirmationRecipients: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  ratings: [{
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    forMember: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    score: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  }],
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ status: 1, garden: 1, pickupEndsAt: 1 });
schema.index({ owner: 1 });
schema.index({ 'requests.requester': 1 });
schema.index({ 'ratings.forMember': 1 });

module.exports = model('HarvestSwap', schema);
