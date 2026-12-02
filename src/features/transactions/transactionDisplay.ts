import { getCategory } from '../../constants/categories';
import type { Transaction } from '../../models/transaction';
import { flowOf } from '../../shared/finance/totals';

type Describable = Pick<Transaction, 'type' | 'kind' | 'categoryId' | 'merchant'>;

/**
 * The line under a transaction's description, in words:
 * "Tesco · Food & Groceries", "Refund · Shopping" or "Transfer out".
 */
export function transactionDetail(transaction: Describable): string {
  const flow = flowOf(transaction);
  const label = getCategory(transaction.categoryId)?.label ?? 'Unknown category';
  const what =
    flow === 'transfer'
      ? `Transfer ${transaction.type === 'income' ? 'in' : 'out'}`
      : flow === 'refund'
        ? `Refund · ${label}`
        : label;
  return transaction.merchant ? `${transaction.merchant} · ${what}` : what;
}

/** What a screen reader hears after the amount, e.g. "refund" or "transfer out". */
export function transactionKindWords(transaction: Describable): string {
  const flow = flowOf(transaction);
  if (flow === 'transfer') return `transfer ${transaction.type === 'income' ? 'in' : 'out'}`;
  return flow;
}

/** Only real income is shown in the positive colour; refunds and transfers stay neutral. */
export function isIncome(transaction: Describable): boolean {
  return flowOf(transaction) === 'income';
}
