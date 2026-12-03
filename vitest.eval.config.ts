import { defineConfig } from 'vitest/config';

/**
 * The Phase 3c model evaluation: real Workers AI calls through the owner's
 * `wrangler login`. Separate from the normal tests, which never call
 * Cloudflare. Run with `npm run ai:eval`.
 */
export default defineConfig({
  test: {
    name: 'ai-eval',
    include: ['server/eval/**/*.eval.ts'],
    environment: 'node',
    env: { TZ: 'UTC' },
    testTimeout: 30 * 60_000,
    hookTimeout: 120_000,
  },
});
