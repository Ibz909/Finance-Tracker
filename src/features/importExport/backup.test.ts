import { describe, expect, it } from 'vitest';
import { createEmptyAppData } from '../../models/appData';
import type { AppData } from '../../models/appData';
import { CURRENT_SCHEMA_VERSION } from '../../services/storage/envelope';
import {
  makeBudget,
  makeContribution,
  makeGoal,
  makeSchedule,
  makeTransaction,
} from '../../test/fixtures';
import {
  BACKUP_FORMAT,
  backupFileName,
  countRecords,
  createBackup,
  describeCounts,
  mergeAppData,
  parseBackup,
  replaceAppData,
} from './backup';

const NOW = '2026-12-02T12:00:00.000Z';

function data(overrides: Partial<AppData> = {}): AppData {
  return { ...createEmptyAppData(), ...overrides };
}

describe('createBackup', () => {
  it('labels the file and keeps only your own records', () => {
    const goal = makeGoal({ id: 'g' });
    const demoGoal = makeGoal({ id: 'dg', isDemo: true });
    const backup = createBackup(
      data({
        transactions: [
          makeTransaction({ id: 'mine' }),
          makeTransaction({ id: 'demo', isDemo: true }),
        ],
        budgets: [makeBudget({ isDemo: true })],
        savingsGoals: [goal, demoGoal],
        goalContributions: [makeContribution('g'), makeContribution('dg', { isDemo: true })],
      }),
      NOW,
      '0.1.0',
    );

    expect(backup).toMatchObject({
      format: BACKUP_FORMAT,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: NOW,
      appVersion: '0.1.0',
    });
    expect(countRecords(backup.data)).toEqual({
      transactions: 1,
      budgets: 0,
      recurringSchedules: 0,
      savingsGoals: 1,
      goalContributions: 1,
    });
  });

  it('names files by date', () => {
    expect(backupFileName('2026-12-02')).toBe('penceplot-backup-2026-12-02.json');
    expect(backupFileName('2026-12-02', 'before-restore')).toBe(
      'penceplot-before-restore-2026-12-02.json',
    );
  });
});

describe('parseBackup', () => {
  const backupText = (d: AppData, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ ...createBackup(d, NOW, '0.1.0'), ...extra });

  it('round-trips a backup exactly', () => {
    const original = data({
      transactions: [makeTransaction({ merchant: 'Tesco' })],
      recurringSchedules: [makeSchedule({ nextDueDate: '2026-12-01' })],
    });
    const result = parseBackup(backupText(original));
    expect(result).toMatchObject({
      ok: true,
      exportedAt: NOW,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      skippedRecords: 0,
    });
    expect(result.ok && result.data).toEqual(original);
  });

  it('tolerates a byte-order mark at the start', () => {
    expect(parseBackup(`\uFEFF${backupText(data())}`).ok).toBe(true);
  });

  it('upgrades an older backup through the same migrations as loading', () => {
    // A version 3 backup has no savings goals yet.
    const v3 = {
      format: BACKUP_FORMAT,
      schemaVersion: 3,
      exportedAt: NOW,
      data: {
        transactions: [makeTransaction()],
        budgets: [],
        recurringSchedules: [],
        settings: { currency: 'GBP' },
      },
    };
    const result = parseBackup(JSON.stringify(v3));
    expect(result.ok && result.data.savingsGoals).toEqual([]);
    expect(result.ok && result.data.transactions).toHaveLength(1);
  });

  it('reports damaged records instead of restoring them', () => {
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      schemaVersion: 5,
      data: {
        ...data({ transactions: [makeTransaction()] }),
        transactions: [makeTransaction(), { id: 'broken' }],
      },
    });
    const result = parseBackup(text);
    expect(result).toMatchObject({ ok: true, skippedRecords: 1 });
    expect(result.ok && result.data.transactions).toHaveLength(1);
  });

  it.each([
    ['not JSON', '{oops', 'This file isn’t valid JSON, so it can’t be a PencePlot backup.'],
    ['other JSON', '{"hello":"world"}', 'This isn’t a PencePlot backup file.'],
    ['a plain array', '[]', 'This isn’t a PencePlot backup file.'],
  ])('refuses %s', (_, text, error) => {
    expect(parseBackup(text)).toEqual({ ok: false, error });
  });

  it('refuses a backup from a newer version of the app', () => {
    const result = parseBackup(backupText(data(), { schemaVersion: 99 }));
    expect(result.ok).toBe(false);
  });
});

describe('mergeAppData', () => {
  it('adds only what is new: by ID, identical transaction, or budget category', () => {
    const existing = makeTransaction({ id: 't1', description: 'Coffee', date: '2026-11-01' });
    const current = data({
      transactions: [existing],
      budgets: [makeBudget({ id: 'b1', categoryId: 'shopping' })],
    });
    const incoming = data({
      transactions: [
        existing,
        { ...existing, id: 't-copy' }, // same details, different ID
        makeTransaction({ id: 't2', description: 'Lunch', date: '2026-11-02' }),
      ],
      budgets: [
        makeBudget({ id: 'b2', categoryId: 'shopping' }),
        makeBudget({ id: 'b3', categoryId: 'travel' }),
      ],
    });

    const { data: merged, added, skipped } = mergeAppData(current, incoming);

    expect(merged.transactions.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(merged.budgets.map((b) => b.id)).toEqual(['b1', 'b3']);
    expect(added).toMatchObject({ transactions: 1, budgets: 1 });
    expect(skipped).toBe(3);
  });

  it('brings goal contributions only with a goal they belong to', () => {
    const { data: merged } = mergeAppData(
      data(),
      data({
        savingsGoals: [makeGoal({ id: 'g' })],
        goalContributions: [
          makeContribution('g', { id: 'c1' }),
          makeContribution('missing', { id: 'c2' }),
        ],
      }),
    );
    expect(merged.goalContributions.map((c) => c.id)).toEqual(['c1']);
  });

  it('keeps current settings', () => {
    const current = data();
    expect(mergeAppData(current, data()).data.settings).toBe(current.settings);
  });

  it('adds nothing when restoring the same backup twice', () => {
    const own = data({ transactions: [makeTransaction()], savingsGoals: [makeGoal()] });
    const { added, skipped } = mergeAppData(own, own);
    expect(describeCounts(added)).toBe('nothing');
    expect(skipped).toBe(2);
  });
});

describe('replaceAppData', () => {
  it('replaces your records with the backup and keeps loaded demo data', () => {
    const current = data({
      transactions: [makeTransaction({ id: 'old' }), makeTransaction({ id: 'demo', isDemo: true })],
    });
    const incoming = data({ transactions: [makeTransaction({ id: 'restored' })] });
    expect(replaceAppData(current, incoming).transactions.map((t) => t.id)).toEqual([
      'restored',
      'demo',
    ]);
  });

  it('drops a demo budget that clashes with a restored one', () => {
    const current = data({
      budgets: [makeBudget({ id: 'demo', categoryId: 'shopping', isDemo: true })],
    });
    const incoming = data({ budgets: [makeBudget({ id: 'mine', categoryId: 'shopping' })] });
    expect(replaceAppData(current, incoming).budgets.map((b) => b.id)).toEqual(['mine']);
  });
});

describe('describeCounts', () => {
  it('lists only kinds present, in plain English', () => {
    expect(
      describeCounts({
        transactions: 12,
        budgets: 0,
        recurringSchedules: 1,
        savingsGoals: 2,
        goalContributions: 0,
      }),
    ).toBe('12 transactions, 1 recurring item and 2 savings goals');
  });
});
