import type { ErrorRequestHandler } from 'express';
import { ApiError } from '../errors/index.js';
import { logger } from '../lib/index.js';
import { env, HTTP_STATUS, ERROR_CODES } from '../config/index.js';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    logger.warn({ error: err.message, code: err.code, statusCode: err.statusCode }, 'API Error');

    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      ...(err.code && { code: err.code }),
      ...(err.details && { details: err.details }),
    });
    return;
  }

  logger.error({ error: err instanceof Error ? err.message : 'Unknown error', stack: err instanceof Error ? err.stack : undefined }, 'Unhandled Error');

  const statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR;
  const message = env.NODE_ENV === 'production' ? 'Internal server error' : (err instanceof Error ? err.message : 'Unknown error');

  res.status(statusCode).json({
    success: false,
    error: message,
    code: ERROR_CODES.INTERNAL_ERROR,
  });
};
