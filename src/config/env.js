import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  JWT_SECRET: z.string().min(32).optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  STORAGE_DRIVER: z.enum(['memory', 'mongo']).default('memory'),
  MONGO_URI: z.string().default('mongodb://127.0.0.1:27017/resume_matcher'),
  LLM_PROVIDER: z.enum(['openai', 'gemini', 'none']).default('openai'),
  LLM_API_KEY: z.string().optional().default(''),
  LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
});

/**
 * Loads and validates runtime configuration from environment variables.
 * In production, JWT_SECRET must be explicitly set.
 */
export function loadConfig(overrides = {}) {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  if (data.NODE_ENV === 'production' && !data.JWT_SECRET) {
    throw new Error('JWT_SECRET must be set in production mode.');
  }
  if (data.NODE_ENV === 'production' && data.JWT_SECRET.startsWith('replace-with')) {
    throw new Error('A real JWT_SECRET must be set in production mode.');
  }

  return {
    port: data.PORT,
    nodeEnv: data.NODE_ENV,
    logLevel: data.NODE_ENV === 'test' ? 'silent' : data.LOG_LEVEL,
    jwtSecret: data.JWT_SECRET || 'dev-only-insecure-secret-change-me-please',
    jwtExpiresIn: data.JWT_EXPIRES_IN,
    storageDriver: data.STORAGE_DRIVER,
    mongoUri: data.MONGO_URI,
    llm: {
      provider: data.LLM_API_KEY ? data.LLM_PROVIDER : 'none',
      apiKey: data.LLM_API_KEY,
      baseUrl: data.LLM_BASE_URL.replace(/\/+$/, ''),
      model: data.LLM_MODEL,
      timeoutMs: data.LLM_TIMEOUT_MS,
    },
  };
}
