const { HttpError } = require('./error');

const DAY_MS = 86400000;
const DHAKA_OFFSET = 6 * 3600000;
const today = () => new Date(Math.floor((Date.now() + DHAKA_OFFSET) / DAY_MS) * DAY_MS);
const dateOnly = (date) => date.toISOString().slice(0, 10);
const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);

function readDate(value, label) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value);
    if (date.getUTCFullYear() >= 1900 && date.getUTCFullYear() <= 9998 && dateOnly(date) === value) return date;
  }
  throw new HttpError(400, `Enter a valid ${label}`);
}

module.exports = { DHAKA_OFFSET, today, dateOnly, addDays, readDate };
