const { HttpError } = require('./error');

function readText(value, label, max, required = false) {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) {
    throw new HttpError(400, `Enter a valid ${label} (up to ${max} characters)`);
  }
  return value.trim();
}

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactText = (text) => new RegExp(`^${escapeRegex(text)}$`, 'i');

module.exports = { readText, escapeRegex, exactText };
