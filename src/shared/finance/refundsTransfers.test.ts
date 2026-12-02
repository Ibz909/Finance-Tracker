import { describe, expect, it } from 'vitest';
import { makeBudget, makeTransaction } from '../../test/fixtures';
import { spentInMonth } from './budgets';
import { forecastCashFlow } from './forecast';
import { spendingByCategory } from './spending';
import { cashFlow, flowOf, spendingEffect } from './totals';
import { monthlyTotals } from './trends';

const shop = (amountPence: number, date = '2026-11-03') =>
  makeTransaction({ type: 'expense', categoryId: 'shopping', amountPence, date });
const refund = (amountPence: number, date = '2026-11-10', categoryId = 'shopping') =>
  makeTransaction({ type: 'income', kind: 'refund', categoryId, amountPence, date });
const transfer = (amountPence: number, type: 'income' | 'expense', date = '2026-11-12') =>
  makeTransaction({ type, kind: 'transfer', categoryId: 'transfer', amountPence, date });
const salary = makeTransaction({
  type: 'income',
  categoryId: 'salary',
  amountPence: 200_000,
  date: '2026-11-01',
});

describe('classifying refunds and transfers', () => {
  it('tells the four kinds apart', () => {
    expect(flowOf(salary)).toBe('income');
    expect(flowOf(shop(100))).toBe('expense');
    expect(flowOf(refund(100))).toBe('refund');
    expect(flowOf(transfer(100, 'income'))).toBe('transfer');
    expect(flowOf(transfer(100, 'expense'))).toBe('transfer');
  });

  it('gives each one its effect on spending', () => {
    expect(spendingEffect(shop(500))).toBe(500);
    expect(spendingEffect(refund(200))).toBe(-200);
    expect(spendingEffect(transfer(900, 'expense'))).toBe(0);
    expect(spendingEffect(salary)).toBe(0);
  });
});

describe('cash flow with refunds and transfers', () => {
  it('nets refunds off spending and never counts them as income', () => {
    expect(cashFlow([salary, shop(8_000), refund(3_000)])).toEqual({
      incomePence: 200_000,
      expensesPence: 5_000,
      netPence: 195_000,
    });
  });

  it('leaves transfers out of income and spending in both directions', () => {
    expect(
      cashFlow([salary, shop(1_000), transfer(50_000, 'expense'), transfer(20_000, 'income')]),
    ).toEqual({ incomePence: 200_000, expensesPence: 1_000, netPence: 199_000 });
  });

  it('stops spending at £0 when refunds exceed it, without turning the excess into income', () => {
    expect(cashFlow([shop(1_000), refund(4_000)])).toEqual({
      incomePence: 0,
      expensesPence: 0,
      netPence: 0,
    });
  });

  it('counts a refund in the month it arrives, not the month of the purchase', () => {
    const [october, november] = monthlyTotals(
      [shop(6_000, '2026-10-20'), shop(2_000, '2026-11-02'), refund(1_500, '2026-11-04')],
      ['2026-10', '2026-11'],
    );
    expect(october?.expensesPence).toBe(6_000);
    expect(november?.expensesPence).toBe(500);
  });

  it('clamps each month on its own', () => {
    const [october, november] = monthlyTotals(
      [shop(6_000, '2026-10-20'), refund(9_000, '2026-11-04')],
      ['2026-10', '2026-11'],
    );
    expect(october?.expensesPence).toBe(6_000);
    expect(november).toMatchObject({ expensesPence: 0, netPence: 0 });
  });
});

describe('category spending with refunds', () => {
  it('reduces the refunded category and drops it once fully refunded', () => {
    const groceries = makeTransaction({
      type: 'expense',
      categoryId: 'food_groceries',
      amountPence: 4_000,
      date: '2026-11-05',
    });
    const { totalPence, categories } = spendingByCategory(
      [shop(5_000), refund(5_000), groceries, transfer(10_000, 'expense')],
      ['2026-11'],
    );
    expect(totalPence).toBe(4_000);
    expect(categories).toEqual([
      { categoryId: 'food_groceries', totalPence: 4_000, sharePercent: 100 },
    ]);
  });
});

describe('budgets with refunds and transfers', () => {
  const list = [shop(10_000), refund(2_500), transfer(30_000, 'expense')];

  it('counts spending after refunds, and never transfers', () => {
    expect(spentInMonth(list, '2026-11')).toBe(7_500);
    expect(spentInMonth(list, '2026-11', 'shopping')).toBe(7_500);
    expect(spentInMonth(list, '2026-11', 'transfer')).toBe(0);
  });

  it('never reports negative spending against a budget', () => {
    const budget = makeBudget({ categoryId: 'shopping' });
    expect(spentInMonth([refund(9_999)], '2026-11', budget.categoryId ?? undefined)).toBe(0);
  });
});

describe('forecast with refunds and transfers', () => {
  it('ignores transfers and nets refunds in the averaged spending', () => {
    const { months } = forecastCashFlow({
      schedules: [],
      transactions: [
        shop(9_000, '2026-10-03'),
        refund(3_000, '2026-10-09'),
        transfer(100_000, 'expense', '2026-10-15'),
      ],
      today: '2026-11-15',
      monthsAhead: 1,
      historyMonths: 1,
    });
    expect(months[0]?.estimatedOtherSpendingPence).toBe(6_000);
  });
});
