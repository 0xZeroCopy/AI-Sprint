import { AuthenticationError } from '../utils/errors.js';

/**
 * Express middleware enforcing Bearer JWT authentication and verifying user existence.
 */
export function createAuthMiddleware({ authService, userRepo }) {
  return async function requireAuth(req, _res, next) {
    try {
      const header = req.headers.authorization || '';
      if (!header.startsWith('Bearer ')) {
        throw new AuthenticationError('Missing or malformed Authorization header.');
      }

      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw new AuthenticationError('Authentication token is empty.');
      }

      const payload = authService.verifyToken(token);
      const user = await userRepo.findById(payload.sub);
      if (!user) {
        throw new AuthenticationError('User session is no longer valid. Please log in again.');
      }

      req.user = authService.sanitizeUser(user);
      next();
    } catch (err) {
      next(err);
    }
  };
}
