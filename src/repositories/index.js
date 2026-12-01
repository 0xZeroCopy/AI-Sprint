import { createMemoryRepositories } from './memory/memoryRepositories.js';
import { connectMongo } from './mongo/connection.js';
import { createMongoRepositories } from './mongo/mongoRepositories.js';

/**
 * Initializes the configured storage driver ("memory" or "mongo").
 */
export async function createRepositories(config, logger) {
  if (config.storageDriver === 'mongo') {
    await connectMongo(config.mongoUri, logger);
    return createMongoRepositories();
  }
  logger?.info('Using in-memory repository driver');
  return createMemoryRepositories();
}
