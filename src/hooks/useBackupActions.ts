import { useMemo } from 'react';
import type { RecordCounts } from '../features/importExport/backup';
import { mergeAppData, replaceAppData } from '../features/importExport/backup';
import type { AppData } from '../models/appData';
import { nowIsoDateTime, todayIsoDate } from '../utils/dates';
import { useAppData, useAppDispatch, useClock } from './useAppData';

export type RestoreMode = 'replace' | 'merge';

/** Restores a validated backup, replacing your own records or adding to them. */
export function useBackupActions() {
  const current = useAppData();
  const dispatch = useAppDispatch();
  const clock = useClock();

  return useMemo(
    () => ({
      restore: (
        incoming: AppData,
        mode: RestoreMode,
      ): { added: RecordCounts | null; skipped: number } => {
        const date = clock();
        const time = { today: todayIsoDate(date), now: nowIsoDateTime(date) };
        if (mode === 'replace') {
          dispatch({ type: 'dataRestored', data: replaceAppData(current, incoming), ...time });
          return { added: null, skipped: 0 };
        }
        const merged = mergeAppData(current, incoming);
        dispatch({ type: 'dataRestored', data: merged.data, ...time });
        return { added: merged.added, skipped: merged.skipped };
      },
    }),
    [current, dispatch, clock],
  );
}
