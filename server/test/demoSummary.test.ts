import { describe, expect, it } from 'vitest';
import { generateDemoData } from '../../src/shared/demo/demoData';
import { cashFlow, transactionsInMonth } from '../../src/shared/finance/totals';
import type { ErrorJson } from './helpers';
import { NOW, setup } from './helpers';

interface Summary {
  dataset: string;
  month: string;
  currency: string;
  incomePence: number;
  spendingPence: number;
  netPence: number;
  categories: { categoryId: string; label: string; totalPence: number; sharePercent: number }[];
}

async function summary(query = '') {
  const { call } = setup();
  const response = await call(`/api/v1/demo/summary${query}`);
  return { response, body: await response.json<Summary>() };
}

describe('GET /api/v1/demo/summary', () => {
  it('summarises the current month of the synthetic demo by default', async () => {
    const { response, body } = await summary();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ dataset: 'synthetic-demo', month: '2026-11', currency: 'GBP' });
  });

  it('matches what the app’s own engine computes for the same data and month', async () => {
    const { body } = await summary('?month=2026-09');
    const expected = cashFlow(transactionsInMonth(generateDemoData(NOW).transactions, '2026-09'));

    expect(body.incomePence).toBe(expected.incomePence);
    expect(body.spendingPence).toBe(expected.expensesPence);
    expect(body.netPence).toBe(expected.netPence);
    expect(body.incomePence).toBeGreaterThan(0);
  });

  it('breaks spending down by labelled category, largest first, adding up to the total', async () => {
    const { body } = await summary('?month=2026-10');

    expect(body.categories.length).toBeGreaterThan(3);
    expect(body.categories[0]).toMatchObject({
      categoryId: 'rent_housing',
      label: 'Rent & Housing',
    });
    const totals = body.categories.map((c) => c.totalPence);
    expect(totals).toEqual([...totals].sort((a, b) => b - a));
    expect(totals.reduce((sum, n) => sum + n, 0)).toBe(body.spendingPence);
    for (const value of [body.incomePence, body.spendingPence, ...totals]) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it.each(['2026-13', '26-11', 'november', '2026-11-01'])(
    'rejects the month %j with field details',
    async (month) => {
      const { call } = setup();
      const response = await call(`/api/v1/demo/summary?month=${month}`);
      const body = await response.json<ErrorJson>();

      expect(response.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_FAILED');
      expect(body.error.details).toEqual([
        { path: 'month', message: 'Use the format YYYY-MM, like 2026-11' },
      ]);
    },
  );

  it.each(['2026-05', '2026-12'])('explains that %s is outside the demo', async (month) => {
    const { call } = setup();
    const response = await call(`/api/v1/demo/summary?month=${month}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: 'BAD_REQUEST', message: 'The demo covers June 2026 to November 2026.' },
    });
  });
});
