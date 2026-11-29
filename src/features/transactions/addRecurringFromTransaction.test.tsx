import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { expectNoAccessibilityViolations } from '../../test/axe';
import { renderRoute } from '../../test/renderRoute';
import { makeTransaction } from '../../test/fixtures';
import { createEmptyAppData } from '../../models/appData';
import { createMemoryRepository } from '../../services/storage/memoryRepository';

// renderRoute fixes "today" at Sunday 15 November 2026.

function form() {
  return within(screen.getByRole('dialog', { name: 'Add transaction' }));
}

async function openAndFill(user: UserEvent, date: string) {
  await user.click(
    within(screen.getByRole('banner')).getByRole('button', { name: 'Add transaction' }),
  );
  await user.type(form().getByLabelText('Amount'), '950');
  await user.selectOptions(form().getByLabelText('Category'), 'rent_housing');
  await user.type(form().getByLabelText('Description'), 'Rent');
  await user.click(form().getByRole('switch', { name: 'Make this recurring' }));
  await user.clear(form().getByLabelText('First payment'));
  await user.type(form().getByLabelText('First payment'), date);
}

describe('Make this recurring, from Add transaction', () => {
  it('is off by default and shows the recurring fields only when switched on', async () => {
    const { user } = renderRoute('/transactions');
    await user.click(
      within(screen.getByRole('banner')).getByRole('button', { name: 'Add transaction' }),
    );

    const toggle = form().getByRole('switch', { name: 'Make this recurring' });
    expect(toggle).not.toBeChecked();
    expect(form().getByLabelText('Date')).toBeInTheDocument();
    expect(form().queryByLabelText('Repeats')).not.toBeInTheDocument();

    await user.click(toggle);

    expect(form().getByLabelText('Repeats')).toHaveValue('monthly');
    expect(form().getByLabelText('First payment')).toBeInTheDocument();
    expect(form().getByLabelText(/Last payment/)).toBeInTheDocument();
    expect(form().getByRole('button', { name: 'Add recurring transaction' })).toBeVisible();
    await expectNoAccessibilityViolations(screen.getByRole('dialog'));
  });

  it('creates a schedule, adds payments already due, and lists it on Recurring', async () => {
    const { user, repository } = renderRoute('/transactions?month=all');
    await openAndFill(user, '2026-10-01');

    await user.click(form().getByRole('button', { name: 'Add recurring transaction' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent(
      'Recurring transaction added',
    );
    const saved = repository.load().data;
    expect(saved.recurringSchedules).toEqual([
      expect.objectContaining({
        description: 'Rent',
        amountPence: 95000,
        frequency: 'monthly',
        startDate: '2026-10-01',
        nextDueDate: '2026-12-01',
      }),
    ]);
    // October and November were already due, so both are in the history now.
    expect(saved.transactions.map((t) => t.date)).toEqual(['2026-10-01', '2026-11-01']);

    const nav = screen.getByRole('navigation', { name: 'Primary' });
    await user.click(within(nav).getByRole('link', { name: 'Recurring' }));
    expect(
      within(screen.getByRole('region', { name: 'Active' })).getByText('Next 1 Dec 2026'),
    ).toBeInTheDocument();
  });

  it('keeps an end date and frequency, and shows recurring errors on the form’s own fields', async () => {
    const { user, repository } = renderRoute('/transactions');
    await openAndFill(user, '2025-11-01');

    await user.click(form().getByRole('button', { name: 'Add recurring transaction' }));
    expect(form().getByLabelText('First payment')).toHaveAccessibleDescription(
      'The start date can be at most 12 months ago',
    );
    expect(repository.load().data.recurringSchedules).toEqual([]);

    await user.clear(form().getByLabelText('First payment'));
    await user.type(form().getByLabelText('First payment'), '2026-12-07');
    await user.selectOptions(form().getByLabelText('Repeats'), 'weekly');
    await user.type(form().getByLabelText(/Last payment/), '2026-12-01');
    await user.click(form().getByRole('button', { name: 'Add recurring transaction' }));
    expect(form().getByLabelText(/Last payment/)).toHaveAccessibleDescription(
      /The end date can’t be before the start date/,
    );

    await user.clear(form().getByLabelText(/Last payment/));
    await user.type(form().getByLabelText(/Last payment/), '2027-01-31');
    await user.click(form().getByRole('button', { name: 'Add recurring transaction' }));

    expect(repository.load().data.recurringSchedules).toEqual([
      expect.objectContaining({
        frequency: 'weekly',
        startDate: '2026-12-07',
        endDate: '2027-01-31',
      }),
    ]);
    // Nothing was due yet.
    expect(repository.load().data.transactions).toEqual([]);
  });

  it('adds a single transaction as before when switched back off', async () => {
    const { user, repository } = renderRoute('/transactions');
    await openAndFill(user, '2026-11-14');
    await user.click(form().getByRole('switch', { name: 'Make this recurring' }));

    await user.click(form().getByRole('button', { name: 'Add transaction' }));

    expect(repository.load().data.recurringSchedules).toEqual([]);
    expect(repository.load().data.transactions).toEqual([
      expect.objectContaining({ description: 'Rent', date: '2026-11-14', amountPence: 95000 }),
    ]);
  });

  it('is not offered when editing a transaction', async () => {
    const repository = createMemoryRepository({
      ...createEmptyAppData(),
      transactions: [makeTransaction({ description: 'Coffee', date: '2026-11-14' })],
    });
    const { user } = renderRoute('/transactions', { repository });

    await user.click(screen.getByRole('button', { name: /^Actions for Coffee/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

    const edit = within(screen.getByRole('dialog', { name: 'Edit transaction' }));
    expect(edit.queryByRole('switch')).not.toBeInTheDocument();
    expect(edit.getByLabelText('Date')).toBeInTheDocument();
  });
});
