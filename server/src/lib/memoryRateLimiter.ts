import type { RateLimiter } from '../env';

/**
 * A fixed-window counter held in memory: `limit` requests per key in each
 * window. Good enough for local development and tests. On Cloudflare each
 * isolate would keep its own counts, so it is best-effort only there; the
 * platform's free daily request cap is the hard backstop, and it rejects
 * rather than bills.
 */
export function createMemoryRateLimiter({
  limit,
  windowMs,
  now = () => Date.now(),
  maxKeys = 10_000,
}: {
  limit: number;
  windowMs: number;
  now?: () => number;
  /** Caps memory use: past this many keys, expired windows are cleared. */
  maxKeys?: number;
}): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();

  return {
    limit({ key }) {
      const time = now();
      if (windows.size >= maxKeys) {
        for (const [k, w] of windows) if (time - w.start >= windowMs) windows.delete(k);
      }
      const current = windows.get(key);
      if (!current || time - current.start >= windowMs) {
        windows.set(key, { start: time, count: 1 });
        return Promise.resolve({ success: true });
      }
      current.count += 1;
      return Promise.resolve({ success: current.count <= limit });
    },
  };
}
