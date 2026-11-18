/**
 * React state for the file list, backed by lib/storage. Write functions reject on failure
 * so the caller can show an error toast; state only changes after the write succeeded.
 */
import { useCallback, useEffect, useState } from "react";
import { deleteFile, readAllFiles, requestPersistentStorage, saveFile } from "../lib/storage";
import type { FileRecord } from "../types/file";

export function useFiles() {
  const [records, setRecords] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  // True only when IndexedDB itself cannot be used (e.g. private mode), not when persist() is denied.
  const [storageBlocked, setStorageBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    void requestPersistentStorage();

    readAllFiles()
      .then((data) => {
        if (active) setRecords(data);
      })
      .catch(() => {
        if (active) setStorageBlocked(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const addRecord = useCallback(async (record: FileRecord) => {
    await saveFile(record);
    setRecords((previous) => [record, ...previous]);
  }, []);

  const updateRecord = useCallback(async (record: FileRecord) => {
    await saveFile(record);
    setRecords((previous) => previous.map((item) => (item.id === record.id ? record : item)));
  }, []);

  const removeRecord = useCallback(async (id: string) => {
    await deleteFile(id);
    setRecords((previous) => previous.filter((item) => item.id !== id));
  }, []);

  return { records, loading, storageBlocked, addRecord, updateRecord, removeRecord };
}
