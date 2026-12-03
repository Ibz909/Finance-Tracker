import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { CATEGORY_DEFINITIONS, getCategoryDefinition } from '../../../../src/shared/categories';
import { generateDemoData } from '../../../../src/shared/demo/demoData';
import { DESCRIPTION_MAX_LENGTH, MERCHANT_MAX_LENGTH } from '../../../../src/models/transaction';
import { todayIsoDate } from '../../../../src/utils/dates';
import type { AiProvider } from '../../ai/provider';
import { AiUnavailableError } from '../../ai/provider';
import { handleAiFailure, recordAi, selectProvider } from '../../ai/select';
import { categorise } from '../../ai/tasks/categorise';
import { generateInsights, insightFacts } from '../../ai/tasks/insights';
import { PARSE_TEXT_MAX_LENGTH, parseTransaction } from '../../ai/tasks/parseTransaction';
import type { AppEnv } from '../../env';
import { demoMonth, MonthQuerySchema } from '../../lib/demoMonth';
import { ErrorSchema, errorResponses } from '../../schemas';

const NOT_ADVICE = 'Not financial advice.';

const unavailableResponse = {
  503: {
    description:
      'AI unavailable (not configured, timed out, daily allowance used, or failed checks)',
    content: { 'application/json': { schema: ErrorSchema } },
  },
} as const;

const InsightsSchema = z
  .object({
    dataset: z.literal('synthetic-demo'),
    month: z.string(),
    source: z.enum(['ai', 'fallback']),
    model: z.string().nullable(),
    sentences: z.array(z.string()),
    notice: z.string(),
    fallbackReason: z.string().nullable(),
  })
  .openapi('DemoInsights');

const insightsRoute = createRoute({
  method: 'get',
  path: '/ai/insights',
  summary: 'AI summary of a demo month',
  description:
    'Two or three sentences about one month of the server’s synthetic demo. The model sees only figures calculated by the finance engine; any reply that adds figures, gives advice or fails validation is replaced by a plain summary of the same facts (source "fallback").',
  request: { query: MonthQuerySchema },
  responses: {
    200: {
      description: 'The summary',
      content: { 'application/json': { schema: InsightsSchema } },
    },
    ...errorResponses,
  },
});

const ParseBodySchema = z
  .object({ text: z.string().trim().min(1).max(PARSE_TEXT_MAX_LENGTH) })
  .openapi('ParseTransactionRequest');

const DraftSchema = z.object({
  type: z.enum(['expense', 'income']),
  amountPence: z.number().int(),
  description: z.string(),
  merchant: z.string().optional(),
  categoryId: z.string(),
  date: z.string(),
});

const ParseResponseSchema = z
  .object({
    understood: z.boolean(),
    draft: DraftSchema.nullable(),
    categorySource: z.enum(['rule', 'ai']).nullable(),
    model: z.string(),
    notice: z.string(),
  })
  .openapi('ParsedTransaction');

const parseRoute = createRoute({
  method: 'post',
  path: '/ai/parse-transaction',
  summary: 'Draft a transaction from a sentence (demo)',
  description: `Turns up to ${String(PARSE_TEXT_MAX_LENGTH)} characters, like "coffee at Pret £3.40 yesterday", into a draft for the user to check. Nothing is saved. For demo mode only: don't send real personal details.`,
  request: {
    body: { content: { 'application/json': { schema: ParseBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'A draft, or understood: false',
      content: { 'application/json': { schema: ParseResponseSchema } },
    },
    ...errorResponses,
    ...unavailableResponse,
  },
});

const CategoriseBodySchema = z
  .object({
    type: z.enum(['expense', 'income']),
    description: z.string().trim().min(1).max(DESCRIPTION_MAX_LENGTH),
    merchant: z.string().trim().min(1).max(MERCHANT_MAX_LENGTH).optional(),
  })
  .openapi('CategoriseRequest');

const CategoryIdSchema = z.enum(CATEGORY_DEFINITIONS.map((c) => c.id) as [string, ...string[]]);

const CategoriseResponseSchema = z
  .object({
    categoryId: CategoryIdSchema,
    label: z.string(),
    source: z.enum(['rule', 'ai']),
    model: z.string().nullable(),
  })
  .openapi('CategorySuggestion');

const categoriseRoute = createRoute({
  method: 'post',
  path: '/ai/categorise',
  summary: 'Suggest a category (demo)',
  description:
    'Local rules answer first, with no model call (source "rule"). The model is asked only when none match.',
  request: {
    body: { content: { 'application/json': { schema: CategoriseBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'The suggestion',
      content: { 'application/json': { schema: CategoriseResponseSchema } },
    },
    ...errorResponses,
    ...unavailableResponse,
  },
});

function modelName(c: Context<AppEnv>, provider: AiProvider | null): string {
  if (!provider) return 'none';
  return provider.name === 'workers-ai' ? c.var.config.aiModel : provider.name;
}

export function aiRoutes(now: () => Date, injected: AiProvider | null | undefined) {
  return new OpenAPIHono<AppEnv>()
    .openapi(insightsRoute, async (c) => {
      const time = now();
      const month = demoMonth(c.req.valid('query').month, time);
      const { facts, figures } = insightFacts(generateDemoData(time).transactions, month);
      const provider = selectProvider(c, injected);
      const started = Date.now();
      const result = await generateInsights(provider, facts, figures);
      recordAi(
        c,
        {
          task: 'insights',
          model: result.reply?.model ?? modelName(c, provider),
          outcome: result.source === 'ai' ? 'ok' : 'fallback',
          ...(result.fallbackReason ? { reason: result.fallbackReason } : {}),
          latencyMs: Date.now() - started,
        },
        result.reply,
      );
      const ai = result.source === 'ai';
      return c.json(
        {
          dataset: 'synthetic-demo' as const,
          month,
          source: result.source,
          model: ai ? (result.reply?.model ?? null) : null,
          sentences: result.sentences,
          notice: ai
            ? `AI-generated from fictional data. ${NOT_ADVICE}`
            : `Calculated from fictional data. ${NOT_ADVICE}`,
          fallbackReason: result.fallbackReason ?? null,
        },
        200,
      );
    })
    .openapi(parseRoute, async (c) => {
      const provider = selectProvider(c, injected);
      const model = modelName(c, provider);
      const started = Date.now();
      try {
        if (!provider) throw new AiUnavailableError('not-configured');
        const result = await parseTransaction(
          provider,
          c.req.valid('json').text,
          todayIsoDate(now()),
        );
        recordAi(
          c,
          {
            task: 'parse-transaction',
            model: result.reply.model,
            outcome: result.draft ? 'ok' : 'not-understood',
            latencyMs: Date.now() - started,
          },
          result.reply,
        );
        return c.json(
          {
            understood: result.draft !== null,
            draft: result.draft,
            categorySource: result.draft ? result.categorySource : null,
            model: result.reply.model,
            notice: 'Check every field before saving. Nothing is saved until you do.',
          },
          200,
        );
      } catch (error) {
        return handleAiFailure(c, error, 'parse-transaction', model, started);
      }
    })
    .openapi(categoriseRoute, async (c) => {
      const provider = selectProvider(c, injected);
      const model = modelName(c, provider);
      const started = Date.now();
      try {
        const result = await categorise(provider, c.req.valid('json'));
        const reply = result.source === 'ai' ? result.reply : undefined;
        recordAi(
          c,
          {
            task: 'categorise',
            model: reply?.model ?? 'rule',
            outcome: 'ok',
            latencyMs: Date.now() - started,
          },
          reply,
        );
        return c.json(
          {
            categoryId: result.categoryId,
            label: getCategoryDefinition(result.categoryId)?.label ?? result.categoryId,
            source: result.source,
            model: reply?.model ?? null,
          },
          200,
        );
      } catch (error) {
        return handleAiFailure(c, error, 'categorise', model, started);
      }
    });
}
