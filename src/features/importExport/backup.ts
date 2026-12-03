import type { AppData } from '../../models/appData';
import { budgetKey } from '../../models/budget';
import { CURRENT_SCHEMA_VERSION } from '../../services/storage/envelope';
import { decodeAppData } from '../../services/storage/decode';
import type { IsoDate } from '../../utils/dates';
import { duplicateKey } from './transactionCsv';

/** Identifies a PencePlot backup, so another JSON file is never mistaken for one. */
export const BACKUP_FORMAT = 'penceplot-backup';

/** Backups larger than this are refused before reading: far beyond any real history. */
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

/**
 * A complete backup: the same versioned envelope the app keeps in storage,
 * labelled with what it is, when it was made and by which app version.
 * Restoring runs it through the same validation and upgrades as loading.
 */
export interface Backup {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  data: AppData;
}

/** Your own records only: fictional demo data is never part of a backup. */
export function withoutDemo(data: AppData): AppData {
  const goals = data.savingsGoals.filter((g) => !g.isDemo);
  const goalIds = new Set(goals.map((g) => g.id));
  return {
    ...data,
    transactions: data.transactions.filter((t) => !t.isDemo),
    budgets: data.budgets.filter((b) => !b.isDemo),
    recurringSchedules: data.recurringSchedules.filter((s) => !s.isDemo),
    savingsGoals: goals,
    goalContributions: data.goalContributions.filter((c) => !c.isDemo && goalIds.has(c.goalId)),
  };
}

export function createBackup(data: AppData, exportedAt: string, appVersion: string): Backup {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt,
    appVersion,
    data: withoutDemo(data),
  };
}

export function backupFileName(today: IsoDate, label = 'backup'): string {
  return `penceplot-${label}-${today}.json`;
}

export interface RecordCounts {
  transactions: number;
  budgets: number;
  recurringSchedules: number;
  savingsGoals: number;
  goalContributions: number;
}

export function totalRecords(counts: RecordCounts): number {
  return (
    counts.transactions +
    counts.budgets +
    counts.recurringSchedules +
    counts.savingsGoals +
    counts.goalContributions
  );
}

export function countRecords(data: AppData): RecordCounts {
  return {
    transactions: data.transactions.length,
    budgets: data.budgets.length,
    recurringSchedules: data.recurringSchedules.length,
    savingsGoals: data.savingsGoals.length,
    goalContributions: data.goalContributions.length,
  };
}

const plural = (n: number, word: string) =>
  `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;

/** "12 transactions, 2 budgets and 1 savings goal", leaving out empty kinds. */
export function describeCounts(counts: RecordCounts): string {
  const parts = [
    counts.transactions > 0 ? plural(counts.transactions, 'transaction') : null,
    counts.budgets > 0 ? plural(counts.budgets, 'budget') : null,
    counts.recurringSchedules > 0 ? plural(counts.recurringSchedules, 'recurring item') : null,
    counts.savingsGoals > 0 ? plural(counts.savingsGoals, 'savings goal') : null,
    counts.goalContributions > 0
      ? plural(counts.goalContributions, 'savings deposit or withdrawal')
      : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return 'nothing';
  return parts.length > 1
    ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`
    : (parts[0] ?? '');
}

export type ParsedBackup =
  | {
      ok: true;
      data: AppData;
      exportedAt: string | null;
      schemaVersion: number;
      /** Records that failed validation and won't be restored. */
      skippedRecords: number;
      problem: string | null;
    }
  | { ok: false; error: string };

/**
 * Reads a backup file's text. It must be a PencePlot backup; then it goes
 * through exactly the validation and version upgrades used when the app
 * loads, so an older backup restores correctly and damaged records are
 * reported rather than restored.
 */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    // Tolerate a byte-order mark some editors add.
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON, so it can’t be a PencePlot backup.' };
  }
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('format' in raw) ||
    raw.format !== BACKUP_FORMAT
  ) {
    return { ok: false, error: 'This isn’t a PencePlot backup file.' };
  }

  const decoded = decodeAppData(raw);
  if (decoded.kind === 'invalid') return { ok: false, error: decoded.problem };

  const exportedAt =
    'exportedAt' in raw && typeof raw.exportedAt === 'string' ? raw.exportedAt : null;
  const schemaVersion =
    'schemaVersion' in raw && typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;
  return {
    ok: true,
    data: withoutDemo(decoded.data),
    exportedAt,
    schemaVersion,
    skippedRecords: decoded.kind === 'partial' ? decoded.skippedRecords : 0,
    problem: decoded.kind === 'partial' ? decoded.problem : null,
  };
}

/**
 * Replaces your own records with the backup's. Demo records currently
 * loaded are kept, since a backup never contains any.
 */
export function replaceAppData(current: AppData, incoming: AppData): AppData {
  const demoGoals = current.savingsGoals.filter((g) => g.isDemo);
  return {
    ...incoming,
    transactions: [...incoming.transactions, ...current.transactions.filter((t) => t.isDemo)],
    budgets: [
      ...incoming.budgets,
      // A demo budget only stays if the backup has no budget for the same category.
      ...current.budgets.filter(
        (b) => b.isDemo && !incoming.budgets.some((own) => budgetKey(own) === budgetKey(b)),
      ),
    ],
    recurringSchedules: [
      ...incoming.recurringSchedules,
      ...current.recurringSchedules.filter((s) => s.isDemo),
    ],
    savingsGoals: [...incoming.savingsGoals, ...demoGoals],
    goalContributions: [
      ...incoming.goalContributions,
      ...current.goalContributions.filter((c) => c.isDemo),
    ],
  };
}

/**
 * Adds a backup's records to the current data without changing or
 * duplicating anything already there. A record is skipped if its ID exists;
 * a transaction is also skipped if an identical one exists (same date,
 * type, amount, category and description), and a budget if one already
 * covers the same category. Current settings are kept.
 */
export function mergeAppData(
  current: AppData,
  incoming: AppData,
): { data: AppData; added: RecordCounts; skipped: number } {
  const ids = (list: readonly { id: string }[]) => new Set(list.map((r) => r.id));

  const transactionIds = ids(current.transactions);
  const transactionKeys = new Set(current.transactions.map(duplicateKey));
  const newTransactions = incoming.transactions.filter((t) => {
    const key = duplicateKey(t);
    if (transactionIds.has(t.id) || transactionKeys.has(key)) return false;
    transactionIds.add(t.id);
    transactionKeys.add(key);
    return true;
  });

  const budgetIds = ids(current.budgets);
  const budgetKeys = new Set(current.budgets.map(budgetKey));
  const newBudgets = incoming.budgets.filter((b) => {
    const key = budgetKey(b);
    if (budgetIds.has(b.id) || budgetKeys.has(key)) return false;
    budgetIds.add(b.id);
    budgetKeys.add(key);
    return true;
  });

  const scheduleIds = ids(current.recurringSchedules);
  const newSchedules = incoming.recurringSchedules.filter((s) => !scheduleIds.has(s.id));

  const goalIds = ids(current.savingsGoals);
  const newGoals = incoming.savingsGoals.filter((g) => !goalIds.has(g.id));
  const allGoalIds = new Set([...goalIds, ...newGoals.map((g) => g.id)]);
  const contributionIds = ids(current.goalContributions);
  const newContributions = incoming.goalContributions.filter(
    (c) => !contributionIds.has(c.id) && allGoalIds.has(c.goalId),
  );

  const added: RecordCounts = {
    transactions: newTransactions.length,
    budgets: newBudgets.length,
    recurringSchedules: newSchedules.length,
    savingsGoals: newGoals.length,
    goalContributions: newContributions.length,
  };
  const offered = totalRecords(countRecords(incoming));
  const addedTotal = totalRecords(added);

  return {
    data: {
      ...current,
      transactions: [...current.transactions, ...newTransactions],
      budgets: [...current.budgets, ...newBudgets],
      recurringSchedules: [...current.recurringSchedules, ...newSchedules],
      savingsGoals: [...current.savingsGoals, ...newGoals],
      goalContributions: [...current.goalContributions, ...newContributions],
    },
    added,
    skipped: offered - addedTotal,
  };
}
