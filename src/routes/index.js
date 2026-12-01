import { Router } from 'express';
import { createAuthRouter } from './authRoutes.js';
import { createMatchRouter } from './matchRoutes.js';
import { createResumeRouter } from './resumeRoutes.js';

export function createApiRouter({
  authController,
  resumeController,
  matchController,
  healthController,
  requireAuth,
}) {
  const router = Router();
  router.get('/health', healthController.check);
  router.use('/auth', createAuthRouter({ authController, requireAuth }));
  router.use('/resumes', createResumeRouter({ resumeController, requireAuth }));
  router.use('/matches', createMatchRouter({ matchController, requireAuth }));
  return router;
}
