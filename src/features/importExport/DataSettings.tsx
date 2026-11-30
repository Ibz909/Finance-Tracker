import { Database, Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { useAppData, useClock } from '../../hooks/useAppData';
import { useToast } from '../../hooks/useToast';
import { useTransactionActions } from '../../hooks/useTransactionActions';
import { SettingRow, SettingsSection } from '../settings/SettingsLayout';
import { todayIsoDate } from '../../utils/dates';
import { downloadTextFile, exportFileName } from './download';
import type { ImportDialogState } from './ImportDialog';
import { ImportDialog } from './ImportDialog';
import { MAX_IMPORT_BYTES, planImport } from './importPlan';
import { transactionsToCsv } from './transactionCsv';

/** "116 transactions, 5 budgets and 2 savings goals are stored in this browser." */
function storedSummary(counts: readonly (readonly [number, string])[]): string {
  const parts = counts
    .filter(([n]) => n > 0)
    .map(([n, noun]) => `${String(n)} ${noun}${n === 1 ? '' : 's'}`);
  if (parts.length === 0) return 'Nothing is stored in this browser yet.';
  const list =
    parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}` : parts[0];
  const total = counts.reduce((sum, [n]) => sum + n, 0);
  return `${list ?? ''} ${total === 1 ? 'is' : 'are'} stored in this browser.`;
}

/** Settings section for exporting all transactions and importing a CSV file. */
export function DataSettings() {
  const { transactions, budgets, recurringSchedules, savingsGoals } = useAppData();
  const { importTransactions } = useTransactionActions();
  const { showToast } = useToast();
  const clock = useClock();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<ImportDialogState>({ status: 'closed' });

  async function handleFile(file: File) {
    if (file.size > MAX_IMPORT_BYTES) {
      setDialog({
        status: 'error',
        fileName: file.name,
        error: 'The file is larger than 1 MB. Split it into smaller files and import each one.',
      });
      return;
    }
    const text = await file.text();
    const result = planImport(text, transactions);
    setDialog(
      result.ok
        ? { status: 'preview', fileName: file.name, plan: result.plan }
        : { status: 'error', fileName: file.name, error: result.error },
    );
  }

  return (
    <>
      <SettingsSection
        id="import-export"
        title="Your data"
        icon={Database}
        description={storedSummary([
          [transactions.length, 'transaction'],
          [budgets.length, 'budget'],
          [recurringSchedules.length, 'recurring item'],
          [savingsGoals.length, 'savings goal'],
        ])}
      >
        <SettingRow
          title="Export transactions"
          description="Download every transaction as a CSV file, for a backup or a spreadsheet."
        >
          <Button
            variant="secondary"
            disabled={transactions.length === 0}
            onClick={() => {
              downloadTextFile(
                exportFileName(todayIsoDate(clock())),
                transactionsToCsv(transactions),
              );
              showToast(`Exported ${String(transactions.length)} transactions`);
            }}
          >
            <Download aria-hidden="true" className="size-4" />
            Export all transactions
          </Button>
        </SettingRow>
        <SettingRow
          title="Import transactions"
          description="Add transactions from a CSV file. You’ll see a preview before anything is added."
          detail={
            <p className="mt-1 text-xs text-muted-foreground">
              Columns: Date, Type, Amount, Category, Description and, optionally, Notes.
            </p>
          }
        >
          <Button
            variant="secondary"
            onClick={() => {
              fileInput.current?.click();
            }}
          >
            <Upload aria-hidden="true" className="size-4" />
            Import from CSV
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            aria-label="Choose a CSV file to import"
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Reset so choosing the same file again still triggers a change.
              event.target.value = '';
              if (file) void handleFile(file);
            }}
          />
        </SettingRow>
      </SettingsSection>
      <ImportDialog
        state={dialog}
        onCancel={() => {
          setDialog({ status: 'closed' });
        }}
        onConfirm={(plan) => {
          const result = importTransactions(plan.ready);
          setDialog({ status: 'closed' });
          showToast(
            result.ok
              ? `Imported ${String(plan.ready.length)} transaction${plan.ready.length === 1 ? '' : 's'}`
              : 'Nothing was imported because some rows were invalid',
          );
        }}
      />
    </>
  );
}
