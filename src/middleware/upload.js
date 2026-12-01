import multer from 'multer';
import path from 'node:path';
import { ValidationError } from '../utils/errors.js';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS = new Map([
  ['.pdf', 'pdf'],
  ['.docx', 'docx'],
  ['.txt', 'text'],
  ['.md', 'text'],
]);

const ALLOWED_MIME_TYPES = new Map([
  ['application/pdf', 'pdf'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
  ['text/plain', 'text'],
  ['text/markdown', 'text'],
]);

function detectSourceTypeFromMagicBytes(buffer, fallbackType) {
  if (!buffer || buffer.length === 0) return fallbackType;
  if (buffer.slice(0, 4).toString('ascii') === '%PDF') return 'pdf';
  if (buffer[0] === 0x50 && buffer[1] === 0x4b) return 'docx';
  if (fallbackType === 'text' && !buffer.includes(0x00)) return 'text';
  return null;
}

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const extType = ALLOWED_EXTENSIONS.get(ext);
    const mimeType = ALLOWED_MIME_TYPES.get(file.mimetype);

    if (!extType && !mimeType) {
      return cb(new ValidationError('Unsupported file type. Allowed: PDF, DOCX, TXT, MD.'));
    }
    cb(null, true);
  },
});

/**
 * Wraps multer single('resume') upload with magic-byte verification.
 */
export function resumeUploadMiddleware(req, res, next) {
  const handler = upload.single('resume');
  handler(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ValidationError('Uploaded file exceeds the 5 MB limit.'));
      }
      return next(new ValidationError(err.message));
    }
    if (err) return next(err);

    if (req.file) {
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      const declaredType =
        ALLOWED_EXTENSIONS.get(ext) || ALLOWED_MIME_TYPES.get(req.file.mimetype);
      const verifiedType = detectSourceTypeFromMagicBytes(req.file.buffer, declaredType);

      if (!verifiedType || (declaredType && verifiedType !== declaredType)) {
        return next(
          new ValidationError('File content does not match the declared PDF, DOCX, or text format.')
        );
      }
      req.file.detectedSourceType = verifiedType;
    }

    next();
  });
}
