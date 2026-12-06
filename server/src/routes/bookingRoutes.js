const router = require('express').Router();
const c = require('../controllers/bookingController');
const { requireSession } = require('../middleware/session');

router.use(requireSession);
router.get('/plots', c.browse);
router.route('/').get(c.list).post(c.create);
router.patch('/:id/:action', c.change);

module.exports = router;
