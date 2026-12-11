// Error handler middleware. Expected client errors (4xx) get one log line
// and never a stack in the response; 5xx log the stack so real bugs are
// diagnosable (stack in the body only in development).
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Server Error';

  if (err.name === 'CastError') { // Mongoose bad ObjectId
    statusCode = 404; message = 'Resource not found';
  } else if (err.code === 11000) { // Mongoose duplicate key
    statusCode = 409; message = 'Duplicate field value entered';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors || {}).map((val) => val.message).join('; ') || message;
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401; message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401; message = 'Token expired';
  } else if (err.name === 'MulterError') {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    if (statusCode === 413) message = 'That photo was too large to upload — choose a smaller one.';
  } else if (err.type === 'entity.too.large') {
    // Rarely reached in production: Vercel 413s bodies past ~4.5 MB before
    // Express (measured 2026-12-11), and the client shrinks photos first.
    statusCode = 413; message = 'That upload was too large — choose a smaller photo.';
  } else if (err instanceof SyntaxError && statusCode === 400) {
    message = 'Invalid JSON body';
  }

  if (statusCode < 500) {
    console.warn(`${req.method} ${req.originalUrl} -> ${statusCode} ${message}`);
  } else {
    console.error('Error:', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err.errorCode && { code: err.errorCode }),
    ...(statusCode >= 500 && process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

module.exports = errorHandler;
