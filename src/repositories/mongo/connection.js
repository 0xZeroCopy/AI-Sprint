import mongoose from 'mongoose';

/**
 * Connects Mongoose to MongoDB with sensible timeouts for server startup.
 */
export async function connectMongo(mongoUri, logger) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });
  logger?.info({ mongoUri: mongoUri.replace(/\/\/[^@]+@/, '//***@') }, 'Connected to MongoDB');
  return mongoose.connection;
}
