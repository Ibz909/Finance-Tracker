import { describe, expect, it } from 'vitest';
import { makeSchedule, makeTransaction } from '../../test/fixtures';
import { forecastCashFlow } from './forecast';

const TODAY = '2026-11-15';
const salary = makeSchedule({
  id: 'salary',
  type: 'income',
  categoryId: 'salary',
  amountPence: 265_000,
  startDate: '2026-09-28',
  nextDueDate: '2026-11-28',
});
const rent = makeSchedule({
  id: 'rent',
  amountPence: 95_000,
  startDate: '2026-09-01',
  nextDueDate: '2026-12-01',
});

describe('forecastCashFlow', () => {
  it('projects whole coming months from active recurring items and recent one-off spending', () => {
    const history = [
      // One-off spending in Aug, Sep, Oct: £300 + £600 + £900 = £1,800, so £600 a month.
      makeTransaction({ amountPence: 30_000, date: '2026-08-10' }),
      makeTransaction({ amountPence: 60_000, date: '2026-09-10' }),
      makeTransaction({ amountPence: 90_000, date: '2026-10-10' }),
      // Recurring payments are projected from schedules, so history copies are ignored.
      makeTransaction({ amountPence: 95_000, date: '2026-10-01', recurringScheduleId: 'rent' }),
      // This month is incomplete, so it isn't averaged.
      makeTransaction({ amountPence: 999_999, date: '2026-11-02' }),
    ];

    const { months, assumptions } = forecastCashFlow({
      schedules: [salary, rent],
      transactions: history,
      today: TODAY,
      monthsAhead: 2,
    });

    expect(assumptions).toEqual({
      averagedMonths: ['2026-08', '2026-09', '2026-10'],
      hasSpendingHistory: true,
    });
    expect(months).toEqual([
      {
        month: '2026-12',
        recurringIncomePence: 265_000,
        recurringExpensesPence: 95_000,
        estimatedOtherSpendingPence: 60_000,
        projectedNetPence: 110_000,
      },
      {
        month: '2027-01',
        recurringIncomePence: 265_000,
        recurringExpensesPence: 95_000,
        estimatedOtherSpendingPence: 60_000,
        projectedNetPence: 110_000,
      },
    ]);
  });

  it('makes no spending estimate without history, and says so', () => {
    const { months, assumptions } = forecastCashFlow({
      schedules: [rent],
      transactions: [],
      today: TODAY,
      monthsAhead: 1,
    });
    expect(assumptions.hasSpendingHistory).toBe(false);
    expect(months[0]).toMatchObject({
      estimatedOtherSpendingPence: null,
      projectedNetPence: -95_000,
    });
  });

  it('leaves out paused and ended items', () => {
    const { months } = forecastCashFlow({
      schedules: [
        { ...rent, paused: true },
        { ...salary, nextDueDate: null },
      ],
      transactions: [],
      today: TODAY,
      monthsAhead: 1,
    });
    expect(months[0]).toMatchObject({ recurringIncomePence: 0, recurringExpensesPence: 0 });
  });

  it('crosses a year boundary', () => {
    const { months } = forecastCashFlow({
      schedules: [],
      transactions: [],
      today: '2026-12-31',
      monthsAhead: 2,
    });
    expect(months.map((m) => m.month)).toEqual(['2027-01', '2027-02']);
  });
});
