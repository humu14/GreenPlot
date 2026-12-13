const path = require('node:path');
const mongoose = require('mongoose');
const CropJournal = require('../src/models/CropJournal');
const photos = require('../src/services/journalPhotos');

async function syncImages({ backup = false } = {}) {
  const counts = { existing: 0, restored: 0, missing: 0, backedUp: 0 };
  const journals = CropJournal.find().select('coverPhoto entries.photos').lean().cursor();
  const seen = new Set();
  for await (const journal of journals) {
    for (const url of [journal.coverPhoto, ...journal.entries.flatMap(entry => entry.photos)]) {
      if (!url?.startsWith('/uploads/') || seen.has(url)) continue;
      seen.add(url);
      const name = url.slice('/uploads/'.length);
      let status;
      try {
        status = await photos.restore(name);
      } catch (error) {
        counts.missing++;
        console.warn('Could not restore journal photo:', name, error.code || error.name);
        continue;
      }
      counts[status]++;
      if (status === 'missing') console.warn('Original unavailable:', name);
      if (backup && status === 'existing' && !name.startsWith('greenplot-demo-')) counts.backedUp += await photos.backup(name);
    }
  }
  console.log('Journal photos:', counts);
  return counts;
}

if (require.main === module) {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
  mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 })
    .then(() => syncImages({ backup: process.argv.includes('--backup') }))
    .catch(error => {
      console.error('Image sync failed:', error.name, error.code || '');
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = syncImages;
