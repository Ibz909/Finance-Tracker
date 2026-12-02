import { describe, expect, it } from 'vitest';
import { makeTransaction } from '../../test/fixtures';
import { cashFlow, flowOf, savingsRate, transactionsInMonth } from './totals';

const spend = (amountPence: number, date = '2026-11-10') =>
  makeTransaction({ type: 'expense', amountPence, date });
const earn = (amountPence: number, date = '2026-11-01') =>
  makeTransaction({ type: 'income', categoryId: 'salary', amountPence, date });

describe('flowOf', () => {
  it('classifies by type', () => {
    expect(flowOf({ type: 'income' })).toBe('income');
    expect(flowOf({ type: 'expense' })).toBe('expense');
  });
});

describe('cashFlow', () => {
  it('is all zeros for no transactions', () => {
    expect(cashFlow([])).toEqual({ incomePence: 0, expensesPence: 0, netPence: 0 });
  });

  it('adds whole pence exactly, with no floating-point drift', () => {
    // 0.1 + 0.2 in pounds is 0.30000000000000004; in pence it is exactly 30.
    expect(cashFlow([spend(10), spend(20)]).expensesPence).toBe(30);
    const many = Array.from({ length: 1000 }, () => spend(1));
    expect(cashFlow(many).expensesPence).toBe(1000);
  });

  it('gives a negative net when more goes out than comes in', () => {
    expect(cashFlow([earn(100_000), spend(150_050)])).toEqual({
      incomePence: 100_000,
      expensesPence: 150_050,
      netPence: -50_050,
    });
  });

  it('counts each transaction once, even duplicates with the same details', () => {
    // Duplicates are prevented at import; the engine never silently drops records.
    expect(cashFlow([spend(500), spend(500)]).expensesPence).toBe(1000);
  });
});

describe('transactionsInMonth', () => {
  it('includes the first and last day and nothing either side', () => {
    const list = [
      spend(1, '2026-10-31'),
      spend(2, '2026-11-01'),
      spend(3, '2026-11-30'),
      spend(4, '2026-12-01'),
    ];
    expect(transactionsInMonth(list, '2026-11').map((t) => t.amountPence)).toEqual([2, 3]);
  });

  it('handles the clocks changing (last Sunday of October) without shifting days', () => {
    // UK clocks go back on 25 Oct 2026; local dates must not slip into November.
    const list = [spend(1, '2026-10-25'), spend(2, '2026-10-31'), spend(3, '2026-11-01')];
    expect(transactionsInMonth(list, '2026-10')).toHaveLength(2);
  });

  it('handles a leap day', () => {
    expect(transactionsInMonth([spend(1, '2028-02-29')], '2028-02')).toHaveLength(1);
  });
});

describe('savingsRate', () => {
  it('is undefined (null) without income, not 0% or infinity', () => {
    expect(savingsRate(-500, 0)).toBeNull();
  });

  it('rounds to one decimal place and can be negative', () => {
    expect(savingsRate(1, 3)).toBe(33.3);
    expect(savingsRate(-50_000, 100_000)).toBe(-50);
  });
});
