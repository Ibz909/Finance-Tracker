import { useMemo } from 'react';
import { useToast } from './useToast';
import { useDataMode } from './useDataMode';

/** Switches between your own data and the demo, with a confirming message. */
export function useDemoModeActions() {
  const { mode, setMode } = useDataMode();
  const { showToast } = useToast();

  return useMemo(
    () => ({
      demoOn: mode === 'demo',
      turnOnDemo: () => {
        setMode('demo');
        showToast('Demo mode on: showing fictional data');
      },
      turnOffDemo: () => {
        setMode('personal');
        showToast('Showing your own data');
      },
    }),
    [mode, setMode, showToast],
  );
}
