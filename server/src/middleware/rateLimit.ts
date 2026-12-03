import { createMiddleware } from 'hono/factory';
import type { AppEnv, RateLimiter } from '../env';
import { ApiError } from '../lib/errors';

export const RATE_LIMIT_WINDOW_SECONDS = 60;

/**
 * Limits requests per client. The key is the client IP that Cloudflare
 * reports; it is only counted, never logged or stored. Cloudflare's own
 * binding is used when configured, otherwise the fallback limiter.
 * CORS preflights are not counted.
 */
export function rateLimit(
  fallback: RateLimiter,
  binding: 'RATE_LIMITER' | 'AI_RATE_LIMITER' = 'RATE_LIMITER',
  message = 'Too many requests. Please wait a minute and try again.',
) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (c.req.method === 'OPTIONS') {
      await next();
      return;
    }
    const limiter = c.env[binding] ?? fallback;
    const key = c.req.header('cf-connecting-ip') ?? 'local';
    const { success } = await limiter.limit({ key });
    if (!success) {
      throw new ApiError(429, 'RATE_LIMITED', message, undefined, {
        'Retry-After': String(RATE_LIMIT_WINDOW_SECONDS),
      });
    }
    await next();
  });
}
