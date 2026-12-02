import { getCategory } from '../../constants/categories';
import type { CategoryColor } from '../../models/category';
import type { Transaction } from '../../models/transaction';
import type { MonthKey } from '../../utils/dates';
import { formatMonthLabel, formatShortMonth } from '../../utils/dates';
import { spendingByCategory } from '../../shared/finance/spending';
import type { MonthTotals } from '../../shared/finance/trends';
import { formatPence } from '../../utils/money';

/** Months shown when no range has been chosen. */
export const DEFAULT_RANGE_MONTHS = 6;

/** "Jun – Nov 2026", or "Dec 2025 – May 2026" across a year; one month: "November 2026". */
export function rangeLabel(months: readonly MonthKey[]): string {
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return '';
  if (first === last) return formatMonthLabel(first);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${formatShortMonth(first, !sameYear)} – ${formatShortMonth(last, true)}`;
}

export interface CategoryTotal {
  categoryId: string;
  label: string;
  color: CategoryColor;
  totalPence: number;
  /** Share of all spending in the range, to one decimal place. */
  sharePercent: number;
}

/**
 * Spending per category across the months, largest first, with each
 * category's label and colour. The sums come from the finance engine.
 */
export function categoryBreakdown(
  transactions: readonly Transaction[],
  months: readonly MonthKey[],
): { totalPence: number; categories: CategoryTotal[] } {
  const { totalPence, categories } = spendingByCategory(transactions, months);
  return {
    totalPence,
    categories: categories
      .map(({ categoryId, totalPence: amount, sharePercent }) => {
        const category = getCategory(categoryId);
        return {
          categoryId,
          label: category?.label ?? 'Unknown category',
          color: category?.color ?? 'chart-12',
          totalPence: amount,
          sharePercent,
        };
      })
      .sort((x, y) => y.totalPence - x.totalPence || x.label.localeCompare(y.label)),
  };
}

/** The donut shows at most this many slices; the rest are grouped. */
export const MAX_DONUT_SLICES = 6;
export const GROUPED_CATEGORY_ID = 'everything-else';

/**
 * Keeps the largest categories and merges the rest into one
 * "Everything else" slice, so a donut never becomes a fan of slivers.
 * Totals are unchanged; the full list stays available elsewhere.
 */
export function groupSmallCategories(
  categories: readonly CategoryTotal[],
  maxSlices = MAX_DONUT_SLICES,
): CategoryTotal[] {
  if (categories.length <= maxSlices) return [...categories];
  const kept = categories.slice(0, maxSlices - 1);
  const rest = categories.slice(maxSlices - 1);
  return [
    ...kept,
    {
      categoryId: GROUPED_CATEGORY_ID,
      label: `Everything else (${String(rest.length)} categories)`,
      color: 'chart-12',
      totalPence: rest.reduce((sum, c) => sum + c.totalPence, 0),
      sharePercent: Math.round(rest.reduce((sum, c) => sum + c.sharePercent, 0) * 10) / 10,
    },
  ];
}

/* ---------- Text summaries: the same figures as the charts, in words ---------- */

export function incomeExpenseSummary(totals: readonly MonthTotals[]): string {
  const income = totals.reduce((sum, t) => sum + t.incomePence, 0);
  const spent = totals.reduce((sum, t) => sum + t.expensesPence, 0);
  const net = income - spent;
  const months = totals.map((t) => t.month);
  const outcome =
    net >= 0 ? `leaving ${formatPence(net)} more coming in` : `${formatPence(-net)} more going out`;
  return `${rangeLabel(months)}: ${formatPence(income)} in and ${formatPence(spent)} out, ${outcome}.`;
}

export function spendingTrendSummary(totals: readonly MonthTotals[]): string {
  const withSpending = totals.filter((t) => t.expensesPence > 0);
  const highest = withSpending.reduce<MonthTotals | undefined>(
    (max, t) => (!max || t.expensesPence > max.expensesPence ? t : max),
    undefined,
  );
  const lowest = withSpending.reduce<MonthTotals | undefined>(
    (min, t) => (!min || t.expensesPence < min.expensesPence ? t : min),
    undefined,
  );
  if (!highest || !lowest) return 'No spending recorded in this period.';
  const average = Math.round(
    withSpending.reduce((sum, t) => sum + t.expensesPence, 0) / withSpending.length,
  );
  return `Highest spending: ${formatMonthLabel(highest.month)} (${formatPence(highest.expensesPence)}). Lowest: ${formatMonthLabel(lowest.month)} (${formatPence(lowest.expensesPence)}). Average across months with spending: ${formatPence(average)}.`;
}

export function categorySummary(
  breakdown: ReturnType<typeof categoryBreakdown>,
  months: readonly MonthKey[],
): string {
  const [top] = breakdown.categories;
  if (!top) return 'No spending recorded in this period.';
  const count = breakdown.categories.length;
  return `${formatPence(breakdown.totalPence)} spent across ${String(count)} ${count === 1 ? 'category' : 'categories'} in ${rangeLabel(months)}. The largest was ${top.label} at ${formatPence(top.totalPence)} (${String(top.sharePercent)}%).`;
}
