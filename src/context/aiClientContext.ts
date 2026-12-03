import { createContext } from 'react';
import type { AiClient } from '../services/api/aiClient';
import { apiBaseUrl, createAiClient } from '../services/api/aiClient';

const baseUrl = apiBaseUrl(import.meta.env);

/**
 * The client for the demo AI routes, or null when no API Worker is
 * configured (as on the live site until one is deployed): then every AI
 * feature is hidden. Tests provide their own.
 */
export const AiClientContext = createContext<AiClient | null>(
  baseUrl ? createAiClient({ baseUrl }) : null,
);
