import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createEmptyAppData } from '../../models/appData';
import { createMemoryRepository } from '../../services/storage/memoryRepository';
import { expectNoAccessibilityViolations } from '../../test/axe';
import { makeTransaction } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

function form() {
  return within(screen.getByRole('dialog'));
}

function shown() {
  return screen
    .queryAllByRole('row')
    .filter((row) => row.querySelector('td'))
    .map((row) => row.querySelector('td p')?.textContent);
}

async function openAdd(user: ReturnType<typeof renderRoute>['user']) {
  await user.click(
    within(screen.getByRole('banner')).getByRole('button', { name: 'Add transaction' }),
  );
}

const seeded = () =>
  createMemoryRepository({
    ...createEmptyAppData(),
    transactions: [
      makeTransaction({
        description: 'Salary',
        type: 'income',
        categoryId: 'salary',
        amountPence: 200_000,
        date: '2026-11-01',
      }),
      makeTransaction({
        description: 'Jumper',
        merchant: 'Uniqlo',
        categoryId: 'shopping',
        amountPence: 8_000,
        date: '2026-11-03',
      }),
      makeTransaction({
        description: 'Returned jumper',
        merchant: 'Uniqlo',
        type: 'income',
        kind: 'refund',
        categoryId: 'shopping',
        amountPence: 3_000,
        date: '2026-11-05',
      }),
      makeTransaction({
        description: 'To savings',
        type: 'expense',
        kind: 'transfer',
        categoryId: 'transfer',
        amountPence: 50_000,
        date: '2026-11-06',
      }),
    ],
  });

describe('Refunds and transfers on Transactions', () => {
  it('adds a refund under the category it refunds, with a merchant', async () => {
    const { user, repository } = renderRoute('/transactions?month=all');
    await openAdd(user);

    await user.click(form().getByRole('radio', { name: 'Refund' }));
    expect(form().getByText(/Money back for an earlier purchase/)).toBeVisible();
    await user.type(form().getByLabelText('Amount'), '12');
    await user.selectOptions(form().getByLabelText('Category refunded'), 'shopping');
    await user.type(form().getByLabelText('Description'), 'Returned shoes');
    await user.type(form().getByLabelText(/Merchant/), 'Clarks');
    expect(form().queryByRole('switch', { name: 'Make this recurring' })).not.toBeInTheDocument();
    await user.click(form().getByRole('button', { name: 'Add transaction' }));

    expect(repository.load().data.transactions).toEqual([
      expect.objectContaining({
        type: 'income',
        kind: 'refund',
        categoryId: 'shopping',
        merchant: 'Clarks',
        amountPence: 1_200,
      }),
    ]);
    const row = screen.getByRole('row', { name: /Returned shoes/ });
    expect(row).toHaveTextContent('Clarks · Refund · Shopping');
    expect(row).toHaveTextContent('+£12.00 refund');
  });

  it('adds a transfer with a direction and no category to choose', async () => {
    const { user, repository } = renderRoute('/transactions?month=all');
    await openAdd(user);

    await user.click(form().getByRole('radio', { name: 'Transfer' }));
    expect(form().queryByLabelText(/Category/)).not.toBeInTheDocument();
    await user.click(form().getByRole('radio', { name: 'Money in' }));
    await user.type(form().getByLabelText('Amount'), '250');
    await user.type(form().getByLabelText('Description'), 'From savings');
    await expectNoAccessibilityViolations(screen.getByRole('dialog'));
    await user.click(form().getByRole('button', { name: 'Add transaction' }));

    expect(repository.load().data.transactions).toEqual([
      expect.objectContaining({ type: 'income', kind: 'transfer', categoryId: 'transfer' }),
    ]);
    expect(screen.getByRole('row', { name: /From savings/ })).toHaveTextContent('Transfer in');
  });

  it('keeps a refund a refund when edited', async () => {
    const { user } = renderRoute('/transactions?month=all', { repository: seeded() });

    await user.click(screen.getByRole('button', { name: /^Actions for Returned jumper/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

    expect(form().getByRole('radio', { name: 'Refund' })).toBeChecked();
    expect(form().getByLabelText('Category refunded')).toHaveValue('shopping');
    expect(form().getByLabelText(/Merchant/)).toHaveValue('Uniqlo');
  });

  it('totals refunds against spending and leaves transfers out', () => {
    renderRoute('/transactions?month=all', { repository: seeded() });

    const summary = screen.getByRole('region', { name: /^Summary for All time/ });
    // £80 spent, £30 refunded: £50 net. The £500 transfer counts for nothing.
    expect(summary).toHaveTextContent('Income£2,000.00');
    expect(summary).toHaveTextContent('Expenses£50.00');
    expect(summary).toHaveTextContent('Net cash flow+£1,950.00');
  });

  it('files refunds under Expenses, real income under Income, and transfers only under All', async () => {
    const { user } = renderRoute('/transactions?month=all', { repository: seeded() });

    await user.click(screen.getByRole('radio', { name: 'Expenses' }));
    expect(shown()).toEqual(['Returned jumper', 'Jumper']);
    await user.click(screen.getByRole('radio', { name: 'Income' }));
    expect(shown()).toEqual(['Salary']);
    await user.click(screen.getByRole('radio', { name: 'All' }));
    expect(shown()).toContain('To savings');
  });

  it('finds transactions by merchant', async () => {
    const { user } = renderRoute('/transactions?month=all', { repository: seeded() });

    await user.type(screen.getByRole('searchbox', { name: 'Search transactions' }), 'uniqlo');

    expect(shown()).toEqual(['Returned jumper', 'Jumper']);
  });
});
