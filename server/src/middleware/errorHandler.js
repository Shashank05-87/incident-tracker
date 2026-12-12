import mongoose from 'mongoose';

// Map known database errors to a client-facing status, message and details. Returns null otherwise.
function mapKnownError(err) {
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      message: 'Validation failed',
      details: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })),
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return {
      status: 400,
      message: 'Invalid value',
      details: [{ field: err.path, message: `Invalid value for ${err.path}` }],
    };
  }

  if (err?.code === 11000) {
    return {
      status: 409,
      message: 'Duplicate key',
      details: Object.keys(err.keyValue ?? {}).map((field) => ({
        field,
        message: `${field} already exists`,
      })),
    };
  }

  return null;
}

export function errorHandler(err, req, res, next) {
  const known = mapKnownError(err);
  if (known) {
    return res.status(known.status).json({
      error: { message: known.message, details: known.details },
    });
  }

  const status = err.status || err.statusCode || 500;

  // Errors raised with httpError(..., details) carry client-facing field details.
  if (err.details !== undefined && status < 500) {
    return res.status(status).json({ error: { message: err.message, details: err.details } });
  }

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({
    error: {
      message: err.message || 'Internal Server Error',
      details: process.env.NODE_ENV !== 'production' ? err.stack : null,
    },
  });
}
