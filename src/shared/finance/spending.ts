import type { Transaction } from '../../models/transaction';
import type { MonthKey } from '../../utils/dates';
import { toMonthKey } from '../../utils/dates';
import type { CashFlow } from './totals';
import { cashFlow, flowOf, transactionsInMonth } from './totals';

export interface CategorySpend {
  categoryId: string;
  totalPence: number;
  /** Share of all spending in the period, to one decimal place. */
  sharePercent: number;
}

/**
 * Spending per category across the months, largest first (ties by ID, so
 * the order is always the same). Income is excluded.
 */
export function spendingByCategory(
  transactions: readonly Transaction[],
  months: readonly MonthKey[],
): { totalPence: number; categories: CategorySpend[] } {
  const inRange = new Set(months);
  const byCategory = new Map<string, number>();
  let totalPence = 0;

  for (const t of transactions) {
    if (flowOf(t) !== 'expense' || !inRange.has(toMonthKey(t.date))) continue;
    byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amountPence);
    totalPence += t.amountPence;
  }

  const categories = [...byCategory.entries()]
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
