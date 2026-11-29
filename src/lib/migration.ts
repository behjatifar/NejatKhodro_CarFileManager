/**
 * One-time move of the records that older versions kept in this browser's IndexedDB
 * (lib/storage.ts) to the server. Pure planning plus two small IndexedDB helpers.
 */
import { deleteFile as deleteLocalFile, readAllFiles } from "./storage";
import type { FileRecord } from "../types/file";

export interface LocalMigration {
  /** Every record found in this browser. */
  local: FileRecord[];
  /** Not on the server yet. */
  toAdd: FileRecord[];
  /** On the server, but the local copy was edited later. */
  toUpdate: FileRecord[];
  /** On the server with the same or a newer edit: nothing to do. */
  skipped: number;
}

const timeOf = (iso: string): number => {
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? 0 : time;
};

/** Splits local records into add / update / skip against the server list. */
export function planLocalMigration(local: readonly FileRecord[], server: readonly FileRecord[]): LocalMigration {
  const byId = new Map(server.map((record) => [record.id, record]));
  const plan: LocalMigration = { local: [...local], toAdd: [], toUpdate: [], skipped: 0 };
  for (const record of local) {
    const remote = byId.get(record.id);
    if (!remote) plan.toAdd.push(record);
    else if (remote.kind === record.kind && timeOf(record.updatedAt) > timeOf(remote.updatedAt)) plan.toUpdate.push(record);
    else plan.skipped += 1;
  }
  return plan;
}

/** Reads this browser's old records; null when there are none or IndexedDB is unavailable. */
export async function findLocalMigration(server: readonly FileRecord[]): Promise<LocalMigration | null> {
  try {
    const local = await readAllFiles();
    return local.length > 0 ? planLocalMigration(local, server) : null;
  } catch {
    return null;
  }
}

/** Deletes the migrated records from this browser (call only after a fully successful push). */
export async function clearLocalFiles(records: readonly FileRecord[]): Promise<void> {
  for (const record of records) {
    try {
      await deleteLocalFile(record.id);
    } catch {
      /* a leftover row is harmless: it is skipped on the next check */
    }
  }
}
