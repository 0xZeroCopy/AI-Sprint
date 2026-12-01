import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuthController } from './controllers/authController.js';
import { createHealthController } from './controllers/healthController.js';
import { createMatchController } from './controllers/matchController.js';
import { createResumeController } from './controllers/resumeController.js';
import { createLlmAdapter } from './domain/llmAdapter.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { createApiRouter } from './routes/index.js';
import { createAuthService } from './services/authService.js';
import { createMatchService } from './services/matchService.js';
import { createResumeService } from './services/resumeService.js';
import { NotFoundError } from './utils/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

/**
 * Composes the Express application with injected config, repositories, and adapters.
 */
export function createApp({ config, repositories, logger, llmAdapter: customLlmAdapter }) {
  const app = express();
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || 0);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.tailwindcss.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
        },
      },
    })
  );
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  if (config.nodeEnv !== 'test') {
    app.use(
      ['/api/v1/auth/login', '/api/v1/auth/register'],
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
      })
    );
    app.use(
      '/api/',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 120,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
      })
    );
  }

  const llmAdapter = customLlmAdapter || createLlmAdapter(config.llm, { logger });

  const authService = createAuthService({
    userRepo: repositories.users,
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
  });

  const resumeService = createResumeService({
    resumeRepo: repositories.resumes,
  });

  const matchService = createMatchService({
    resumeService,
    jdRepo: repositories.jobDescriptions,
    matchReportRepo: repositories.matchReports,
    llmAdapter,
  });

  const requireAuth = createAuthMiddleware({
    authService,
    userRepo: repositories.users,
  });

  const apiRouter = createApiRouter({
    authController: createAuthController({ authService }),
    resumeController: createResumeController({ resumeService }),
    matchController: createMatchController({ matchService }),
    healthController: createHealthController({ repositories, llmAdapter }),
    requireAuth,
  });

  app.use('/api/v1', apiRouter);

  app.use(express.static(PUBLIC_DIR));

  app.use('/api', (_req, _res, next) => {
    next(new NotFoundError('Endpoint not found.'));
  });

  app.use((_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use(createErrorHandler(logger));

  return app;
}
