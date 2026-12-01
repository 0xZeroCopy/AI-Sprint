import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthenticationError, ConflictError } from '../utils/errors.js';

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

/**
 * Handles user registration, credential verification, and JWT issuance.
 */
export function createAuthService({ userRepo, jwtSecret, jwtExpiresIn }) {
  function signToken(user) {
    return jwt.sign(
      { sub: user.id, email: user.email, name: user.name },
      jwtSecret,
      { expiresIn: jwtExpiresIn }
    );
  }

  return {
    async register({ email, name, password }) {
      const existing = await userRepo.findByEmail(email);
      if (existing) {
        throw new ConflictError('An account with this email already exists.');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await userRepo.create({ email, name, passwordHash });
      if (!user) {
        throw new ConflictError('An account with this email already exists.');
      }

      const token = signToken(user);
      return { user: sanitizeUser(user), token };
    },

    async login({ email, password }) {
      const user = await userRepo.findByEmail(email);
      if (!user) {
        throw new AuthenticationError('Invalid email or password.');
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new AuthenticationError('Invalid email or password.');
      }

      const token = signToken(user);
      return { user: sanitizeUser(user), token };
    },

    verifyToken(token) {
      try {
        return jwt.verify(token, jwtSecret);
      } catch {
        throw new AuthenticationError('Invalid or expired authentication token.');
      }
    },

    sanitizeUser,
  };
}
