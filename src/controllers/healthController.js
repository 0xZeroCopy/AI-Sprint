import { asyncHandler } from '../utils/asyncHandler.js';

export function createHealthController({ repositories, llmAdapter }) {
  return {
    check: asyncHandler(async (_req, res) => {
      const storage = await repositories.healthCheck();
      res.status(200).json({
        status: storage.status === 'ok' ? 'ok' : 'degraded',
        storage,
        matchingEngine: {
          mode: llmAdapter.isConfigured ? 'hybrid' : 'deterministic_fallback',
          llmConfigured: llmAdapter.isConfigured,
        },
        timestamp: new Date().toISOString(),
      });
    }),
  };
}
