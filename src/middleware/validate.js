import { ValidationError } from '../utils/errors.js';

/**
 * Validates req[target] ('body' | 'query' | 'params') against a Zod schema.
 */
export function validateRequest(schema, target = 'body') {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[target]);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ValidationError('Invalid request payload', details));
    }
    req[target] = parsed.data;
    next();
  };
}
