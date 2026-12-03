import { use } from 'react';
import { DataModeContext } from '../context/dataModeContext';

/** Whether the app is showing your own data or the fictional demo. */
export function useDataMode() {
  const value = use(DataModeContext);
  if (value === null) throw new Error('useDataMode must be used inside <DataModeProvider>');
  return value;
}
