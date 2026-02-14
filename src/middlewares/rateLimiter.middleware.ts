import rateLimit from 'express-rate-limit';
import { env } from '../config/index.js';

// Development phase: using very high limit instead of 0
// In express-rate-limit v7, max: 0 blocks ALL requests
const DEV_MODE = env.NODE_ENV === 'development' || true; // Always dev mode for now

export const globalRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: DEV_MODE ? 10000 : env.RATE_LIMIT_MAX_REQUESTS, // 10000 = effectively unlimited
  message: {
    success: false,
    error: 'Too many requests, please try again later',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: DEV_MODE ? 10000 : 10, // 10000 = effectively unlimited for dev
  message: {
    success: false,
    error: 'Too many authentication attempts, please try again later',
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
});
