/**
 * The Workers AI text models on the shortlist (docs/ARCHITECTURE.md, section 6).
 * They take requests in two shapes: gpt-oss models use the OpenAI-style
 * Chat Completions format; the others use Workers AI's own format.
 */
export const AI_MODELS = {
  '@cf/openai/gpt-oss-20b': { api: 'chat-completions' },
  '@cf/openai/gpt-oss-120b': { api: 'chat-completions' },
  '@cf/meta/llama-4-scout-17b-16e-instruct': { api: 'workers-ai' },
  '@cf/mistralai/mistral-small-3.1-24b-instruct': { api: 'workers-ai' },
} as const satisfies Record<string, { api: 'chat-completions' | 'workers-ai' }>;

export type AiModelId = keyof typeof AI_MODELS;

/** Until the Phase 3c evaluation picks one: the cheapest tool-capable model. */
export const DEFAULT_AI_MODEL: AiModelId = '@cf/openai/gpt-oss-20b';

export function isAiModelId(value: string): value is AiModelId {
  return Object.hasOwn(AI_MODELS, value);
}
