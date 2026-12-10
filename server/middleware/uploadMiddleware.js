'use strict';

const multer = require('multer');
const path = require('path');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const allowedMimeTypes = [
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const detectImageMimeFromMagicBytes = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    // JPEG can technically have >= 3 header bytes, but any valid image file is >= 12 bytes
    if (Buffer.isBuffer(buffer) && buffer.length >= 3) {
      if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return 'image/jpeg';
      }
    }
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // HEIC / HEIF: ISO BMFF ("ftyp" at offset 4..8 + brand at 8..12)
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (HEIC_BRANDS.has(brand)) {
      return brand === 'mif1' || brand === 'msf1' ? 'image/heif' : 'image/heic';
    }
  }

  return null;
};

const sanitizeFilename = (originalName) => {
  const base = path.basename(String(originalName || 'upload')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'upload.bin';
};

const validateUploadedImages = (req, _res, next) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === 'object') {
    for (const group of Object.values(req.files)) {
      if (Array.isArray(group)) files.push(...group);
    }
  }

  for (const file of files) {
    const detectedMime = detectImageMimeFromMagicBytes(file.buffer);
    if (!detectedMime) {
      return next(
        ApiError.badRequest(
          'Uploaded file content does not match a valid image format (JPEG, PNG, WEBP, HEIC).'
        )
      );
    }
    file.mimetype = detectedMime;
    file.originalname = sanitizeFilename(file.originalname);
  }

  return next();
};

const withMagicByteValidation = (multerMiddleware) => (req, res, next) => {
  multerMiddleware(req, res, (err) => {
    if (err) return next(err);
    return validateUploadedImages(req, res, next);
  });
};

const fileFilter = (_req, file, cb) => {
  const mime = String(file.mimetype || '').toLowerCase();
  if (!allowedMimeTypes.includes(mime)) {
    return cb(ApiError.badRequest(`Invalid file type. Allowed: ${allowedMimeTypes.join(', ')}`));
  }
  cb(null, true);
};

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.upload.maxFileSizeMb * 1024 * 1024,
    files: env.upload.maxImagesPerItem,
  },
});

module.exports = {
  upload,
  detectImageMimeFromMagicBytes,
  validateUploadedImages,
  uploadSingle: (field = 'image') => withMagicByteValidation(upload.single(field)),
  uploadMultiple: (field = 'images', max = env.upload.maxImagesPerItem) =>
    withMagicByteValidation(upload.array(field, max)),
};
