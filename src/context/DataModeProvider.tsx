import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { STORAGE_KEYS } from '../constants/storageKeys';
import type { DataRepository } from '../services/storage/DataRepository';
import { createLocalStorageRepository } from '../services/storage/localStorageRepository';
import type { DataMode, ModeStore } from '../services/storage/modeStore';
import { createLocalModeStore } from '../services/storage/modeStore';
import { generateDemoData } from '../shared/demo/demoData';
import { AppDataProvider } from './AppDataProvider';
import type { DataModeState } from './dataModeContext';
import { DataModeContext } from './dataModeContext';

const defaultPersonal = createLocalStorageRepository();
const defaultDemo = createLocalStorageRepository({
  key: STORAGE_KEYS.demo,
  backupPrefix: STORAGE_KEYS.demoBackupPrefix,
});
const defaultModeStore = createLocalModeStore();
const systemClock = () => new Date();

interface DataModeProviderProps {
  children: ReactNode;
  /** Your own records. Injectable for tests. */
  personalRepository?: DataRepository;
  /** The fictional demo records, stored separately. Injectable for tests. */
  demoRepository?: DataRepository;
  modeStore?: ModeStore;
  clock?: () => Date;
}

/**
 * Chooses which data set the app shows. Each mode has its own repository,
 * and switching remounts the data provider on the other one, so nothing
 * done in one mode can ever be written to the other's storage.
 * The first visit to demo mode generates the demo data.
 */
export function DataModeProvider({
  children,
  personalRepository = defaultPersonal,
  demoRepository = defaultDemo,
  modeStore = defaultModeStore,
  clock = systemClock,
}: DataModeProviderProps) {
  const [mode, setModeState] = useState<DataMode>(() => modeStore.read());
  // Switching remounts the page, so focus is put back on the control that
  // did it (marked data-restore-focus), or on the main content if it's gone.
  const focusAfterSwitch = useRef<string | null>(null);

  useEffect(() => {
    const key = focusAfterSwitch.current;
    if (key === null) return;
    focusAfterSwitch.current = null;
    const target =
      document.querySelector<HTMLElement>(`[data-restore-focus="${key}"]`) ??
      document.getElementById('main-content');
    target?.focus();
  }, [mode]);

  const value = useMemo<DataModeState>(
    () => ({
      mode,
      setMode: (next) => {
        if (next === mode) return;
        const active = document.activeElement;
        focusAfterSwitch.current =
          (active instanceof HTMLElement ? active.dataset.restoreFocus : undefined) ?? '';
        modeStore.write(next);
        setModeState(next);
      },
    }),
    [mode, modeStore],
  );

  return (
    <DataModeContext value={value}>
      <AppDataProvider
        key={mode}
        repository={mode === 'demo' ? demoRepository : personalRepository}
        clock={clock}
        {...(mode === 'demo' ? { createInitialData: generateDemoData } : {})}
      >
        {children}
      </AppDataProvider>
    </DataModeContext>
  );
}
