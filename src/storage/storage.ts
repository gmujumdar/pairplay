import { createStore, get, set } from 'idb-keyval';
import { emptyState, type AppState } from '../store/types';

/** Where the app keeps its data. The real one uses IndexedDB; tests use memory. */
export interface Storage {
  load(): Promise<AppState>;
  save(state: AppState): Promise<void>;
  /** Whether the browser agreed not to clear the data by itself. null = it didn't say. */
  isProtected(): Promise<boolean | null>;
}

const KEY = 'state';

/** Fills in anything missing from older saves, so the app never breaks on old data. */
export function upgrade(raw: unknown): AppState {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<AppState>;
  return {
    format: 1,
    players: Array.isArray(data.players) ? data.players : [],
    sessions: Array.isArray(data.sessions) ? data.sessions : [],
    currentSessionId: typeof data.currentSessionId === 'string' ? data.currentSessionId : null,
    settings: { ...base.settings, ...(data.settings ?? {}) },
    lastBackupAt: typeof data.lastBackupAt === 'string' ? data.lastBackupAt : null,
  };
}

export function browserStorage(): Storage {
  const store = createStore('pairplay', 'data');
  // Ask the browser not to clear our data when space runs low. Not all browsers agree.
  const asked: Promise<boolean | null> = navigator.storage?.persist?.().catch(() => null) ?? Promise.resolve(null);
  return {
    load: async () => upgrade(await get(KEY, store)),
    save: (state) => set(KEY, state, store),
    isProtected: () => asked,
  };
}

export function memoryStorage(initial: AppState = emptyState()): Storage & { saved: AppState } {
  const box = { saved: initial };
  return {
    get saved() {
      return box.saved;
    },
    load: async () => structuredClone(box.saved),
    save: async (state) => {
      box.saved = structuredClone(state);
    },
    isProtected: async () => true,
  };
}
