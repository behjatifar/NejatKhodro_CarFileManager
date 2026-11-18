/**
 * The ONLY module that touches IndexedDB. One shared connection, one store `files`
 * (keyPath `id`, index `kind`). Every write resolves only after the transaction commits.
 * A future switch to the Go API should only need this file to change.
 */
import { normalizeRecord } from "./records";
import type { FileRecord } from "../types/file";

const DB_NAME = "car-files-db";
const STORE_NAME = "files";
// Bump together with a migration in onupgradeneeded whenever the schema changes.
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

/**
 * Asks the browser not to evict our data under storage pressure. Best effort only:
 * `false` is common (browsers decide silently) and does NOT mean storage is unusable.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** Opens (once) and returns the shared connection. Rejects when IndexedDB is unavailable. */
export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("kind", "kind", { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // Let a newer tab/version upgrade the database instead of being blocked by this connection.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    request.onblocked = () => reject(new Error("IndexedDB open blocked by another tab"));
  }).catch((error) => {
    dbPromise = null; // allow a retry on the next call
    throw error;
  });

  return dbPromise;
}

/** Runs one request inside a transaction and resolves with its result after the commit. */
async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const request = run(tx.objectStore(STORE_NAME));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export async function readAllFiles(): Promise<FileRecord[]> {
  const rows = await withStore<FileRecord[]>("readonly", (store) => store.getAll());
  return (rows ?? []).map((row) => normalizeRecord(row));
}

export async function saveFile(record: FileRecord): Promise<void> {
  await withStore("readwrite", (store) => store.put(record));
}

/** Writes many records in one transaction (used by CSV import). */
export async function saveFiles(records: FileRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    records.forEach((record) => store.put(record));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save files"));
    tx.onabort = () => reject(tx.error ?? new Error("Failed to save files"));
  });
}

export async function deleteFile(id: string): Promise<void> {
  await withStore("readwrite", (store) => store.delete(id));
}
