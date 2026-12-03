import type { AiModelId } from './models';
import { AI_MODELS } from './models';
import type { AiProvider, AiReply, AiRequest, AiUsage } from './provider';
import { AiUnavailableError } from './provider';

/** The part of the Workers AI binding this provider uses. */
export interface AiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Calls a Workers AI model through the binding: no API key exists or is
 * needed. On the Free plan, calls past the daily allowance fail with an
 * error rather than being billed; that surfaces here as reason "quota".
 */
export function createWorkersAiProvider(
  ai: AiBinding,
  model: AiModelId,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: { timeoutMs?: number } = {},
): AiProvider {
  return {
    name: 'workers-ai',
    async generate(request) {
      const inputs = buildInputs(model, request);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AiUnavailableError('timeout'));
        }, timeoutMs);
      });
      try {
        const raw = await Promise.race([ai.run(model, inputs), timeout]);
        return readReply(raw, model);
      } catch (error) {
        if (error instanceof AiUnavailableError) throw error;
        throw new AiUnavailableError(isQuotaError(error) ? 'quota' : 'error');
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    },
  };
}

function buildInputs(model: AiModelId, request: AiRequest): Record<string, unknown> {
  if (AI_MODELS[model].api === 'chat-completions') {
    return {
      messages: request.messages,
      max_completion_tokens: request.maxOutputTokens,
      reasoning_effort: 'low',
      // Workers AI takes the bare schema here, not OpenAI's { name, schema }
      // wrapper, which it silently ignores (found in the Phase 3c evaluation).
      response_format: { type: 'json_schema', json_schema: request.jsonSchema },
    };
  }
  return {
    messages: request.messages,
    max_tokens: request.maxOutputTokens,
    response_format: { type: 'json_schema', json_schema: request.jsonSchema },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Accepts both reply shapes: Chat Completions `choices`, or Workers AI `response`. */
export function readReply(raw: unknown, model: string): AiReply {
  if (!isRecord(raw)) throw new AiUnavailableError('invalid-output');

  let text: unknown;
  const choices = raw.choices;
  if (Array.isArray(choices)) {
    const first: unknown = choices[0];
    const message = isRecord(first) ? first.message : undefined;
    text = isRecord(message) ? message.content : undefined;
  } else {
    text = raw.response;
  }
  // Some models return already-parsed JSON in JSON mode.
  if (isRecord(text)) text = JSON.stringify(text);
  if (typeof text !== 'string' || text.trim() === '') {
    throw new AiUnavailableError('invalid-output');
  }
  const usage = readUsage(raw.usage);
  return { text, model, ...(usage ? { usage } : {}) };
}

function readUsage(value: unknown): AiUsage | undefined {
  if (!isRecord(value)) return undefined;
  const { prompt_tokens: input, completion_tokens: output } = value;
  return typeof input === 'number' && typeof output === 'number'
    ? { inputTokens: input, outputTokens: output }
    : undefined;
}

function isQuotaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return /neuron|quota|limit|capacity|429|4006/.test(message);
}
