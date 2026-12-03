import { use } from 'react';
import { AiClientContext } from '../context/aiClientContext';
import { useDataMode } from './useDataMode';

/**
 * The demo AI client, only in demo mode and only when an API is configured.
 * Your own data is never sent anywhere, so personal mode always gets null.
 */
export function useDemoAi() {
  const client = use(AiClientContext);
  const { mode } = useDataMode();
  return mode === 'demo' ? client : null;
}

/** Whether this build can reach an API Worker at all (for wording, not access). */
export function useAiConfigured(): boolean {
  return use(AiClientContext) !== null;
}
