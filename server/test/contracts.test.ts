import { describe, expect, it } from 'vitest';
import {
  ApiErrorSchema,
  AskAnswerSchema,
  DemoInsightsSchema,
  ParsedTransactionSchema,
} from '../../src/shared/api/contracts';
import { createMockProvider } from '../src/ai/mockProvider';
import { setup } from './helpers';

/** The browser app reads responses with these schemas: the Worker must match them. */
describe('responses match the contract the app reads', () => {
  const post = (path: string, body: unknown) =>
    setup({ aiProvider: createMockProvider() }).call(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('insights, from the model and from the fallback', async () => {
    for (const aiProvider of [createMockProvider(), null]) {
      const res = await setup({ aiProvider }).call('/api/v1/ai/insights?month=2026-10');
      expect(DemoInsightsSchema.safeParse(await res.json()).success).toBe(true);
    }
  });

  it('parse-transaction, understood and not', async () => {
    for (const text of ['coffee at Pret £3.40 yesterday', 'hello there']) {
      const res = await post('/api/v1/ai/parse-transaction', { text });
      expect(ParsedTransactionSchema.safeParse(await res.json()).success).toBe(true);
    }
  });

  it('ask: an answer, a refusal and a fallback', async () => {
    for (const question of [
      'How much did I spend this month?',
      'Should I invest my savings?',
      'What is the weather like?',
    ]) {
      const res = await post('/api/v1/ai/ask', { question });
      expect(AskAnswerSchema.safeParse(await res.json()).success).toBe(true);
    }
  });

  it('errors, including the AI failure reason', async () => {
    const res = await setup({ aiProvider: null }).call('/api/v1/ai/parse-transaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'coffee' }),
    });
    const parsed = ApiErrorSchema.safeParse(await res.json());
    expect(parsed.success && parsed.data.error.reason).toBe('not-configured');
  });
});
