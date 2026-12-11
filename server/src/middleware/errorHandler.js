export function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;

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
