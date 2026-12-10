const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { HttpError } = require('../middleware/error');

const cloudPhotoPrefix = '/cloudinary/';
const isCloudPhoto = (photo) => photo?.startsWith(cloudPhotoPrefix);

function configuration() {
  try {
    const value = new URL(process.env.CLOUDINARY_URL);
    if (value.protocol !== 'cloudinary:' || !/^[\w-]+$/.test(value.hostname) || !value.username || !value.password) {
      throw new Error('Invalid Cloudinary URL');
    }
    return { cloud: value.hostname, key: decodeURIComponent(value.username), secret: decodeURIComponent(value.password) };
  } catch {
    throw new HttpError(503, 'Cloudinary is unavailable. Check the server configuration.');
  }
}

async function request(action, fields, file) {
  const { cloud, key, secret } = configuration();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const parameters = { ...fields, timestamp };
  const signed = Object.keys(parameters).sort().map((name) => `${name}=${parameters[name]}`).join('&');
  const signature = createHash('sha1').update(signed + secret).digest('hex');
  const body = new FormData();
  for (const [name, value] of Object.entries({ ...parameters, api_key: key, signature })) body.append(name, value);
  if (file) body.append('file', new Blob([await readFile(file.path)], { type: file.mimetype }), file.filename);
  let response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${action}`, {
      method: 'POST', body, signal: AbortSignal.timeout(15000), redirect: 'error',
    });
  } catch {
    throw new HttpError(502, 'Cloudinary could not complete the photo request. Try again later.');
  }
  if (!response.ok) {
    if (action === 'asset/download' && response.status === 404) throw new HttpError(404, 'Photo not found');
    throw new HttpError(502, 'Cloudinary could not complete the photo request. Try again later.');
  }
  return response;
}

async function uploadPhoto(file) {
  const response = await request('image/upload', {
    type: 'authenticated',
    format: file.filename.split('.').at(-1),
    discard_original_filename: 'true',
  }, file);
  const { asset_id: assetId } = await response.json().catch(() => ({}));
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(assetId ?? '')) throw new HttpError(502, 'Cloudinary returned an invalid photo response');
  return `${cloudPhotoPrefix}${assetId}/${file.filename}`;
}

async function downloadPhoto(photo) {
  const assetId = photo.split('/')[2];
  const response = await request('asset/download', { asset_id: assetId });
  try {
    return Buffer.from(await response.arrayBuffer());
  } catch {
    throw new HttpError(502, 'Cloudinary could not complete the photo request. Try again later.');
  }
}

async function deletePhoto(photo) {
  const assetId = photo.split('/')[2];
  await request('image/destroy', { asset_id: assetId });
}

module.exports = { isCloudPhoto, uploadPhoto, downloadPhoto, deletePhoto };
