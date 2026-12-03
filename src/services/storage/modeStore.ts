import { STORAGE_KEYS } from '../../constants/storageKeys';

/** Which data set the app shows. Personal is the default for every visitor. */
export type DataMode = 'personal' | 'demo';

/** Remembers the chosen mode between visits. Never throws. */
export interface ModeStore {
  read(): DataMode;
  write(mode: DataMode): void;
}

export function createLocalModeStore({
  getStorage = () => window.localStorage,
  key = STORAGE_KEYS.mode,
}: { getStorage?: () => Storage; key?: string } = {}): ModeStore {
  return {
    read() {
      try {
        return getStorage().getItem(key) === 'demo' ? 'demo' : 'personal';
      } catch {
        return 'personal';
      }
    },
    write(mode) {
      try {
        // Personal is the default, so it needs no stored value.
        if (mode === 'demo') getStorage().setItem(key, mode);
        else getStorage().removeItem(key);
      } catch {
        // Storage blocked: the mode still applies until the page is closed.
      }
    },
  };
}

/** In-memory ModeStore for tests. */
export function createMemoryModeStore(initial: DataMode = 'personal') {
  let mode = initial;
  return {
    get mode() {
      return mode;
    },
    read: () => mode,
    write(next: DataMode) {
      mode = next;
    },
  } satisfies ModeStore & { readonly mode: DataMode };
}
