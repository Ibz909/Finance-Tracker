import { z } from 'zod';

/**
 * The shapes of the API Worker's AI responses, as the browser app reads
 * them. The Worker's own tests check its responses against these, so the
 * two sides can't drift apart unnoticed.
 */

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    reason: z.string().optional(),
  }),
});

export const DemoInsightsSchema = z.object({
  dataset: z.literal('synthetic-demo'),
  month: z.string(),
  source: z.enum(['ai', 'fallback']),
  model: z.string().nullable(),
  sentences: z.array(z.string()).min(1).max(3),
  notice: z.string(),
  fallbackReason: z.string().nullable(),
});
export type DemoInsights = z.infer<typeof DemoInsightsSchema>;

export const TransactionDraftSchema = z.object({
  type: z.enum(['expense', 'income']),
  amountPence: z.number().int().positive(),
  description: z.string().min(1),
  merchant: z.string().optional(),
  categoryId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type TransactionDraftFromText = z.infer<typeof TransactionDraftSchema>;

export const ParsedTransactionSchema = z.object({
  understood: z.boolean(),
  draft: TransactionDraftSchema.nullable(),
  categorySource: z.enum(['rule', 'ai']).nullable(),
  model: z.string(),
  notice: z.string(),
});
export type ParsedTransaction = z.infer<typeof ParsedTransactionSchema>;

/** The most text the parse route accepts. */
export const PARSE_TEXT_MAX_LENGTH = 300;
