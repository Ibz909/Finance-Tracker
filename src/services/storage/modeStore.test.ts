import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../constants/storageKeys';
import { createLocalModeStore } from './modeStore';

afterEach(() => {
  localStorage.clear();
});

describe('createLocalModeStore', () => {
  it('starts in personal mode', () => {
    expect(createLocalModeStore().read()).toBe('personal');
  });

  it('remembers demo mode, and stores nothing for personal', () => {
    const store = createLocalModeStore();
    store.write('demo');
    expect(localStorage.getItem(STORAGE_KEYS.mode)).toBe('demo');
    expect(createLocalModeStore().read()).toBe('demo');

    store.write('personal');
    expect(localStorage.getItem(STORAGE_KEYS.mode)).toBeNull();
    expect(store.read()).toBe('personal');
  });

  it('treats anything unexpected as personal', () => {
    localStorage.setItem(STORAGE_KEYS.mode, 'something-else');
    expect(createLocalModeStore().read()).toBe('personal');
  });

  it('never throws when storage is blocked', () => {
    const blocked = createLocalModeStore({
      getStorage: () => {
        throw new DOMException('Blocked', 'SecurityError');
      },
    });
    expect(blocked.read()).toBe('personal');
    expect(() => {
      blocked.write('demo');
    }).not.toThrow();
  });
});
