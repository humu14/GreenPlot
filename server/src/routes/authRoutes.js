const router = require('express').Router();
const { register, login, getSession } = require('../controllers/authController');
const { requireSession, endSession } = require('../middleware/session');

router.post('/register', register);
router.post('/login', login);
router.get('/session', requireSession, getSession);
router.post('/logout', endSession);

module.exports = router;
