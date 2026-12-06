// Image handling. With BLOB_READ_WRITE_TOKEN set (Vercel Blob), uploaded images
// are stored as files and only their URL is saved in the database. Without it,
// the (already compressed) image is kept inline as a data URL so the site still works.
const crypto = require('crypto');

const ALLOWED = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_BYTES = 3 * 1024 * 1024; // 3 MB after decoding

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function blobEnabled() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function isBlobUrl(url) {
  return typeof url === 'string' && /\.blob\.vercel-storage\.com\//.test(url);
}

// Accepts a data URL (new upload) or an existing http(s) URL; returns what to store.
async function storeImage(image, folder) {
  if (image === undefined || image === null || image === '') return '';
  if (typeof image !== 'string') throw badRequest('Image must be a string.');

  if (/^https?:\/\//i.test(image)) {
    if (image.length > 2048) throw badRequest('Image URL is too long.');
    return image;
  }

  const match = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!match) throw badRequest('Unsupported image format.');
  const [, mime, data] = match;
  const ext = ALLOWED[mime];
  if (!ext) throw badRequest('Only JPEG, PNG, WebP or GIF images are allowed.');
  const buffer = Buffer.from(data, 'base64');
  if (buffer.length > MAX_BYTES) throw badRequest('Image is too large (max 3 MB).');

  if (!blobEnabled()) return image;

  const { put } = require('@vercel/blob');
  const name = `${folder}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const blob = await put(name, buffer, { access: 'public', contentType: mime });
  return blob.url;
}

// Best-effort cleanup of an image we no longer use.
async function removeImage(url) {
  if (!blobEnabled() || !isBlobUrl(url)) return;
  try {
    const { del } = require('@vercel/blob');
    await del(url);
  } catch (err) {
    console.warn('Could not delete old image:', err.message);
  }
}

module.exports = { storeImage, removeImage };
