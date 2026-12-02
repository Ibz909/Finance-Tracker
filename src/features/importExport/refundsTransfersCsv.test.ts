import { describe, expect, it } from 'vitest';
import { makeTransaction } from '../../test/fixtures';
import { planImport } from './importPlan';
import { transactionsToCsv, validateCsvRow } from './transactionCsv';

const row = (overrides: Record<string, string>) => ({
  date: '2026-11-04',
  type: 'expense',
  amount: '12.00',
  category: 'Shopping',
  description: 'Jumper',
  notes: '',
  ...overrides,
});

describe('CSV: refunds, transfers and merchant', () => {
  it('imports a refund under the category it refunds', () => {
    expect(validateCsvRow(row({ type: 'income', kind: 'refund' }))).toMatchObject({
      ok: true,
      draft: { type: 'income', kind: 'refund', categoryId: 'shopping' },
    });
  });

  it('imports a transfer in either direction', () => {
    expect(
      validateCsvRow(row({ kind: 'Transfer', category: 'Transfer', description: 'To savings' })),
    ).toMatchObject({
      ok: true,
      draft: { type: 'expense', kind: 'transfer', categoryId: 'transfer' },
    });
  });

  it('keeps a merchant, and leaves it out when blank', () => {
    const withMerchant = validateCsvRow(row({ merchant: 'Uniqlo' }));
    expect(withMerchant.ok && withMerchant.draft.merchant).toBe('Uniqlo');
    const blank = validateCsvRow(row({ merchant: '' }));
    expect(blank.ok && 'merchant' in blank.draft).toBe(false);
  });

  it('explains each mistake in plain English', () => {
    expect(validateCsvRow(row({ kind: 'gift' }))).toEqual({
      ok: false,
      errors: ['“gift” isn’t a valid kind. Use refund, transfer or leave it blank.'],
    });
    expect(validateCsvRow(row({ type: 'income', kind: 'refund', category: 'Salary' }))).toEqual({
      ok: false,
      errors: [
        '“Salary” isn’t a spending category. A refund uses the category of what was refunded.',
      ],
    });
    expect(validateCsvRow(row({ kind: 'transfer' }))).toEqual({
      ok: false,
      errors: ['Transfers use the Transfer category.'],
    });
    expect(validateCsvRow(row({ kind: 'refund' }))).toEqual({
      ok: false,
      errors: ['A refund is money coming in, so its type must be income.'],
    });
  });

  it('round-trips: exported refunds, transfers and merchants import as duplicates of themselves', () => {
    const existing = [
      makeTransaction({ merchant: 'Tesco', date: '2026-11-01' }),
      makeTransaction({
        type: 'income',
        kind: 'refund',
        categoryId: 'shopping',
        description: 'Returned jumper',
        date: '2026-11-02',
      }),
      makeTransaction({
        type: 'expense',
        kind: 'transfer',
        categoryId: 'transfer',
        description: 'To savings',
        date: '2026-11-03',
      }),
    ];
    const result = planImport(transactionsToCsv(existing), existing);
    expect(result.ok && result.plan.duplicateRows).toHaveLength(3);
    expect(result.ok && result.plan.problems).toEqual([]);
  });

  it('still imports an older file without Merchant or Kind columns', () => {
    const result = planImport(
      'Date,Type,Amount,Category,Description\n2026-11-04,expense,12.00,Shopping,Jumper',
      [],
    );
    expect(result.ok && result.plan.ready).toHaveLength(1);
  });
});
