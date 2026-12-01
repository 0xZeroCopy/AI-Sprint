import { Router } from 'express';
import { resumeUploadMiddleware } from '../middleware/upload.js';

export function createResumeRouter({ resumeController, requireAuth }) {
  const router = Router();
  router.use(requireAuth);
  router.post('/', resumeUploadMiddleware, resumeController.uploadOrCreate);
  router.get('/', resumeController.list);
  router.get('/:id', resumeController.getById);
  router.delete('/:id', resumeController.remove);
  return router;
}
