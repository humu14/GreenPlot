const router = require('express').Router();
const { register, login, getSession, updateProfile } = require('../controllers/authController');
const { requireSession, endSession } = require('../middleware/session');

router.post('/register', register);
router.post('/login', login);
router.get('/session', requireSession, getSession);
router.patch('/profile', requireSession, updateProfile);
router.post('/logout', endSession);

module.exports = router;
