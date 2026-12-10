const { Schema, model } = require('mongoose');

const answerSchema = new Schema({
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, trim: true, required: true, maxlength: 5000 },
  votes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true });

const questionSchema = new Schema({
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, trim: true, required: true, maxlength: 160 },
  description: { type: String, trim: true, required: true, maxlength: 5000 },
  cropTag: { type: String, trim: true, required: true, maxlength: 60 },
  problemTag: { type: String, trim: true, required: true, maxlength: 60 },
  acceptedAnswer: { type: Schema.Types.ObjectId, default: null },
  answers: [answerSchema],
}, { timestamps: true });

questionSchema.index({ createdAt: -1, _id: -1 });

module.exports = model('Question', questionSchema);
