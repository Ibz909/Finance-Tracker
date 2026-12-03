import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createEmptyAppData } from '../../models/appData';
import { createMemoryRepository } from '../../services/storage/memoryRepository';
import { expectNoAccessibilityViolations } from '../../test/axe';
import { makeBudget, makeGoal, makeSchedule, makeTransaction } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';

function section(name: string) {
  return within(screen.getByRole('region', { name }));
}

describe('Settings page', () => {
  it('groups settings under Appearance, Your data, Demo mode, Danger zone and About', () => {
    renderRoute('/settings');

    expect(
      within(screen.getByRole('main'))
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(['Appearance', 'Your data', 'Demo mode', 'Danger zone', 'About']);
    expect(section('Appearance').getByRole('radio', { name: 'Dark' })).toBeInTheDocument();
  });

  it('says what is stored in this browser', () => {
    renderRoute('/settings', {
      repository: createMemoryRepository({
        ...createEmptyAppData(),
        transactions: [makeTransaction(), makeTransaction()],
        budgets: [makeBudget()],
        recurringSchedules: [makeSchedule({ nextDueDate: '2026-12-01' })],
      }),
    });

    expect(
      section('Your data').getByText(
        '2 transactions, 1 budget and 1 recurring item are stored in this browser.',
      ),
    ).toBeVisible();
  });

  it('says when nothing is stored yet', () => {
    renderRoute('/settings', {
      repository: createMemoryRepository({ ...createEmptyAppData(), savingsGoals: [makeGoal()] }),
    });
    expect(
      section('Your data').getByText('1 savings goal is stored in this browser.'),
    ).toBeVisible();
  });

  it('keeps reset as an outlined button in the danger zone; the dialog confirms', async () => {
    const { user } = renderRoute('/settings', {
      repository: createMemoryRepository({
        ...createEmptyAppData(),
        transactions: [makeTransaction()],
      }),
    });

    const reset = section('Danger zone').getByRole('button', { name: 'Reset all data' });
    expect(reset).not.toHaveClass('bg-negative');
    await user.click(reset);
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('shows the version and links to the source in a new tab', () => {
    renderRoute('/settings');

    expect(section('About').getByText(`PencePlot ${__APP_VERSION__}`)).toBeVisible();
    const link = section('About').getByRole('link', { name: /^View source on GitHub/ });
    expect(link).toHaveAccessibleName(/opens in a new tab\)$/);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('href', 'https://github.com/Ibz909/PencePlot');
  });

  it('has no accessibility violations', async () => {
    renderRoute('/settings');
    await expectNoAccessibilityViolations(screen.getByRole('main'));
  });
});
