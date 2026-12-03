import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { AppEnv } from '../../env';
import { ApiError } from '../../lib/errors';
import { errorResponses } from '../../schemas';
import { getCategoryDefinition } from '../../../../src/shared/categories';
import { DEMO_MONTHS, generateDemoData } from '../../../../src/shared/demo/demoData';
import { cashFlow, transactionsInMonth } from '../../../../src/shared/finance/totals';
import { spendingByCategory } from '../../../../src/shared/finance/spending';
import { currentMonthKey, formatMonthLabel, shiftMonth } from '../../../../src/utils/dates';

const QuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use the format YYYY-MM, like 2026-11')
    .optional()
    .openapi({ param: { name: 'month', in: 'query' }, example: '2026-11' }),
});

const SummarySchema = z
  .object({
    dataset: z.literal('synthetic-demo'),
    month: z.string().openapi({ example: '2026-11' }),
    currency: z.literal('GBP'),
    incomePence: z.number().int(),
    spendingPence: z.number().int(),
    netPence: z.number().int(),
    categories: z.array(
      z.object({
        categoryId: z.string(),
        label: z.string(),
        totalPence: z.number().int(),
        sharePercent: z.number(),
      }),
    ),
  })
  .openapi('DemoSummary');

const route = createRoute({
  method: 'get',
  path: '/demo/summary',
  summary: 'One month of the fictional demo',
  description:
    'Income, spending and spending by category for a month of the server’s own synthetic demo data, using the same finance engine as the app. It never receives or returns anyone’s real data. Amounts are in pence.',
  request: { query: QuerySchema },
  responses: {
    200: { description: 'The summary', content: { 'application/json': { schema: SummarySchema } } },
    ...errorResponses,
  },
});

export function demoSummaryRoutes(now: () => Date) {
  return new OpenAPIHono<AppEnv>().openapi(route, (c) => {
    const time = now();
    const latest = currentMonthKey(time);
    const earliest = shiftMonth(latest, -(DEMO_MONTHS - 1));
    const month = c.req.valid('query').month ?? latest;
    if (month < earliest || month > latest) {
      throw new ApiError(
        400,
        'BAD_REQUEST',
        `The demo covers ${formatMonthLabel(earliest)} to ${formatMonthLabel(latest)}.`,
      );
    }

    const { transactions } = generateDemoData(time);
    const flow = cashFlow(transactionsInMonth(transactions, month));
    const spending = spendingByCategory(transactions, [month]);
    return c.json(
      {
        dataset: 'synthetic-demo' as const,
        month,
        currency: 'GBP' as const,
        incomePence: flow.incomePence,
        spendingPence: flow.expensesPence,
        netPence: flow.netPence,
        categories: spending.categories.map((category) => ({
          ...category,
          label: getCategoryDefinition(category.categoryId)?.label ?? category.categoryId,
        })),
      },
      200,
    );
  });
}
