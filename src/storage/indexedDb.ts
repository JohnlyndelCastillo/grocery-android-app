import type { AppStateV2 } from "../domain/types";
import { APP_STATE_KEY, createLocalStorageAdapter, migrateState, type GroceryStorage } from "./storage";

export const IDB_NAME = "grocery-app-db";
export const IDB_STORE = "app-state";
export const IDB_VERSION = 1;
const DEFAULT_DEBOUNCE_MS = 150;

export interface IndexedDbGroceryStorage extends GroceryStorage {
  /** Loads persisted state from IndexedDB into the in-memory cache before first render. */
  hydrate(): Promise<void>;
  /** Immediately flushes any queued debounced write to IndexedDB. */
  flush(): Promise<void>;
}

function openDatabase(factory: IDBFactory, name: string, version: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, version);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed."));
  });
}

function readFromDb(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const store = tx.objectStore(IDB_STORE);
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed."));
  });
}

function writeToDb(db: IDBDatabase, key: string, value: AppStateV2): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed."));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted."));
  });
}

export interface CreateIndexedDbStorageOptions {
  fallback?: GroceryStorage;
  idbFactory?: IDBFactory | null;
  debounceMs?: number;
  dbName?: string;
}

/**
 * Write-through IndexedDB adapter behind the synchronous `GroceryStorage` interface.
 * - Reads are served synchronously from an in-memory cache populated by `hydrate()`.
 * - Writes update memory immediately and debounce async IndexedDB persistence, avoiding
 *   `localStorage` quota limits while keeping UI interactions instant.
 * - Falls back cleanly to `localStorage` if IndexedDB is unavailable or fails.
 */
export function createIndexedDbStorageAdapter(options: CreateIndexedDbStorageOptions = {}): IndexedDbGroceryStorage {
  const fallback = options.fallback ?? createLocalStorageAdapter();
  const idbFactory = options.idbFactory !== undefined
    ? options.idbFactory
    : (typeof indexedDB !== "undefined" ? indexedDB : null);
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const dbName = options.dbName ?? IDB_NAME;

  let cachedState: AppStateV2 | null = null;
  let db: IDBDatabase | null = null;
  let pendingState: AppStateV2 | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let loadNotice: string | null = null;

  async function ensureDb(): Promise<IDBDatabase | null> {
    if (db) return db;
    if (!idbFactory) return null;
    try {
      db = await openDatabase(idbFactory, dbName, IDB_VERSION);
      return db;
    } catch {
      return null;
    }
  }

  async function flush(): Promise<void> {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const toWrite = pendingState;
    if (!toWrite) return;
    pendingState = null;

    const handle = await ensureDb();
    if (!handle) return;
    try {
      await writeToDb(handle, APP_STATE_KEY, toWrite);
    } catch {
      // Fallback already received a best-effort write when data fits in localStorage.
    }
  }

  function scheduleWrite(state: AppStateV2): void {
    pendingState = state;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      void flush();
    }, debounceMs);
  }

  return {
    async hydrate() {
      const handle = await ensureDb();
      if (!handle) {
        cachedState = fallback.loadState();
        loadNotice = fallback.getLoadNotice?.() ?? null;
        return;
      }

      try {
        const stored = await readFromDb(handle, APP_STATE_KEY);
        const migrated = migrateState(stored);
        if (migrated) {
          cachedState = migrated;
          return;
        }
      } catch {
        // Fall through to localStorage recovery below.
      }

      // First run with IndexedDB (or unreadable record): seed from localStorage and migrate forward.
      const legacy = fallback.loadState();
      loadNotice = fallback.getLoadNotice?.() ?? null;
      cachedState = legacy;
      try {
        await writeToDb(handle, APP_STATE_KEY, legacy);
      } catch {
        // Ignore; subsequent saves will retry.
      }
    },

    flush,

    loadState() {
      if (cachedState) return cachedState;
      cachedState = fallback.loadState();
      loadNotice = fallback.getLoadNotice?.() ?? null;
      return cachedState;
    },

    saveState(state) {
      cachedState = state;
      // Keep localStorage mirrored while data fits; quota errors are swallowed by the adapter.
      fallback.saveState(state);
      if (idbFactory) scheduleWrite(state);
    },

    getLoadNotice() {
      return loadNotice ?? fallback.getLoadNotice?.() ?? null;
    },

    loadDailyBudget: () => fallback.loadDailyBudget(),
    saveDailyBudget: (amount) => fallback.saveDailyBudget(amount),
  };
}
