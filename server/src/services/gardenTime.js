const { HttpError } = require('../middleware/error');
const { readDate } = require('../middleware/dates');

const dayMs = 86400000;
const dhakaOffset = 6 * 3600000;
const timeZone = 'Asia/Dhaka';
const dayKey = (date = new Date()) => new Date(Number(date) + dhakaOffset).toISOString().slice(0, 10);
const localDay = () => new Date(dayKey());
const bookingEnd = (booking) => new Date(Number(booking.endsOn) + dayMs - dhakaOffset - 1000);

function readDateTime(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new HttpError(400, `Enter a valid ${label} in Dhaka time`);
  }
  readDate(value.slice(0, 10), label);
  return new Date(`${value}:00+06:00`);
}

module.exports = { dayMs, timeZone, dayKey, localDay, bookingEnd, readDateTime };
