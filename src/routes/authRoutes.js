import { Router } from 'express';
import { z } from 'zod';
import { validateRequest } from '../middleware/validate.js';

const registerSchema = z.object({
  email: z.string().email('Valid email is required'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export function createAuthRouter({ authController, requireAuth }) {
  const router = Router();
  router.post('/register', validateRequest(registerSchema), authController.register);
  router.post('/login', validateRequest(loginSchema), authController.login);
  router.get('/me', requireAuth, authController.me);
  return router;
}
