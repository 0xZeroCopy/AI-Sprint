import { Router } from 'express';
import { resumeUploadMiddleware } from '../middleware/upload.js';

export function createMatchRouter({ matchController, requireAuth }) {
  const router = Router();
  router.use(requireAuth);
  router.post('/', resumeUploadMiddleware, matchController.compare);
  router.get('/', matchController.list);
  router.get('/:id', matchController.getById);
  return router;
}
