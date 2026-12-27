import { describe, expect, it, vi } from "vitest";
import { createIndexedDbStorageAdapter } from "../../src/storage/indexedDb";
import { APP_STATE_KEY, createLocalStorageAdapter, emptyState, migrateState } from "../../src/storage/storage";
import type { AppStateV2 } from "../../src/domain/types";

function makeMemoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

function makeFakeIdb(initial = new Map<string, unknown>()) {
  const store = new Map<string, unknown>(initial);
  const putCalls: unknown[] = [];

  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => ({}),
    transaction: () => {
      const tx: {
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
        onabort: (() => void) | null;
        error: Error | null;
        objectStore: () => {
          get: (key: string) => unknown;
          put: (value: unknown, key: string) => void;
        };
      } = {
        oncomplete: null,
        onerror: null,
        onabort: null,
        error: null,
        objectStore: () => ({
          get: (key: string) => {
            const req: { result: unknown; onsuccess: (() => void) | null; onerror: (() => void) | null; error: Error | null } = {
              result: undefined,
              onsuccess: null,
              onerror: null,
              error: null,
            };
            queueMicrotask(() => {
              req.result = store.get(key);
              req.onsuccess?.();
            });
            return req;
          },
          put: (value: unknown, key: string) => {
            putCalls.push(value);
            store.set(key, value);
            queueMicrotask(() => {
              tx.oncomplete?.();
            });
          },
        }),
      };
      return tx;
    },
  };

  const factory = {
    open: () => {
      const req: {
        result: typeof db;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
        error: Error | null;
      } = {
        result: db,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        error: null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  } as unknown as IDBFactory;

  return { factory, store, putCalls };
}

const sampleState = (name: string): AppStateV2 => ({
  schemaVersion: 2,
  stores: [],
  lists: [
    {
      id: "l1",
      name,
      storeId: null,
      items: [],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
      lastShoppedAt: null,
      archivedAt: null,
    },
  ],
  receipts: [],
  activeListId: "l1",
});

describe("migrateState", () => {
  it("normalizes valid v2 state and rejects invalid input", () => {
    const valid = sampleState("Groceries");
    expect(migrateState(valid)?.lists[0]?.name).toBe("Groceries");
    expect(migrateState({ schemaVersion: 99 })).toBeNull();
    expect(migrateState(null)).toBeNull();
  });
});

describe("createIndexedDbStorageAdapter", () => {
  it("falls back to localStorage when IndexedDB is unavailable", async () => {
    const mem = makeMemoryStore();
    mem.setItem(APP_STATE_KEY, JSON.stringify(sampleState("Fallback list")));
    const storage = createIndexedDbStorageAdapter({
      fallback: createLocalStorageAdapter(mem),
      idbFactory: null,
    });

    await storage.hydrate();
    expect(storage.loadState().lists[0]?.name).toBe("Fallback list");

    storage.saveState(sampleState("Updated"));
    expect(storage.loadState().lists[0]?.name).toBe("Updated");
    expect(JSON.parse(mem.getItem(APP_STATE_KEY)!).lists[0].name).toBe("Updated");
  });

  it("migrates localStorage data into IndexedDB on first hydrate", async () => {
    const mem = makeMemoryStore();
    mem.setItem(APP_STATE_KEY, JSON.stringify(sampleState("Legacy list")));
    const idb = makeFakeIdb();
    const storage = createIndexedDbStorageAdapter({
      fallback: createLocalStorageAdapter(mem),
      idbFactory: idb.factory,
    });

    await storage.hydrate();
    expect(storage.loadState().lists[0]?.name).toBe("Legacy list");
    expect((idb.store.get(APP_STATE_KEY) as AppStateV2).lists[0]?.name).toBe("Legacy list");
  });

  it("prefers IndexedDB state when already present", async () => {
    const mem = makeMemoryStore();
    mem.setItem(APP_STATE_KEY, JSON.stringify(sampleState("Old local")));
    const idb = makeFakeIdb(new Map([[APP_STATE_KEY, sampleState("New IDB")]]));
    const storage = createIndexedDbStorageAdapter({
      fallback: createLocalStorageAdapter(mem),
      idbFactory: idb.factory,
    });

    await storage.hydrate();
    expect(storage.loadState().lists[0]?.name).toBe("New IDB");
  });

  it("debounces writes and flushes immediately on flush()", async () => {
    vi.useFakeTimers();
    try {
      const mem = makeMemoryStore();
      const idb = makeFakeIdb();
      const storage = createIndexedDbStorageAdapter({
        fallback: createLocalStorageAdapter(mem),
        idbFactory: idb.factory,
        debounceMs: 200,
      });

      await storage.hydrate();
      const initialWrites = idb.putCalls.length;

      storage.saveState(sampleState("One"));
      storage.saveState(sampleState("Two"));
      storage.saveState(emptyState());
      expect(idb.putCalls.length).toBe(initialWrites);

      await storage.flush();
      expect(idb.putCalls.length).toBe(initialWrites + 1);
      expect((idb.store.get(APP_STATE_KEY) as AppStateV2).lists).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
