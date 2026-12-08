const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  area: { type: String, required: true, maxlength: 120 },
  coordinator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
});

module.exports = mongoose.model('AreaCoordinator', schema);
