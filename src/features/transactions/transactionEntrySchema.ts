import { z } from 'zod';
import type { RecurringDraft } from '../../models/recurring';
import { frequencySchema } from '../../models/recurring';
import type { TransactionDraft } from '../../models/transaction';
import { recurringFormSchema } from '../recurring/recurringFormSchema';
import type { TransactionFormValues } from './transactionFormSchema';
import { FORM_ENTRY_TYPES, transactionFormSchema } from './transactionFormSchema';

/**
 * The Add transaction form: a one-off transaction, or, with "Make this
 * recurring" switched on, a recurring schedule whose first payment is the
 * date entered.
 */
export interface TransactionEntryValues extends TransactionFormValues {
  repeats: boolean;
  frequency: RecurringDraft['frequency'];
  /** Blank means "no end date". Only used when `repeats` is on. */
  endDate: string;
}

export type TransactionEntry =
  { kind: 'once'; draft: TransactionDraft } | { kind: 'recurring'; draft: RecurringDraft };

/** Recurring errors land on the form's own fields: the first payment is the Date field. */
const ENTRY_FIELD_FOR: Partial<Record<string, keyof TransactionEntryValues>> = {
  startDate: 'date',
};

/**
 * Validates with exactly the rules each kind already has: the transaction
 * form's for a one-off, the recurring form's for a schedule. Nothing is
 * re-stated here, so the two can't drift apart.
 */
export const transactionEntrySchema = z
  .object({
    type: z.enum(FORM_ENTRY_TYPES),
    direction: z.enum(['in', 'out']),
    amount: z.string(),
    categoryId: z.string(),
    description: z.string(),
    merchant: z.string(),
    date: z.string(),
    notes: z.string(),
    repeats: z.boolean(),
    frequency: frequencySchema,
    endDate: z.string(),
  })
  .transform((values, ctx): TransactionEntry => {
    // Only ordinary income and expenses can repeat; the form hides the switch otherwise.
    const repeats = values.repeats && (values.type === 'income' || values.type === 'expense');
    const result = repeats
      ? recurringFormSchema.safeParse({ ...values, startDate: values.date })
      : transactionFormSchema.safeParse(values);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = String(issue.path[0]);
        ctx.addIssue({
          code: 'custom',
          path: [ENTRY_FIELD_FOR[field] ?? field],
          message: issue.message,
        });
      }
      return z.NEVER;
    }
    return repeats
      ? { kind: 'recurring', draft: result.data as RecurringDraft }
      : { kind: 'once', draft: result.data as TransactionDraft };
  });

export function toEntryValues(values: TransactionFormValues): TransactionEntryValues {
  return { ...values, repeats: false, frequency: 'monthly', endDate: '' };
}
