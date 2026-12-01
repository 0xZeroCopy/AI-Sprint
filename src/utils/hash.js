import crypto from 'node:crypto';

/**
 * Generates a stable SHA-256 hex digest after collapsing excess whitespace
 * so trivial formatting changes do not invalidate deduplication/cache hits.
 */
export function sha256Normalized(text) {
  const normalized = String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}
