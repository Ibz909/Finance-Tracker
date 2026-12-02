import type { RecurringSchedule } from '../../models/recurring';
import type { Transaction } from '../../models/transaction';
import type { IsoDate, MonthKey } from '../../utils/dates';
import { getMonthBounds, shiftMonth, toMonthKey } from '../../utils/dates';
import { duePayments, paymentTotals } from './recurringPayments';
import { netSpending, spendingEffect } from './totals';

export interface ForecastMonth {
  month: MonthKey;
  /** Income still due from active recurring items in the month. */
  recurringIncomePence: number;
  /** Bills still due from active recurring items in the month. */
  recurringExpensesPence: number;
  /** Average non-recurring spending from recent months; null without enough history. */
  estimatedOtherSpendingPence: number | null;
  /** Recurring income minus recurring bills minus the estimate (or none, if unknown). */
  projectedNetPence: number;
}

export interface CashFlowForecast {
  months: ForecastMonth[];
  /** What the projection rests on, so it can be stated alongside the figures. */
  assumptions: {
    /** The complete months whose non-recurring spending was averaged. */
    averagedMonths: MonthKey[];
    /** False when none of those months had any records, so no estimate was made. */
    hasSpendingHistory: boolean;
  };
}

interface ForecastOptions {
  schedules: readonly RecurringSchedule[];
  transactions: readonly Transaction[];
  today: IsoDate;
  /** Whole calendar months to project, starting next month. */
  monthsAhead?: number;
  /** Complete past months to average non-recurring spending over. */
  historyMonths?: number;
}

/**
 * An informational projection, not a prediction: for each coming month,
 * what active recurring items will pay in and take out, less the average of
 * other (one-off) spending over the last few complete months. Paused and
 * ended items are excluded; one-off income is not projected.
 */
export function forecastCashFlow({
  schedules,
  transactions,
  today,
  monthsAhead = 3,
  historyMonths = 3,
}: ForecastOptions): CashFlowForecast {
  const thisMonth = toMonthKey(today);
  const averagedMonths = Array.from({ length: historyMonths }, (_, i) =>
    shiftMonth(thisMonth, i - historyMonths),
  );
  const history = new Set(averagedMonths);

  let otherSpending = 0;
  let hasSpendingHistory = false;
  for (const t of transactions) {
    if (!history.has(toMonthKey(t.date))) continue;
    hasSpendingHistory = true;
    // Recurring payments are projected from their schedules instead.
    if (t.recurringScheduleId === undefined) otherSpending += spendingEffect(t);
  }
  const estimate =
    hasSpendingHistory && historyMonths > 0
      ? Math.round(netSpending(otherSpending) / historyMonths)
      : null;

  const months = Array.from({ length: monthsAhead }, (_, i) => {
    const month = shiftMonth(thisMonth, i + 1);
    const { start, end } = getMonthBounds(month);
    const { inPence, outPence } = paymentTotals(duePayments(schedules, start, end));
    return {
      month,
      recurringIncomePence: inPence,
      recurringExpensesPence: outPence,
      estimatedOtherSpendingPence: estimate,
      projectedNetPence: inPence - outPence - (estimate ?? 0),
    };
  });

  return { months, assumptions: { averagedMonths, hasSpendingHistory } };
}
