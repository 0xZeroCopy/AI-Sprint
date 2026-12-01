import pino from 'pino';

/**
 * Creates a structured Pino logger instance.
 */
export function createLogger(level = 'info') {
  return pino({
    level,
    redact: {
      paths: ['req.headers.authorization', 'password', 'passwordHash', 'llm.apiKey'],
      censor: '[REDACTED]',
    },
  });
}
