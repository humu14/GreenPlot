const router = require('express').Router();
const c = require('../controllers/seedRequestController');
const { requireSession } = require('../middleware/session');

router.use(requireSession);
router.get('/', c.listRequests);
router.patch('/:id/approve', c.approveRequest);
router.patch('/:id/decline', c.declineRequest);
router.patch('/:id/cancel', c.cancelRequest);
router.patch('/:id/return', c.returnSeeds);

module.exports = router;
