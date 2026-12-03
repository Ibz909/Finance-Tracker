import { createContext } from 'react';
import type { DataMode } from '../services/storage/modeStore';

export interface DataModeState {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
}

export const DataModeContext = createContext<DataModeState | null>(null);
