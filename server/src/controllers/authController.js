const User = require('../models/User');
const { HttpError, asyncHandler } = require('../middleware/error');
const { startSession } = require('../middleware/session');
const { assignedAreas } = require('../services/gardenArea');

const publicUser = (u) => ({
  _id: u._id, name: u.name, email: u.email, area: u.area, role: u.role,
  address: u.address ?? '',
  coordinatorAreas: u.coordinatorAreas ?? [],
});

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, email, password, area } = req.body ?? {};
  if (![name, email, password].every((value) => typeof value === 'string' && value.trim())) {
    throw new HttpError(400, 'Name, email and password are required');
  }
  if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters');

  const exists = await User.findOne({ email: email.trim().toLowerCase() });
  if (exists) throw new HttpError(409, 'Email already registered');

  // Role is never taken from the request body: everyone signs up as a gardener
  const user = await User.create({ name, email, password, area });
  await startSession(req, res, user);
  res.status(201).json({ message: 'Registered successfully', user: publicUser(user) });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    throw new HttpError(400, 'Email and password are required');
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password +address');
  if (!user || !(await user.matchPassword(password))) throw new HttpError(401, 'Invalid email or password');
  if (user.suspended) throw new HttpError(403, 'Account suspended');

  const profile = publicUser({
    ...user.toObject(), coordinatorAreas: await assignedAreas(user),
  });
  await startSession(req, res, user);
  res.json({ message: 'Login successful', user: profile });
});

const getSession = (req, res) => res.json({ user: publicUser(req.user) });

const updateProfile = asyncHandler(async (req, res) => {
  const changes = {};
  for (const [key, limit] of Object.entries({ name: 120, email: 254, area: 120, address: 250 })) {
    const value = req.body?.[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.trim().length > limit) {
      throw new HttpError(400, `Enter a valid ${key} of up to ${limit} characters`);
    }
    changes[key] = value.trim();
  }
  if (!Object.keys(changes).length) throw new HttpError(400, 'No profile fields provided');
  if (changes.name === '' || changes.email === '') throw new HttpError(400, 'Name and email are required');
  if (changes.email) {
    changes.email = changes.email.toLowerCase();
    if (changes.email !== req.user.email) {
      const account = await User.findById(req.user._id).select('+password');
      const password = req.body.currentPassword;
      if (!account || typeof password !== 'string' || !await account.matchPassword(password)) {
        throw new HttpError(403, 'Enter your current password to change your email');
      }
    }
  }
  try {
    const updated = await User.findOneAndUpdate(
      { _id: req.user._id, suspended: false, email: req.user.email },
      { $set: changes }, { runValidators: true, returnDocument: 'after' }
    ).select('+address');
    if (!updated) throw new HttpError(409, 'Your account changed. Reload and try again.');
    res.json({ user: publicUser({ ...updated.toObject(), coordinatorAreas: req.user.coordinatorAreas }) });
  } catch (error) {
    if (error.code === 11000) throw new HttpError(409, 'Email already registered');
    throw error;
  }
});

module.exports = { register, login, getSession, updateProfile };
