import { describe, expect, it } from 'vitest';
import type { TransactionEntryValues } from './transactionEntrySchema';
import { transactionEntrySchema } from './transactionEntrySchema';

const base: TransactionEntryValues = {
  type: 'expense',
  direction: 'out',
  merchant: '',
  amount: '950',
  categoryId: 'rent_housing',
  description: 'Rent',
  date: '2026-12-01',
  notes: '',
  repeats: false,
  frequency: 'monthly',
  endDate: '',
};

describe('transactionEntrySchema', () => {
  it('gives a one-off transaction draft when not repeating, ignoring the recurring fields', () => {
    const result = transactionEntrySchema.safeParse({ ...base, endDate: 'not a date' });
    expect(result.success && result.data).toEqual({
      kind: 'once',
      draft: {
        type: 'expense',
        amountPence: 95000,
        categoryId: 'rent_housing',
        description: 'Rent',
        date: '2026-12-01',
      },
    });
  });

  it('gives a recurring draft whose first payment is the date entered', () => {
    const result = transactionEntrySchema.safeParse({
      ...base,
      repeats: true,
      frequency: 'weekly',
      endDate: '2027-01-31',
    });
    expect(result.success && result.data).toEqual({
      kind: 'recurring',
      draft: {
        type: 'expense',
        amountPence: 95000,
        categoryId: 'rent_housing',
        description: 'Rent',
        frequency: 'weekly',
        startDate: '2026-12-01',
        endDate: '2027-01-31',
      },
    });
  });

  it('puts recurring errors on the form fields: the start date on Date', () => {
    const result = transactionEntrySchema.safeParse({
      ...base,
      repeats: true,
      date: '',
      endDate: '2026-11-01',
    });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toContain('date');
    expect(paths).not.toContain('startDate');
  });
});
