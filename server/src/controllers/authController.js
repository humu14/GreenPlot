const User = require('../models/User');
const { HttpError, asyncHandler } = require('../middleware/error');
const { startSession } = require('../middleware/session');
const { assignedAreas } = require('../services/gardenArea');

const publicUser = (u) => ({
  _id: u._id, name: u.name, email: u.email, area: u.area, role: u.role,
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

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !(await user.matchPassword(password))) throw new HttpError(401, 'Invalid email or password');
  if (user.suspended) throw new HttpError(403, 'Account suspended');

  const profile = publicUser({
    ...user.toObject(), coordinatorAreas: await assignedAreas(user),
  });
  await startSession(req, res, user);
  res.json({ message: 'Login successful', user: profile });
});

const getSession = (req, res) => res.json({ user: publicUser(req.user) });

module.exports = { register, login, getSession };
