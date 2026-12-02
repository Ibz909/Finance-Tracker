import { z } from 'zod';
import type { Transaction, TransactionDraft } from '../../models/transaction';
import { TRANSFER_CATEGORY_ID } from '../../shared/categories';
import { transactionDraftSchema } from '../../models/transaction';
import { parsePoundsToPence, penceToInputValue } from '../../utils/money';

/**
 * What the form holds while the user types. Everything is a string (that is
 * what inputs produce); the amount stays as typed, e.g. "12.50".
 */
export interface TransactionFormValues {
  /** What the user picked; refunds and transfers map onto a stored type and kind. */
  type: FormEntryType;
  /** Only used for transfers: money coming in or going out. */
  direction: 'in' | 'out';
  amount: string;
  categoryId: string;
  description: string;
  /** Blank means no merchant. */
  merchant: string;
  date: string;
  notes: string;
}

export const FORM_ENTRY_TYPES = ['expense', 'income', 'refund', 'transfer'] as const;
export type FormEntryType = (typeof FORM_ENTRY_TYPES)[number];

/** The category type the form's category list should offer for each entry type. */
export function categoryTypeFor(type: FormEntryType): 'income' | 'expense' | null {
  if (type === 'income') return 'income';
  if (type === 'transfer') return null; // no choice: always the Transfer category
  return 'expense'; // expenses, and refunds (filed under what was refunded)
}

/** Maps the stored field name to the form field that shows its error. */
const FORM_FIELD_FOR: Partial<Record<string, keyof TransactionFormValues>> = {
  amountPence: 'amount',
};

/**
 * Validates form values and converts them into a TransactionDraft.
 *
 * Reuses transactionDraftSchema so the form enforces exactly the same rules
 * as storage; the only form-specific step is parsing the amount text.
 */
export const transactionFormSchema = z
  .object({
    type: z.enum(FORM_ENTRY_TYPES),
    direction: z.enum(['in', 'out']),
    amount: z.string(),
    categoryId: z.string(),
    description: z.string(),
    merchant: z.string(),
    date: z.string(),
    notes: z.string(),
  })
  .transform((values, ctx): TransactionDraft => {
    const amount = parsePoundsToPence(values.amount);
    if (!amount.ok) ctx.addIssue({ code: 'custom', path: ['amount'], message: amount.error });

    const transfer = values.type === 'transfer';
    const draft = transactionDraftSchema.safeParse({
      // A refund is money in; a transfer goes whichever way the user chose.
      type: transfer
        ? values.direction === 'in'
          ? 'income'
          : 'expense'
        : values.type === 'refund'
          ? 'income'
          : values.type,
      ...(transfer || values.type === 'refund' ? { kind: values.type } : {}),
      // A placeholder keeps other fields' errors visible while the amount is invalid.
      amountPence: amount.ok ? amount.pence : 1,
      categoryId: transfer ? TRANSFER_CATEGORY_ID : values.categoryId,
      description: values.description,
      ...(values.merchant.trim() === '' ? {} : { merchant: values.merchant }),
      date: values.date,
      // Leave the key out entirely when blank, so no `notes: undefined` is stored.
      ...(values.notes.trim() === '' ? {} : { notes: values.notes }),
    });

    if (!draft.success) {
      for (const issue of draft.error.issues) {
        const field = String(issue.path[0]);
        ctx.addIssue({
          code: 'custom',
          path: [FORM_FIELD_FOR[field] ?? field],
          message: issue.message,
        });
      }
    }
    return draft.success && amount.ok ? draft.data : z.NEVER;
  });

export function emptyFormValues(today: string): TransactionFormValues {
  return {
    type: 'expense',
    direction: 'out',
    amount: '',
    categoryId: '',
    description: '',
    merchant: '',
    date: today,
    notes: '',
  };
}

export function toFormValues(transaction: Transaction): TransactionFormValues {
  return {
    type: transaction.kind ?? transaction.type,
    direction: transaction.type === 'income' ? 'in' : 'out',
    amount: penceToInputValue(transaction.amountPence),
    categoryId: transaction.categoryId,
    description: transaction.description,
    merchant: transaction.merchant ?? '',
    date: transaction.date,
    notes: transaction.notes ?? '',
  };
}
