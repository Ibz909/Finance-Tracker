/** The app's version from package.json, set at build time in vite.config.ts. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** The API Worker's public origin. Optional: without it, AI features are hidden. */
  readonly VITE_API_BASE_URL?: string;
}
