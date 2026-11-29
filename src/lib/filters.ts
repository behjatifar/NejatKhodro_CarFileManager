/**
 * Pure search / filter / sort logic for the list screens (no DOM, no storage).
 */
import { parseBillionInput } from "./money";
import { normalizeText } from "./normalize";
import { STATUS_FIELDS } from "../config/fields";
import type { FileRecord, Kind, SearchBy } from "../types/file";

/** Jalali date of a record, e.g. «۱۴۰۵/۰۸/۲۳» (used for date search and display). */
export function normalizeRecordDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Price search: `search` is in BILLIONS (same as the input), records store million toman.
 * Matches when the value falls inside the budget range or the sale-price range.
 * Model years are deliberately NOT considered prices.
 */
export function matchPriceContains(record: FileRecord, search: string): boolean {
  const query = parseBillionInput(search);
  if (query === null || query <= 0) return false;

  const ranges: Array<[number | null, number | null]> = [
    [record.budgetFrom, record.budgetTo],
    [record.salePriceFrom, record.salePriceTo],
  ];

  return ranges.some(([from, to]) => {
    if (from === null && to === null) return false;
    const a = from ?? to ?? 0;
    const b = to ?? from ?? 0;
    return query >= Math.min(a, b) && query <= Math.max(a, b);
  });
}

// NOTE: filters are still keyed by their Persian labels; moving them to ids is a later cleanup.
export function matchesFilter(record: FileRecord, filter: string): boolean {
  const active = record.fileStatus === "active";
  if (filter === "همه") return true;
  if (filter === "تولید محتوا نشده") return active && !record.storyContentCreated;
  if (filter === "انتقال نیافته به کانال") return active && !record.transferredToFilesChannel;
  // The follow-up counter was removed, so "in follow-up" now simply means the file is still open.
  if (filter === "در حال پیگیری") return active;
  if (filter === "خاتمه یافته") return record.fileStatus === "closed";
  return true;
}

export function matchesSearch(record: FileRecord, searchBy: SearchBy, search: string): boolean {
  if (!search.trim()) return true;

  if (searchBy === "price") return matchPriceContains(record, search);

  const query = normalizeText(search);
  if (searchBy === "customer") return normalizeText(record.customer).includes(query);
  if (searchBy === "car") return normalizeText(`${record.requestCar} ${record.saleCar}`).includes(query);
  return normalizeText(normalizeRecordDate(record.createdAt)).includes(query);
}

/** Newest first (by createdAt). Returns a new array. */
export function sortByNewest(records: FileRecord[]): FileRecord[] {
  return [...records].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function filterRecords(records: FileRecord[], kind: Kind, filter: string, searchBy: SearchBy, search: string): FileRecord[] {
  return sortByNewest(
    records
      .filter((record) => record.kind === kind)
      .filter((record) => matchesFilter(record, filter))
      .filter((record) => matchesSearch(record, searchBy, search)),
  );
}

/** Number of ticked status toggles that apply to the record's kind (for the card badge). */
export function getStatusSummary(record: FileRecord): number {
  const fields = STATUS_FIELDS[record.kind] ?? [];
  return fields.filter((field) => Boolean(record[field as keyof FileRecord])).length;
}
