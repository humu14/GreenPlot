const mongoose = require('mongoose');
const User = require('../models/User');
const { HttpError } = require('./error');

// Loads a user by id (taken from the request body/query) and fails clearly if missing or unknown
async function requireUser(id, field) {
  if (!id) throw new HttpError(400, `${field} is required`);
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, `${field} is not a valid id`);
  const user = await User.findById(id);
  if (!user) throw new HttpError(404, `${field}: user not found`);
  if (user.suspended) throw new HttpError(403, 'Account suspended');
  return user;
}

module.exports = { requireUser };
