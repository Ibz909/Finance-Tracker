import { describe, expect, it } from 'vitest';
import { makeTransaction } from '../../test/fixtures';
import { compareMonths, spendingByCategory } from './spending';

const spend = (categoryId: string, amountPence: number, date: string) =>
  makeTransaction({ type: 'expense', categoryId, amountPence, date });

describe('spendingByCategory', () => {
  it('is empty with no spending, and never divides by zero', () => {
    const salary = makeTransaction({ type: 'income', categoryId: 'salary', date: '2026-11-01' });
    expect(spendingByCategory([salary], ['2026-11'])).toEqual({ totalPence: 0, categories: [] });
  });

  it('ranks categories by spend, breaking ties by ID so the order is stable', () => {
    const list = [
      spend('transport', 500, '2026-11-02'),
      spend('food_groceries', 500, '2026-11-03'),
      spend('travel', 2000, '2026-11-04'),
    ];
    expect(spendingByCategory(list, ['2026-11']).categories.map((c) => c.categoryId)).toEqual([
      'travel',
      'food_groceries',
      'transport',
    ]);
  });

  it('only counts the months asked for', () => {
    const list = [spend('travel', 100, '2026-10-31'), spend('travel', 200, '2026-11-01')];
    expect(spendingByCategory(list, ['2026-11']).totalPence).toBe(200);
  });
});

describe('compareMonths', () => {
  const list = [
    spend('food_groceries', 30_000, '2026-10-05'),
    spend('food_groceries', 25_000, '2026-11-05'),
    spend('restaurants_takeaways', 2_000, '2026-10-12'),
    spend('restaurants_takeaways', 9_000, '2026-11-12'),
    spend('travel', 40_000, '2026-11-20'),
  ];

  it('lists every category with the biggest change first, in either direction', () => {
    const { categories } = compareMonths(list, '2026-11', '2026-10');
    expect(categories).toEqual([
      { categoryId: 'travel', currentPence: 40_000, previousPence: 0, changePence: 40_000 },
      {
        categoryId: 'restaurants_takeaways',
        currentPence: 9_000,
        previousPence: 2_000,
        changePence: 7_000,
      },
      {
        categoryId: 'food_groceries',
        currentPence: 25_000,
        previousPence: 30_000,
        changePence: -5_000,
      },
    ]);
  });

  it('gives both months’ cash flow, and handles an empty previous month', () => {
    const result = compareMonths(list, '2026-11', '2026-09');
    expect(result.previous).toEqual({ incomePence: 0, expensesPence: 0, netPence: 0 });
    expect(result.current.expensesPence).toBe(74_000);
  });
});
