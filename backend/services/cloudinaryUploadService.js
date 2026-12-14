// ==============================================================================
// Owner & Admin Multi-Photo Upload Service (Cloudinary + Sharp)
// Resizes uploads (JPG, PNG, WebP, max 5 MB each, up to 10 per stay) to 1600 px
// wide, compresses to WebP, and uploads to Cloudinary via CLOUDINARY_* env vars.
// Never stores binary image data in MongoDB.
// ==============================================================================
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const { AppError } = require('../middleware/errorHandler');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_PHOTOS_PER_STAY = 10;

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_PHOTOS_PER_STAY,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new AppError('Only JPG, PNG, and WebP images are allowed.', 400));
    }
    return cb(null, true);
  },
});

function getCloudinaryConfig() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

async function resizeAndCompressBuffer(buffer) {
  return sharp(buffer)
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

async function uploadBufferToCloudinary(buffer, folder = 'one-state-many-worlds/stays') {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new AppError(
      'Image upload host is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your backend environment variables (free Cloudinary account at cloudinary.com).',
      503
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const form = new FormData();
  form.append('file', `data:image/webp;base64,${buffer.toString('base64')}`);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`;
  const resp = await fetch(endpoint, { method: 'POST', body: form });
  const data = await resp.json();
  if (!resp.ok || !data.secure_url) {
    throw new AppError(data?.error?.message || 'Cloudinary image upload failed.', 502);
  }
  return {
    url: data.secure_url,
    publicId: data.public_id,
    width: data.width,
    height: data.height,
  };
}

async function processAndUploadOwnerPhotos(files, staySlug) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new AppError('Please select at least one image file (JPG, PNG, or WebP, max 5 MB each).', 400);
  }
  if (files.length > MAX_PHOTOS_PER_STAY) {
    throw new AppError(`You can upload up to ${MAX_PHOTOS_PER_STAY} photos per stay.`, 400);
  }
  if (!getCloudinaryConfig()) {
    throw new AppError(
      'Cloudinary is not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to your backend environment (Render / .env) to enable owner photo uploads.',
      503
    );
  }

  const folder = `one-state-many-worlds/stays/${String(staySlug || 'property').replace(/[^a-z0-9-]/gi, '-')}`;
  const uploaded = [];
  for (const file of files) {
    const compressed = await resizeAndCompressBuffer(file.buffer);
    const result = await uploadBufferToCloudinary(compressed, folder);
    uploaded.push(result);
  }
  return uploaded;
}

module.exports = {
  MAX_PHOTOS_PER_STAY,
  MAX_FILE_SIZE_BYTES,
  uploadMiddleware,
  getCloudinaryConfig,
  resizeAndCompressBuffer,
  processAndUploadOwnerPhotos,
};
