import { vi } from 'vitest';
import type { AiClient } from '../services/api/aiClient';
import type { DemoInsights, ParsedTransaction } from '../shared/api/contracts';

export const AI_INSIGHTS: DemoInsights = {
  dataset: 'synthetic-demo',
  month: '2026-11',
  source: 'ai',
  model: 'mock',
  sentences: ['In November 2026 the demo shows £2,700.00 coming in.', 'Rent was largest.'],
  notice: 'AI-generated from fictional data. Not financial advice.',
  fallbackReason: null,
};

export const PARSED: ParsedTransaction = {
  understood: true,
  draft: {
    type: 'expense',
    amountPence: 340,
    description: 'Coffee at Pret',
    merchant: 'Pret',
    categoryId: 'restaurants_takeaways',
    date: '2026-11-14',
  },
  categorySource: 'rule',
  model: 'mock',
  notice: 'Check every field before saving. Nothing is saved until you do.',
};

/** A demo AI client whose answers each test controls. */
export function fakeAiClient(overrides: Partial<AiClient> = {}) {
  return {
    insights: vi.fn<AiClient['insights']>(() => Promise.resolve(AI_INSIGHTS)),
    parseTransaction: vi.fn<AiClient['parseTransaction']>(() => Promise.resolve(PARSED)),
    ...overrides,
  };
}
