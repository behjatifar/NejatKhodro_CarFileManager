/**
 * Pushes many records to the server (CSV import and the one-time local migration).
 * New ids are created, known ids are updated with the version the client holds.
 */
import { createFile, updateFile } from "./api";
import type { FileRecord } from "../types/file";

export interface PushResult {
  /** Server answers for the records that were saved. */
  saved: FileRecord[];
  added: number;
  updated: number;
  failed: number;
}

/** Runs `worker` over `items` with at most `size` calls in flight. */
async function runPool<T>(items: readonly T[], size: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await worker(item);
    }
  });
  await Promise.all(lanes);
}

/** `known` maps id to the server copy the client currently holds (for its version). Never throws. */
export async function pushRecords(
  incoming: readonly FileRecord[],
  known: ReadonlyMap<string, FileRecord>,
  concurrency = 4,
): Promise<PushResult> {
  const result: PushResult = { saved: [], added: 0, updated: 0, failed: 0 };
  await runPool(incoming, concurrency, async (record) => {
    try {
      const current = known.get(record.id);
      if (current) {
        result.saved.push(await updateFile({ ...record, version: current.version }));
        result.updated += 1;
      } else {
        result.saved.push(await createFile(record));
        result.added += 1;
      }
    } catch {
      result.failed += 1;
    }
  });
  return result;
}
