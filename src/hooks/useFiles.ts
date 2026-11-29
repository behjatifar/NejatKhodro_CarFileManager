/**
 * The shared file list, backed by the server (lib/api.ts). It loads on mount, re-reads every
 * 15 seconds and when the tab regains focus, and replaces local state with the server's answer
 * after every write. Writes reject on failure so the caller can show a toast.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, createFile, deleteFile, listFiles, updateFile } from "../lib/api";
import { pushRecords, type PushResult } from "../lib/sync";
import type { FileRecord } from "../types/file";

const POLL_MS = 15_000;

export type ImportResult = Pick<PushResult, "added" | "updated" | "failed">;

export function useFiles() {
  const [records, setRecords] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  // The last refresh failed (offline, server down); the previous data stays on screen.
  const [syncError, setSyncError] = useState(false);

  const recordsRef = useRef<FileRecord[]>([]);
  const mounted = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  // Bumped after every local write, so a list fetched before that write is never applied over it.
  const generation = useRef(0);

  const commit = useCallback((next: FileRecord[]) => {
    recordsRef.current = next;
    setRecords(next);
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    const task = (async () => {
      try {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const startedAt = generation.current;
          const files = await listFiles();
          if (!mounted.current) return;
          if (generation.current === startedAt) {
            commit(files);
            break;
          }
        }
        setHasLoaded(true);
        setSyncError(false);
      } catch {
        if (mounted.current) setSyncError(true); // a 401 is handled globally by lib/api
      } finally {
        inFlight.current = null;
        if (mounted.current) setLoading(false);
      }
    })();
    inFlight.current = task;
    return task;
  }, [commit]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const replaceOne = useCallback(
    (saved: FileRecord) => {
      generation.current += 1;
      const exists = recordsRef.current.some((item) => item.id === saved.id);
      commit(exists ? recordsRef.current.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...recordsRef.current]);
    },
    [commit],
  );

  const removeLocal = useCallback(
    (id: string) => {
      generation.current += 1;
      commit(recordsRef.current.filter((item) => item.id !== id));
    },
    [commit],
  );

  /** Creates a file on the server and shows the server's copy. */
  const addRecord = useCallback(
    async (record: FileRecord) => {
      const saved = await createFile(record);
      replaceOne(saved);
      return saved;
    },
    [replaceOne],
  );

  /**
   * Saves a file with the version the user saw. On 409 the server's current copy replaces the
   * local one (and the error is rethrown); on 404 the file was deleted by someone else.
   */
  const updateRecord = useCallback(
    async (record: FileRecord) => {
      try {
        const saved = await updateFile(record);
        replaceOne(saved);
        return saved;
      } catch (error) {
        if (error instanceof ApiError && error.code === "version_conflict" && error.current) replaceOne(error.current);
        if (error instanceof ApiError && error.code === "not_found") removeLocal(record.id);
        throw error;
      }
    },
    [replaceOne, removeLocal],
  );

  /** Deletes for everyone. A file that is already gone (404) counts as deleted. */
  const removeRecord = useCallback(
    async (id: string) => {
      try {
        await deleteFile(id);
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "not_found")) throw error;
      }
      removeLocal(id);
    },
    [removeLocal],
  );

  /** CSV import / migration: creates new ids and updates known ones; never throws, reports counts. */
  const importRecords = useCallback(
    async (incoming: FileRecord[]): Promise<ImportResult> => {
      const known = new Map(recordsRef.current.map((record) => [record.id, record]));
      const { saved, added, updated, failed } = await pushRecords(incoming, known);
      if (saved.length > 0) {
        generation.current += 1;
        const byId = new Map(saved.map((record) => [record.id, record]));
        const current = recordsRef.current.map((record) => byId.get(record.id) ?? record);
        const present = new Set(current.map((record) => record.id));
        commit([...saved.filter((record) => !present.has(record.id)), ...current]);
      }
      return { added, updated, failed };
    },
    [commit],
  );

  const loadFailed = !loading && !hasLoaded;
  return { records, loading, loadFailed, syncError, refresh, addRecord, updateRecord, removeRecord, importRecords };
}
