import multer from 'multer';
import config from '../config/index.js';

const cfg = config();
const MB = 1024 * 1024;

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const audioTypes = [
    'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg',
    'audio/wav', 'audio/x-wav', 'audio/mp3',
  ];
  if (imageTypes.includes(file.mimetype) || audioTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
  }
}

/**
 * Complaint submission upload: one optional image + one optional audio file.
 */
export const complaintUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: Math.max(cfg.maxImageMb, cfg.maxAudioMb) * MB,
    files: 2,
  },
}).fields([
  { name: 'image', maxCount: 1 },
  { name: 'audio', maxCount: 1 },
]);

/**
 * Status-update upload: one optional resolution photo.
 */
export const statusImageUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: cfg.maxImageMb * MB,
    files: 1,
  },
}).fields([{ name: 'image', maxCount: 1 }]);

/**
 * Multer error handler middleware. Place after the multer middleware.
 */
export function handleMulterError(err, _req, res, next) {
  if (err instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE: `File too large (max ${cfg.maxImageMb} MB for images, ${cfg.maxAudioMb} MB for audio)`,
      LIMIT_FILE_COUNT: 'Too many files',
      LIMIT_UNEXPECTED_FILE: `Unsupported file type: ${err.field}`,
    };
    return res.status(400).json({
      success: false,
      error: { message: messages[err.code] || err.message, code: err.code },
    });
  }
  return next(err);
}
