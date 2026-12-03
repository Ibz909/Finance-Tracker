/**
 * The Workers AI text models on the shortlist (docs/ARCHITECTURE.md, section 6).
 * They take requests in two shapes: gpt-oss models use the OpenAI-style
 * Chat Completions format; the others use Workers AI's own format.
 */
export const AI_MODELS = {
  '@cf/openai/gpt-oss-20b': {
    api: 'chat-completions',
    neuronsPerMillion: { input: 18_182, output: 27_273 },
  },
  '@cf/openai/gpt-oss-120b': {
    api: 'chat-completions',
    neuronsPerMillion: { input: 31_818, output: 68_182 },
  },
  '@cf/meta/llama-4-scout-17b-16e-instruct': {
    api: 'workers-ai',
    neuronsPerMillion: { input: 24_545, output: 77_273 },
  },
  '@cf/mistralai/mistral-small-3.1-24b-instruct': {
    api: 'workers-ai',
    neuronsPerMillion: { input: 31_876, output: 50_488 },
  },
} as const satisfies Record<
  string,
  {
    api: 'chat-completions' | 'workers-ai';
    /** Published Workers AI rates (verified 2 Dec 2026); 10,000 a day are free. */
    neuronsPerMillion: { input: number; output: number };
  }
>;

export type AiModelId = keyof typeof AI_MODELS;

/**
 * Chosen by the Phase 3c evaluation (docs/AI_EVALUATION.md, owner approved
 * 3 Dec 2026): joint-best parsing and every insight usable. If the daily
 * allowance becomes the limit, set AI_MODEL to Llama 4 Scout, the fallback:
 * nearly as accurate at about half the neurons.
 */
export const DEFAULT_AI_MODEL: AiModelId = '@cf/openai/gpt-oss-120b';

export function isAiModelId(value: string): value is AiModelId {
  return Object.hasOwn(AI_MODELS, value);
}

/** Neurons a call used, from its token counts and the model's published rates. */
export function neuronsFor(model: AiModelId, inputTokens: number, outputTokens: number): number {
  const rate = AI_MODELS[model].neuronsPerMillion;
  return (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
}
