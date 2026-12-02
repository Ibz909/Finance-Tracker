import type { Transaction } from '../../models/transaction';
import type { MonthKey } from '../../utils/dates';
import { isDateInMonth } from '../../utils/dates';

/** Money in, money out and the difference, in whole pence. */
export interface CashFlow {
  incomePence: number;
  expensesPence: number;
  /** Income minus expenses. Negative when more went out than came in. */
  netPence: number;
}

/**
 * How one transaction counts towards cash flow. This is the only place the
 * decision is made, so every total in the app agrees. (Refunds and
 * transfers will be classified here when they are added.)
 */
export function flowOf(transaction: Pick<Transaction, 'type'>): 'income' | 'expense' {
  return transaction.type === 'income' ? 'income' : 'expense';
}

/** Income, expenses and net across a list. All arithmetic is in integer pence. */
export function cashFlow(
  transactions: readonly Pick<Transaction, 'type' | 'amountPence'>[],
): CashFlow {
  let incomePence = 0;
  let expensesPence = 0;
  for (const t of transactions) {
    if (flowOf(t) === 'income') incomePence += t.amountPence;
    else expensesPence += t.amountPence;
  }
  return { incomePence, expensesPence, netPence: incomePence - expensesPence };
}

/** The transactions dated within a calendar month. */
export function transactionsInMonth<T extends Pick<Transaction, 'date'>>(
  transactions: readonly T[],
  month: MonthKey,
): T[] {
  return transactions.filter((t) => isDateInMonth(t.date, month));
}

/**
 * Net cash flow as a percentage of income, to one decimal place. `null`
 * when there was no income: the rate is undefined, not 0% or ∞. This is a
 * cash-flow estimate, not a measure of money actually saved.
 */
export function savingsRate(netPence: number, incomePence: number): number | null {
  if (incomePence <= 0) return null;
  return Math.round((netPence / incomePence) * 1000) / 10;
}
