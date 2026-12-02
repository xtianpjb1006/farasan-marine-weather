import type { Cache } from "./weather";

// Raw API responses in IndexedDB. If IndexedDB is unavailable (private mode), fall back to memory.
const DB = "farasan-weather", STORE = "chunks";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export function idbCache(): Cache {
  const mem = new Map<string, { at: number; data: unknown }>();
  const db = open().catch(() => null);
  const tx = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> => {
    const d = await db;
    if (!d) return undefined;
    return new Promise((res, rej) => {
      const q = f(d.transaction(STORE, mode).objectStore(STORE));
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  };
  return {
    async get(k) {
      return mem.get(k) ?? (await tx("readonly", (s) => s.get(k)));
    },
    async set(k, v) {
      mem.set(k, v);
      await tx("readwrite", (s) => s.put(v, k)).catch(() => undefined);
    },
  };
}
