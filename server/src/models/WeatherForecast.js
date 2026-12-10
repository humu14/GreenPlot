const { Schema, model } = require('mongoose');

const forecastDay = new Schema({
  date: String,
  low: Number,
  high: Number,
  rain: Number,
  wind: Number,
  conditions: String,
  hazards: [String],
}, { _id: false });

module.exports = model('WeatherForecast', new Schema({
  _id: { type: Schema.Types.ObjectId, ref: 'Garden' },
  checkedAt: Date,
  checkingUntil: Date,
  timezoneOffset: Number,
  days: [forecastDay],
}));
