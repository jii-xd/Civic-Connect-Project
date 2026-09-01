import rateLimit from 'express-rate-limit';
import config from '../config/index.js';

const cfg = config();

/**
 * General rate limiter applied to all /api routes.
 */
export const generalLimiter = rateLimit({
  windowMs: cfg.rateLimitWindowMs,
  max: cfg.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: 'Too many requests — please try again later', code: 'RATE_LIMITED' },
  },
});

/**
 * Stricter limiter for complaint submission to prevent spam.
 */
export const submitLimiter = rateLimit({
  windowMs: cfg.rateLimitWindowMs,
  max: cfg.rateLimitSubmitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: 'Report submission rate exceeded — slow down', code: 'RATE_LIMITED' },
  },
});
