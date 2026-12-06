const router = require('express').Router();
const c = require('../controllers/seedController');
const { requireSession } = require('../middleware/session');

router.use(requireSession);
router.get('/crop-types', c.listCropTypes);
router.route('/').get(c.listSeeds).post(c.createSeed);
router.route('/:id').get(c.getSeed).put(c.updateSeed).delete(c.deleteSeed);
router.get('/:id/history', c.getSeedHistory);
router.post('/:id/requests', c.requestSeed);

module.exports = router;
