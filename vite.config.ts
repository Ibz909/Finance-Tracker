import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * The path the app is served from. "/" by default; the GitHub Pages deploy
 * sets BASE_PATH=/PencePlot/ because the site lives in a sub-folder.
 * A host serving from the domain root (Netlify, Vercel) needs nothing.
 */
const base = process.env.BASE_PATH ?? '/';
if (!base.startsWith('/') || !base.endsWith('/')) {
  throw new Error(`BASE_PATH must start and end with "/", got "${base}"`);
}

/** The app's version, from package.json, shown in Settings → About. */
const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), tailwindcss()],
  test: {
    restoreMocks: true,
    // UK time, matching the app's users: GMT in winter, BST (UTC+1) in
    // summer. Tests that guard against UTC date bugs use summer dates,
    // when local time and UTC differ (see src/utils/dates.test.ts).
    env: { TZ: 'Europe/London' },
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          include: ['src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          // Only the stylesheet's raw text is needed, by the theme contrast test.
          css: { include: [/src\/styles\/index\.css/] },
        },
      },
      {
        extends: true,
        // The API Worker: plain Node, which has the same fetch Request and
        // Response classes, so no browser or Cloudflare runtime is needed.
        // UTC, like the Workers runtime.
        test: {
          name: 'server',
          include: ['server/**/*.test.ts'],
          environment: 'node',
          env: { TZ: 'UTC' },
        },
      },
    ],
  },
});
