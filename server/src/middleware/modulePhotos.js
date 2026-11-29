const multer = require('multer');
const { HttpError } = require('./error');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 3, fields: 2, fieldSize: 64 * 1024 },
});

function readPhoto(file) {
  if (!file) throw new HttpError(400, 'Select an image to upload');
  const data = file.buffer;
  const header = data.subarray(0, 12);
  if (header.subarray(0, 3).toString('hex') === 'ffd8ff') return { contentType: 'image/jpeg', data };
  if (header.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return { contentType: 'image/png', data };
  if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') {
    return { contentType: 'image/webp', data };
  }
  throw new HttpError(400, 'Upload a JPEG, PNG, or WebP image');
}

function sendPhoto(res, photo) {
  res.type(photo.contentType).set('X-Content-Type-Options', 'nosniff').send(photo.data);
}

module.exports = { upload, readPhoto, sendPhoto };
