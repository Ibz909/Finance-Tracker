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

export type Flow = 'income' | 'expense' | 'refund' | 'transfer';

type Classifiable = Pick<Transaction, 'type' | 'kind'>;
type Countable = Classifiable & Pick<Transaction, 'amountPence'>;

/**
 * How one transaction counts. This is the only place the decision is made,
 * so every total in the app agrees:
 *   income    counts as income
 *   expense   counts as spending
 *   refund    reduces spending (money back for an earlier purchase)
 *   transfer  counts as neither: money moved between your own accounts
 */
export function flowOf(transaction: Classifiable): Flow {
  if (transaction.kind === 'transfer') return 'transfer';
  if (transaction.kind === 'refund') return 'refund';
  return transaction.type === 'income' ? 'income' : 'expense';
}

/** A transaction's effect on spending, in pence: positive for an expense, negative for a refund. */
export function spendingEffect(transaction: Countable): number {
  const flow = flowOf(transaction);
  if (flow === 'expense') return transaction.amountPence;
  if (flow === 'refund') return -transaction.amountPence;
  return 0;
}

/**
 * Spending after refunds, never below zero. A refund larger than the
 * spending it is set against lowers spending to £0; the excess is not
 * counted as income.
 */
export function netSpending(rawSpendingPence: number): number {
  return Math.max(rawSpendingPence, 0);
}

/**
 * Income, spending and net across a list, in integer pence. Refunds reduce
 * spending in the period they fall in; transfers are left out entirely.
 */
export function cashFlow(transactions: readonly Countable[]): CashFlow {
  let incomePence = 0;
  let rawSpending = 0;
  for (const t of transactions) {
    if (flowOf(t) === 'income') incomePence += t.amountPence;
    rawSpending += spendingEffect(t);
  }
  const expensesPence = netSpending(rawSpending);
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
