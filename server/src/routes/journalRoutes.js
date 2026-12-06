const router = require('express').Router();
const c = require('../controllers/journalController');
const upload = require('../middleware/upload');
const { requireSession } = require('../middleware/session');

router.use(requireSession);

router.route('/').get(c.listJournals).post(upload.single('coverPhoto'), c.createJournal);
router.route('/:id').get(c.getJournal).put(upload.single('coverPhoto'), c.updateJournal).delete(c.deleteJournal);
router.get('/:id/photos/:filename', c.getPhoto);

router.post('/:id/entries', upload.array('photos', 5), c.addEntry);
router.route('/:id/entries/:entryId').put(upload.array('photos', 5), c.updateEntry).delete(c.deleteEntry);

router.use(c.cleanupUploads);

module.exports = router;
