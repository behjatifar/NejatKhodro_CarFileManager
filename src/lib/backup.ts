/**
 * Tracks when each kind was last exported and decides when to remind the user to back up.
 * The timestamps live in localStorage (tiny, non-critical); every access is guarded so a
 * blocked storage never breaks the app, it only disables the persistence of the reminder.
 */
import { normalizeRecordDate } from "./filters";
import type { FileRecord, Kind } from "../types/file";

const STORAGE_KEY = "car-files:last-export";
const REMINDER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const KINDS: Kind[] = ["buyers", "sellers", "vip"];

/** ISO time of the last CSV export, per kind. */
export type ExportTimes = Partial<Record<Kind, string>>;

/** Why the reminder is shown: nothing was ever exported, or the last export is too old. */
export type BackupReminder = "never" | "stale" | null;

/** Reads the stored export times; returns {} when missing, corrupt or storage is blocked. */
export function readExportTimes(): ExportTimes {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return {};
    const times: ExportTimes = {};
    KINDS.forEach((kind) => {
      const value = (parsed as Record<string, unknown>)[kind];
      if (typeof value === "string" && !Number.isNaN(Date.parse(value))) times[kind] = value;
    });
    return times;
  } catch {
    return {};
  }
}

/** Records an export of `kind` at `now` and returns the updated times (works even if saving fails). */
export function recordExport(kind: Kind, now: Date = new Date()): ExportTimes {
  const times: ExportTimes = { ...readExportTimes(), [kind]: now.toISOString() };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(times));
  } catch {
    /* the reminder simply resets on the next launch */
  }
  return times;
}

/** Most recent export time over all kinds, or null when nothing was exported yet. */
export function latestExport(times: ExportTimes): string | null {
  const stamps = KINDS.flatMap((kind) => (times[kind] ? [times[kind] as string] : []));
  if (stamps.length === 0) return null;
  return stamps.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
}

/**
 * A reminder is due when any kind that has records was never exported or last exported
 * more than 7 days ago. Nothing to back up (no records) means no reminder.
 */
export function getBackupReminder(
  records: readonly FileRecord[],
  times: ExportTimes,
  now: Date = new Date(),
): BackupReminder {
  const used = KINDS.filter((kind) => records.some((record) => record.kind === kind));
  const limit = now.getTime() - REMINDER_DAYS * DAY_MS;
  const stale = used.some((kind) => {
    const time = times[kind] ? Date.parse(times[kind] as string) : Number.NaN;
    return Number.isNaN(time) || time < limit;
  });
  if (!stale) return null;
  return latestExport(times) ? "stale" : "never";
}

/** «۱۴۰۵/۰۸/۳۰ ساعت ۱۶:۳۰» (Jalali date, local time). */
export function formatBackupTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
  return `${normalizeRecordDate(iso)} ساعت ${time}`;
}
