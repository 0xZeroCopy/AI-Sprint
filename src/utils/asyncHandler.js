/**
 * Wraps async Express route/controller handlers so rejected promises reach error middleware.
 */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
