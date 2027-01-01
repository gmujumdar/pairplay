import { createStore, del, get, set } from 'idb-keyval';
import { emptyPhone, phoneFromOldState } from '../store/groups';
import { newId } from '../store/ids';
import { emptyState, type AppState, type Phone } from '../store/types';

/** Where the app keeps its data. The real one uses IndexedDB; tests use memory. */
export interface Storage {
  load(): Promise<Phone>;
  save(phone: Phone): Promise<void>;
  /** Whether the browser agreed not to clear the data by itself. null = it didn't say. */
  isProtected(): Promise<boolean | null>;
}

/** All groups. A new name, so a tab still running the version before groups can't write over it. */
const KEY = 'phone';
/** Where the version before groups kept its data. Read once, then kept as a safety copy. */
const OLD_KEY = 'state';

/** Fills in anything missing from data saved before groups, so the app never breaks on it. */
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

/** The saved groups; or the data from before groups as the first group; or one empty group. */
export function firstLoad(saved: Phone | undefined, old: unknown): Phone {
  if (saved) return saved;
  return old ? phoneFromOldState(upgrade(old), newId()) : emptyPhone(newId());
}

export function browserStorage(): Storage {
  const store = createStore('pairplay', 'data');
  // Ask the browser not to clear our data when space runs low. Not all browsers agree.
  const asked: Promise<boolean | null> = navigator.storage?.persist?.().catch(() => null) ?? Promise.resolve(null);
  return {
    load: async () => {
      const saved = await get<Phone>(KEY, store);
      const phone = firstLoad(saved, saved ? null : await get(OLD_KEY, store));
      // Save straight away, so the first group keeps the same id from now on.
      if (!saved) await set(KEY, phone, store);
      return phone;
    },
    save: async (phone) => {
      await set(KEY, phone, store);
      // Once the group made from the old data is reset or deleted, its old copy must go too.
      if (phone.oldCopyGroupId === null) await del(OLD_KEY, store);
    },
    isProtected: () => asked,
  };
}

export function memoryStorage(initial: Phone = emptyPhone('g1')): Storage & { saved: Phone } {
  const box = { saved: initial };
  return {
    get saved() {
      return box.saved;
    },
    load: async () => structuredClone(box.saved),
    save: async (phone) => {
      box.saved = structuredClone(phone);
    },
    isProtected: async () => true,
  };
}
