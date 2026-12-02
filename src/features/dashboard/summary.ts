import type { Transaction } from '../../models/transaction';
import type { MonthKey } from '../../utils/dates';
import { cashFlow, savingsRate, transactionsInMonth } from '../../shared/finance/totals';
import { sortByNewest } from '../transactions/transactionSelectors';

export interface MonthSummary {
  incomePence: number;
  expensesPence: number;
  /** Income minus expenses. Negative when more went out than came in. */
  netPence: number;
  /**
   * Net cash flow as a percentage of income, to one decimal place.
   * `null` when there was no income: the rate is undefined, not 0% or ∞.
   * This is a cash-flow estimate, not a measure of money actually saved.
   */
  savingsRate: number | null;
  transactionCount: number;
}

/** Totals for one calendar month, from the finance engine. All arithmetic is in integer pence. */
export function summariseMonth(
  transactions: readonly Transaction[],
  month: MonthKey,
): MonthSummary {
  const inMonth = transactionsInMonth(transactions, month);
  const { incomePence, expensesPence, netPence } = cashFlow(inMonth);
  return {
    incomePence,
    expensesPence,
    netPence,
    savingsRate: savingsRate(netPence, incomePence),
    transactionCount: inMonth.length,
  };
}

/** The latest transactions dated within the month, newest first. */
export function recentTransactions(
  transactions: readonly Transaction[],
  month: MonthKey,
  limit = 5,
): Transaction[] {
  return sortByNewest(transactionsInMonth(transactions, month)).slice(0, limit);
}
