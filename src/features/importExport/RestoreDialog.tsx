import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import type { RestoreMode } from '../../hooks/useBackupActions';
import type { AppData } from '../../models/appData';
import { formatDisplayDate } from '../../utils/dates';
import { countRecords, describeCounts, totalRecords } from './backup';

export type RestoreDialogState =
  | { status: 'closed' }
  | { status: 'error'; fileName: string; error: string }
  | {
      status: 'preview';
      fileName: string;
      data: AppData;
      exportedAt: string | null;
      skippedRecords: number;
      problem: string | null;
    };

const plural = (n: number, word: string) =>
  `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;

const MODES = [
  {
    value: 'merge',
    label: 'Add to my data',
    description: 'Keeps everything you have and adds only records you don’t already have.',
  },
  {
    value: 'replace',
    label: 'Replace my data',
    description:
      'Deletes your current records and uses the backup’s instead. A backup of your current data is downloaded first.',
  },
] as const satisfies readonly { value: RestoreMode; label: string; description: string }[];

/**
 * Shows what a backup contains before anything changes, then restores it
 * by adding to your data (the default) or replacing it.
 */
export function RestoreDialog({
  state,
  onCancel,
  onConfirm,
}: {
  state: RestoreDialogState;
  onCancel: () => void;
  onConfirm: (data: AppData, mode: RestoreMode) => void;
}) {
  if (state.status !== 'preview') {
    return (
      <Dialog
        open={state.status === 'error'}
        onClose={onCancel}
        title="This file can’t be restored"
        description={state.status === 'error' ? state.fileName : undefined}
      >
        <p className="text-sm">{state.status === 'error' ? state.error : ''}</p>
        <div className="mt-6 flex justify-end">
          <Button variant="secondary" onClick={onCancel} data-autofocus>
            Close
          </Button>
        </div>
      </Dialog>
    );
  }
  return <RestorePreview state={state} onCancel={onCancel} onConfirm={onConfirm} />;
}

function RestorePreview({
  state,
  onCancel,
  onConfirm,
}: {
  state: Extract<RestoreDialogState, { status: 'preview' }>;
  onCancel: () => void;
  onConfirm: (data: AppData, mode: RestoreMode) => void;
}) {
  const [mode, setMode] = useState<RestoreMode>('merge');
  const counts = countRecords(state.data);
  const empty = totalRecords(counts) === 0;
  const made = state.exportedAt?.slice(0, 10);

  return (
    <Dialog open onClose={onCancel} title="Restore from backup" description={state.fileName}>
      <div className="space-y-4 text-sm">
        <p>
          {made ? `Made on ${formatDisplayDate(made)}. ` : ''}
          It contains {describeCounts(counts)}.
        </p>
        {state.problem && (
          <p className="flex gap-2 text-warning">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              {state.problem} {plural(state.skippedRecords, 'damaged record')} won’t be restored.
            </span>
          </p>
        )}

        {!empty && (
          <fieldset>
            <legend className="mb-2 font-medium">How should it be restored?</legend>
            <div className="space-y-2">
              {MODES.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer gap-3 rounded-md border border-border p-3 has-checked:border-input-border has-checked:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
                >
                  <input
                    type="radio"
                    name="restore-mode"
                    value={option.value}
                    checked={mode === option.value}
                    onChange={() => {
                      setMode(option.value);
                    }}
                    className="mt-0.5 accent-[var(--color-accent-fill)]"
                  />
                  <span>
                    <span className="block font-medium">{option.label}</span>
                    <span className="block text-muted-foreground">{option.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} data-autofocus>
          {empty ? 'Close' : 'Cancel'}
        </Button>
        {!empty && (
          <Button
            variant={mode === 'replace' ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm(state.data, mode);
            }}
          >
            {mode === 'replace' ? 'Replace my data' : 'Add to my data'}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
