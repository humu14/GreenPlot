const { HttpError } = require('./error');

// Older clients can still scope list queries to their own account.
function requireOwnFilter(id, user) {
  if (id !== undefined && id !== String(user._id)) {
    throw new HttpError(403, 'You can only filter by your own account');
  }
}

module.exports = { requireOwnFilter };
