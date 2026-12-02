import type { Transaction } from '../../models/transaction';
import type { MonthKey } from '../../utils/dates';
import { toMonthKey } from '../../utils/dates';
import type { CashFlow } from './totals';
import { cashFlow, spendingEffect, transactionsInMonth } from './totals';

export interface CategorySpend {
  categoryId: string;
  totalPence: number;
  /** Share of all spending in the period, to one decimal place. */
  sharePercent: number;
}

/**
 * Spending per category across the months, largest first (ties by ID, so
 * the order is always the same). Refunds reduce their category; a category
 * refunded down to £0 or below is left out. Income and transfers are excluded.
 * `totalPence` is the sum of the categories listed, so shares add up.
 */
export function spendingByCategory(
  transactions: readonly Transaction[],
  months: readonly MonthKey[],
): { totalPence: number; categories: CategorySpend[] } {
  const inRange = new Set(months);
  const byCategory = new Map<string, number>();

  for (const t of transactions) {
    const effect = spendingEffect(t);
    if (effect === 0 || !inRange.has(toMonthKey(t.date))) continue;
    byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + effect);
  }

  const spent = [...byCategory.entries()].filter(([, amount]) => amount > 0);
  const totalPence = spent.reduce((sum, [, amount]) => sum + amount, 0);
  const categories = spent
    .map(([categoryId, amount]) => ({
      categoryId,
      totalPence: amount,
      sharePercent: Math.round((amount * 1000) / totalPence) / 10,
    }))
    .sort((a, b) => b.totalPence - a.totalPence || a.categoryId.localeCompare(b.categoryId));

  return { totalPence, categories };
}

export interface CategoryChange {
  categoryId: string;
  currentPence: number;
  previousPence: number;
  /** Current minus previous: positive means more was spent. */
  changePence: number;
}

export interface MonthComparison {
  month: MonthKey;
  previousMonth: MonthKey;
  current: CashFlow;
  previous: CashFlow;
  /** Every category with spending in either month, biggest change (either way) first. */
  categories: CategoryChange[];
}

/** One month's cash flow and category spending against another's. */
export function compareMonths(
  transactions: readonly Transaction[],
  month: MonthKey,
  previousMonth: MonthKey,
): MonthComparison {
  const current = spendingByCategory(transactions, [month]).categories;
  const previous = spendingByCategory(transactions, [previousMonth]).categories;
  const ids = new Set([...current, ...previous].map((c) => c.categoryId));
  const amount = (list: readonly CategorySpend[], id: string) =>
    list.find((c) => c.categoryId === id)?.totalPence ?? 0;

  const categories = [...ids]
    .map((categoryId) => {
      const currentPence = amount(current, categoryId);
      const previousPence = amount(previous, categoryId);
      return { categoryId, currentPence, previousPence, changePence: currentPence - previousPence };
    })
    .sort(
      (a, b) =>
        Math.abs(b.changePence) - Math.abs(a.changePence) ||
        a.categoryId.localeCompare(b.categoryId),
    );

  return {
    month,
    previousMonth,
    current: cashFlow(transactionsInMonth(transactions, month)),
    previous: cashFlow(transactionsInMonth(transactions, previousMonth)),
    categories,
  };
}
