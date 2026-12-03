import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppData } from '../../models/appData';
import { createEmptyAppData } from '../../models/appData';
import { createMemoryRepository } from '../../services/storage/memoryRepository';
import { expectNoAccessibilityViolations } from '../../test/axe';
import { makeGoal, makeSchedule, makeTransaction } from '../../test/fixtures';
import { renderRoute } from '../../test/renderRoute';
import { createBackup } from './backup';

// renderRoute fixes "today" at 15 November 2026.

let downloads: { name: string; blob: Blob }[] = [];
beforeEach(() => {
  downloads = [];
  let lastBlob: Blob | undefined;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    lastBlob = blob;
    return 'blob:test';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (lastBlob) downloads.push({ name: this.download, blob: lastBlob });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const coffee = makeTransaction({ id: 'coffee', description: 'Coffee', date: '2026-11-03' });
const lunch = makeTransaction({ id: 'lunch', description: 'Lunch', date: '2026-11-04' });

function seeded(overrides: Partial<AppData> = {}) {
  return createMemoryRepository({ ...createEmptyAppData(), ...overrides });
}

function backupFile(data: Partial<AppData>, name = 'penceplot-backup-2026-11-01.json') {
  const backup = createBackup(
    { ...createEmptyAppData(), ...data },
    '2026-11-01T09:00:00.000Z',
    '0.1.0',
  );
  return new File([JSON.stringify(backup)], name, { type: 'application/json' });
}

const dialog = () => within(screen.getByRole('dialog'));

describe('Backing up', () => {
  it('downloads every record as a dated JSON backup, without demo data', async () => {
    const { user } = renderRoute('/settings', {
      repository: seeded({
        transactions: [coffee, makeTransaction({ isDemo: true })],
        savingsGoals: [makeGoal()],
      }),
    });

    await user.click(screen.getByRole('button', { name: 'Download backup' }));

    expect(downloads[0]?.name).toBe('penceplot-backup-2026-11-15.json');
    const backup = JSON.parse((await downloads[0]?.blob.text()) ?? '{}') as {
      format: string;
      data: AppData;
    };
    expect(backup.format).toBe('penceplot-backup');
    expect(backup.data.transactions.map((t) => t.id)).toEqual(['coffee']);
    expect(backup.data.savingsGoals).toHaveLength(1);
  });

  it('has nothing to back up when only demo data exists', () => {
    renderRoute('/settings', {
      repository: seeded({ transactions: [makeTransaction({ isDemo: true })] }),
    });
    expect(screen.getByRole('button', { name: 'Download backup' })).toBeDisabled();
  });
});

describe('Restoring', () => {
  it('previews the backup and, by default, adds only what is new', async () => {
    const repository = seeded({ transactions: [coffee] });
    const { user } = renderRoute('/settings', { repository });

    await user.upload(
      screen.getByLabelText('Choose a backup file to restore'),
      backupFile({ transactions: [coffee, lunch], savingsGoals: [makeGoal()] }),
    );

    expect(dialog().getByText('penceplot-backup-2026-11-01.json')).toBeVisible();
    expect(dialog().getByText(/It contains 2 transactions and 1 savings goal\./)).toBeVisible();
    expect(dialog().getByText(/Made on 1 Nov 2026/)).toBeVisible();
    expect(dialog().getByRole('radio', { name: /Add to my data/ })).toBeChecked();
    await expectNoAccessibilityViolations(screen.getByRole('dialog'));
    // Nothing changes until the user confirms.
    expect(repository.saved?.transactions).toHaveLength(1);

    await user.click(dialog().getByRole('button', { name: 'Add to my data' }));

    expect(repository.saved?.transactions.map((t) => t.id)).toEqual(['coffee', 'lunch']);
    expect(repository.saved?.savingsGoals).toHaveLength(1);
    expect(
      screen.getByText('Added 1 transaction and 1 savings goal; skipped 1 you already had'),
    ).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });

  it('replaces data only after downloading a copy of what is there now', async () => {
    const repository = seeded({ transactions: [coffee] });
    const { user } = renderRoute('/settings', { repository });

    await user.upload(
      screen.getByLabelText('Choose a backup file to restore'),
      backupFile({ transactions: [lunch] }),
    );
    await user.click(dialog().getByRole('radio', { name: /Replace my data/ }));
    await user.click(dialog().getByRole('button', { name: 'Replace my data' }));

    expect(downloads.map((d) => d.name)).toEqual(['penceplot-before-restore-2026-11-15.json']);
    const safetyCopy = JSON.parse((await downloads[0]?.blob.text()) ?? '{}') as { data: AppData };
    expect(safetyCopy.data.transactions.map((t) => t.id)).toEqual(['coffee']);
    expect(repository.saved?.transactions.map((t) => t.id)).toEqual(['lunch']);
    expect(screen.getByText('Your data was replaced from the backup')).toBeInTheDocument();
  });

  it('adds recurring payments that fell due, once restored', async () => {
    const repository = seeded();
    const { user } = renderRoute('/settings', { repository });

    await user.upload(
      screen.getByLabelText('Choose a backup file to restore'),
      backupFile({
        recurringSchedules: [makeSchedule({ startDate: '2026-10-01', nextDueDate: '2026-10-01' })],
      }),
    );
    await user.click(dialog().getByRole('button', { name: 'Add to my data' }));

    // October and November were due by 15 November.
    expect(repository.saved?.transactions.map((t) => t.date)).toEqual(['2026-10-01', '2026-11-01']);
    expect(repository.saved?.recurringSchedules[0]?.nextDueDate).toBe('2026-12-01');
  });

  it('cancelling changes nothing', async () => {
    const repository = seeded({ transactions: [coffee] });
    const { user } = renderRoute('/settings', { repository });

    await user.upload(
      screen.getByLabelText('Choose a backup file to restore'),
      backupFile({ transactions: [lunch] }),
    );
    await user.click(dialog().getByRole('button', { name: 'Cancel' }));

    expect(repository.saved?.transactions.map((t) => t.id)).toEqual(['coffee']);
  });

  it('explains when a file is not a backup', async () => {
    const { user } = renderRoute('/settings');

    await user.upload(
      screen.getByLabelText('Choose a backup file to restore'),
      new File(['{"hello":"world"}'], 'notes.json', { type: 'application/json' }),
    );

    expect(screen.getByRole('dialog', { name: 'This file can’t be restored' })).toHaveTextContent(
      'This isn’t a PencePlot backup file.',
    );
  });
});
