import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createRepositories } from './repositories/index.js';
import { createLogger } from './utils/logger.js';

async function bootstrap() {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const repositories = await createRepositories(config, logger);

  const app = createApp({ config, repositories, logger });

  const server = app.listen(config.port, () => {
    logger.info(
      {
        port: config.port,
        storageDriver: repositories.driver,
        llmProvider: config.llm.provider,
      },
      'Resume-Job Match Checker API listening'
    );
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    setTimeout(() => process.exit(1), 10000).unref();
    server.close(async () => {
      await repositories.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
