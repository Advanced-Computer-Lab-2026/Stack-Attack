// errorHandler.js — one consistent error response for the whole API
// Owner: Whole team (shared)
//
// Every error the API sends looks like:  { "message": "..." }
// (validation errors also include  "errors": { field: "message" })
//
// In a controller, to reject a request just throw:
//   throw new AppError('Course not found', 404);
// and wrap the controller in asyncHandler (utils/asyncHandler.js)
// so the error reaches this file instead of crashing the server.

export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Mongoose schema validation failed
  if (err.name === 'ValidationError') {
    const errors = {};
    for (const [field, e] of Object.entries(err.errors)) errors[field] = e.message;
    return res.status(400).json({ message: 'Validation failed', errors });
  }
  // Invalid MongoDB id in the URL, e.g. /api/courses/123
  if (err.name === 'CastError') {
    return res.status(400).json({ message: `Invalid ${err.path}: ${err.value}` });
  }
  // Unique index violated, e.g. a course code that already exists
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {}).join(', ');
    return res.status(409).json({ message: `A record with this ${field} already exists` });
  }
  // The database could not be reached (connection dropped or timed out): a temporary problem,
  // so tell the user to try again instead of "Something went wrong on the server".
  const DB_UNREACHABLE = ['MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError', 'MongooseServerSelectionError'];
  if (DB_UNREACHABLE.includes(err.name) || /buffering timed out|ECONNRESET|connection .* closed/i.test(err.message ?? '')) {
    console.error('Database connection problem:', err.message);
    return res.status(503).json({ message: 'Could not reach the database. Please try again in a moment.' });
  }

  const status = err.statusCode || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Something went wrong on the server' : err.message });
}
