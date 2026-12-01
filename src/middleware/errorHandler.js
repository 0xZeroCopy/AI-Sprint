import { AppError } from '../utils/errors.js';

/**
 * Centralized Express error handler returning uniform JSON error envelopes.
 */
export function createErrorHandler(logger) {
  return (err, req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
        },
      });
    }

    logger?.error({ err, path: req.path, method: req.method }, 'Unhandled request error');
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected internal error occurred.',
      },
    });
  };
}
