const { createHash, randomBytes } = require('node:crypto');
const Session = require('../models/Session');
const { HttpError, asyncHandler } = require('./error');
const { assignedAreas } = require('../services/gardenArea');

const cookieName = 'gp_session';
const lifetime = 7 * 24 * 60 * 60 * 1000;
const cookie = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api' };
const hash = (token) => createHash('sha256').update(token).digest('hex');
const requestToken = (req) => req.headers.cookie?.match(/(?:^|;\s*)gp_session=([a-f0-9]{64})(?:;|$)/)?.[1];

async function startSession(req, res, user) {
  const previous = requestToken(req);
  if (previous) await Session.deleteOne({ tokenHash: hash(previous) });
  const token = randomBytes(32).toString('hex');
  await Session.create({ user: user._id, tokenHash: hash(token), expiresAt: new Date(Date.now() + lifetime) });
  res.cookie(cookieName, token, { ...cookie, maxAge: lifetime });
}

const endSession = asyncHandler(async (req, res) => {
  const token = requestToken(req);
  if (token) await Session.deleteOne({ tokenHash: hash(token) });
  res.clearCookie(cookieName, cookie).status(204).end();
});

const requireSession = asyncHandler(async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const token = requestToken(req);
  if (!token) throw new HttpError(401, 'Sign in to continue');
  const session = await Session.findOne({ tokenHash: hash(token), expiresAt: { $gt: new Date() } })
    .populate({ path: 'user', select: '+address' });
  if (!session?.user) throw new HttpError(401, 'Your session expired. Sign in again.');
  if (session.user.suspended) throw new HttpError(403, 'Account suspended');
  req.user = { ...session.user.toObject(), coordinatorAreas: await assignedAreas(session.user) };
  next();
});

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'You do not have access to this action'));
  next();
};

module.exports = { startSession, endSession, requireSession, requireRole };
