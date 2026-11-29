const router = require('express').Router();
const c = require('../controllers/gardenController');
const { requireSession, requireRole } = require('../middleware/session');
const { upload } = require('../middleware/modulePhotos');

router.use(requireSession);
router.route('/').get(c.list).post(requireRole('coordinator', 'admin'), upload.array('photos', 3), c.create);
router.route('/:id').get(c.get).put(requireRole('coordinator', 'admin'), upload.array('photos', 3), c.update);
router.patch('/:id/review', requireRole('admin'), c.review);
router.put('/:id/membership', c.join);
router.get('/:id/photos/:photoId', c.photo);

module.exports = router;
