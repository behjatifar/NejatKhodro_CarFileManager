/**
 * CSV export and import for the three file kinds. Pure functions: no DOM, no storage.
 *
 * Export writes one CSV per kind from the column schema in `config/fields.ts`.
 * Import parses a file, validates every row, and builds a plan (new / updated / unchanged /
 * invalid) that the UI previews before anything is written. Merge rule: records are matched
 * by `id`, and the one with the newer `updatedAt` wins (ties keep the local record).
 */
import {
  CALENDAR_LABELS,
  CLOSE_REASON_LABELS,
  CSV_COLUMNS,
  FILE_STATUS_LABELS,
  KIND_LABELS,
  type CsvColumn,
} from "../config/fields";
import { normalizeText, toLatinDigits } from "./normalize";
import { isValidMobile, normalizePhone } from "./phone";
import { normalizeRecord } from "./records";
import type { Calendar, CloseReason, FileRecord, FileStatus, Kind } from "../types/file";

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const YES = "بله";
const NO = "خیر";

// Cells starting with these characters could be run as formulas by spreadsheet apps.
// Text cells get one leading apostrophe; import removes it again (lossless round trip).
const FORMULA_START = /^'*[=+\-@\t\r]/;
const GUARDED_START = /^'+[=+\-@\t\r]/;

/** Quotes a cell when it contains a comma, quote or line break. */
function escapeCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function serializeCell(record: FileRecord, column: CsvColumn): string {
  const value = record[column.key];
  switch (column.type) {
    case "kind":
      return KIND_LABELS[record.kind];
    case "int":
      return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
    case "bool":
      return value ? YES : NO;
    case "calendar":
      return CALENDAR_LABELS[value as Calendar] ?? "";
    case "fileStatus":
      return FILE_STATUS_LABELS[value as FileStatus] ?? "";
    case "closeReason":
      return value ? (CLOSE_REASON_LABELS[value as CloseReason] ?? "") : "";
    case "iso":
      return typeof value === "string" ? value : "";
    default: {
      const text = String(value ?? "");
      return FORMULA_START.test(text) ? `'${text}` : text;
    }
  }
}

const timeOf = (iso: string): number => {
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? 0 : time;
};

/**
 * Builds the CSV text (without BOM) for one kind: Persian header row, then one row per record,
 * oldest first. Money columns are integers in million toman, booleans are «بله»/«خیر».
 */
export function buildCsv(kind: Kind, records: readonly FileRecord[]): string {
  const columns = CSV_COLUMNS[kind];
  const header = columns.map((column) => escapeCell(column.header)).join(",");
  const rows = records
    .filter((record) => record.kind === kind)
    .sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt))
    .map((record) => columns.map((column) => escapeCell(serializeCell(record, column))).join(","));
  return `${[header, ...rows].join("\r\n")}\r\n`;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

/** Guesses the delimiter from the first record: Excel in some locales writes `;` instead of `,`. */
function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const char of text) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (char === "\n" || char === "\r")) break;
    else if (!inQuotes && char in counts) counts[char] += 1;
  }
  const best = Object.keys(counts).reduce((a, b) => (counts[b] > counts[a] ? b : a), ",");
  return counts[best] > 0 ? best : ",";
}

/**
 * RFC 4180 parser: quoted cells, doubled quotes, line breaks inside quotes, CRLF or LF.
 * Strips a leading BOM. Throws when a quote is never closed.
 */
export function parseCsv(text: string, delimiter = ","): string[][] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (inQuotes) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else inQuotes = false;
    } else if (char === '"' && cell === "") {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (inQuotes) throw new Error("Unterminated quote in CSV");
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Cell parsing
// ---------------------------------------------------------------------------

/** label (or raw key) -> key, both normalized, so «شمسی» and «jalali» are accepted. */
function labelLookup<T extends string>(labels: Record<T, string>): Map<string, T> {
  const lookup = new Map<string, T>();
  (Object.keys(labels) as T[]).forEach((key) => {
    lookup.set(normalizeText(labels[key]), key);
    lookup.set(normalizeText(key), key);
  });
  return lookup;
}

const CALENDAR_LOOKUP = labelLookup<Calendar>(CALENDAR_LABELS);
const STATUS_LOOKUP = labelLookup<FileStatus>(FILE_STATUS_LABELS);
const REASON_LOOKUP = labelLookup<CloseReason>(CLOSE_REASON_LABELS);
const KIND_LOOKUP = labelLookup<Kind>(KIND_LABELS);

const TRUE_WORDS = new Set([YES, "بلی", "yes", "true", "1"].map(normalizeText));
const FALSE_WORDS = new Set([NO, "no", "false", "0", ""].map(normalizeText));

/** Text columns that are trimmed on import, matching what the form does on save. */
const TRIMMED_KEYS = new Set<string>(["id", "customer", "phone", "city", "owner", "source", "cancelReason"]);

interface CellResult {
  /** `undefined` means "leave the default". */
  value?: unknown;
  error?: string;
}

function parseCell(column: CsvColumn, raw: string, kind: Kind): CellResult {
  const bad = (what: string): CellResult => ({ error: `«${column.header}»: ${what}` });

  switch (column.type) {
    case "text": {
      const text = GUARDED_START.test(raw) ? raw.slice(1) : raw;
      return { value: TRIMMED_KEYS.has(column.key) ? text.trim() : text };
    }
    case "int": {
      const digits = toLatinDigits(raw).replace(/[\s,٬]/g, "");
      if (digits === "") return { value: null };
      if (!/^\d+$/.test(digits) || !Number.isSafeInteger(Number(digits))) return bad("عدد صحیح معتبر نیست");
      return { value: Number(digits) };
    }
    case "bool": {
      const word = normalizeText(raw);
      if (TRUE_WORDS.has(word)) return { value: true };
      if (FALSE_WORDS.has(word)) return { value: false };
      return bad("فقط «بله» یا «خیر» مجاز است");
    }
    case "calendar": {
      if (raw.trim() === "") return {};
      const calendar = CALENDAR_LOOKUP.get(normalizeText(raw));
      return calendar ? { value: calendar } : bad("فقط «شمسی» یا «میلادی» مجاز است");
    }
    case "fileStatus": {
      if (raw.trim() === "") return { value: "active" as FileStatus };
      const status = STATUS_LOOKUP.get(normalizeText(raw));
      return status ? { value: status } : bad("فقط «در جریان» یا «خاتمه یافته» مجاز است");
    }
    case "closeReason": {
      if (raw.trim() === "") return {};
      const reason = REASON_LOOKUP.get(normalizeText(raw));
      return reason ? { value: reason } : bad("دلیل خاتمه شناخته نشد");
    }
    case "iso": {
      if (raw.trim() === "") return {};
      const date = new Date(raw.trim());
      return Number.isNaN(date.getTime()) ? bad("تاریخ معتبر نیست") : { value: date.toISOString() };
    }
    case "kind": {
      if (raw.trim() === "") return {};
      return KIND_LOOKUP.get(normalizeText(raw)) === kind ? {} : bad("نوع پرونده با این بخش نمی‌خواند");
    }
    default:
      return {};
  }
}

// ---------------------------------------------------------------------------
// Import plan
// ---------------------------------------------------------------------------

/** One rejected row: its row number in the file and the reasons. */
export interface CsvRowIssue {
  line: number;
  reasons: string[];
}

/** Result of analysing a CSV file; nothing is written until the user confirms. */
export interface CsvImportPlan {
  kind: Kind;
  /** Non-empty data rows found (header excluded). */
  rowCount: number;
  /** Records whose `id` is not stored yet. */
  toAdd: FileRecord[];
  /** Records whose `updatedAt` is newer than the stored one. */
  toUpdate: FileRecord[];
  /** Valid rows skipped because the stored record is the same or newer. */
  unchanged: number;
  /** Rows dropped because the same `id` appears again later/earlier in the file with a newer copy. */
  duplicatesInFile: number;
  invalid: CsvRowIssue[];
  /** Header cells that match no column of this kind (ignored). */
  unknownColumns: string[];
  /** Set when the file cannot be imported at all (empty, unreadable, required column missing). */
  fatal?: string;
}

type ParsedRow = { record: FileRecord | null; reasons: string[] };

function parseRow(kind: Kind, columns: CsvColumn[], index: Map<CsvColumn, number>, cells: string[]): ParsedRow {
  const reasons: string[] = [];
  // Built dynamically by column key; the result is checked and completed by normalizeRecord below.
  const values: Record<string, unknown> = {};

  for (const column of columns) {
    const at = index.get(column);
    if (at === undefined) continue;
    const parsed = parseCell(column, cells[at] ?? "", kind);
    if (parsed.error) reasons.push(parsed.error);
    else if (parsed.value !== undefined) values[column.key] = parsed.value;
  }

  const id = String(values.id ?? "");
  if (!id) reasons.push("شناسه خالی است");
  else if (id.length > 100) reasons.push("شناسه خیلی طولانی است");
  if (!String(values.customer ?? "")) reasons.push("نام مشتری خالی است");

  const phone = String(values.phone ?? "");
  if (phone) {
    if (isValidMobile(phone)) values.phone = normalizePhone(phone);
    else reasons.push("شماره تماس معتبر نیست");
  }

  const reversed = (from: string, to: string) =>
    typeof values[from] === "number" && typeof values[to] === "number" && (values[from] as number) > (values[to] as number);
  if (reversed("yearFrom", "yearTo")) reasons.push("«از سال» از «تا سال» بزرگ‌تر است");
  if (reversed("budgetFrom", "budgetTo")) reasons.push("حداقل بودجه از حداکثر بیشتر است");
  if (reversed("salePriceFrom", "salePriceTo")) reasons.push("کف قیمت از سقف قیمت بیشتر است");

  if (values.fileStatus === "closed") {
    if (!values.closeReason) reasons.push("برای فایل خاتمه‌یافته «دلیل خاتمه» لازم است");
    else if (values.closeReason === "contract" && !values.commission) {
      reasons.push("برای «قرارداد بسته شد» کمیسیون لازم است");
    }
  } else {
    delete values.closeReason;
    delete values.commission;
  }
  if (values.fileStatus !== "closed" || values.closeReason !== "cancelled" || !values.cancelReason) {
    delete values.cancelReason;
  }

  if (reasons.length > 0) return { record: null, reasons };
  return { record: normalizeRecord({ ...values, id, kind } as Partial<FileRecord> & Pick<FileRecord, "id" | "kind">), reasons };
}

/**
 * Parses and validates `text` and decides, per record, whether it is new, an update or
 * skippable, against the `existing` records. Never writes anything.
 */
export function planCsvImport(kind: Kind, text: string, existing: readonly FileRecord[]): CsvImportPlan {
  const plan: CsvImportPlan = {
    kind,
    rowCount: 0,
    toAdd: [],
    toUpdate: [],
    unchanged: 0,
    duplicatesInFile: 0,
    invalid: [],
    unknownColumns: [],
  };

  let rows: string[][];
  try {
    rows = parseCsv(text, detectDelimiter(text));
  } catch {
    return { ...plan, fatal: "فایل CSV معتبر نیست (گیومه بسته نشده است)" };
  }

  // Keep the original row number (as a spreadsheet shows it) for error messages.
  const numbered = rows
    .map((cells, position) => ({ cells, line: position + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));
  if (numbered.length === 0) return { ...plan, fatal: "فایل خالی است" };

  const columns = CSV_COLUMNS[kind];
  const lookup = new Map<string, CsvColumn>();
  columns.forEach((column) => {
    lookup.set(normalizeText(column.header), column);
    lookup.set(normalizeText(column.key), column);
  });

  // Headers may be Persian labels or raw keys («id», «customer»).
  const index = new Map<CsvColumn, number>();
  numbered[0].cells.forEach((cell, position) => {
    const name = cell.trim();
    if (!name) return;
    const column = lookup.get(normalizeText(name));
    if (column && !index.has(column)) index.set(column, position);
    else plan.unknownColumns.push(name);
  });

  const missing = columns.filter((column) => (column.key === "id" || column.key === "customer") && !index.has(column));
  if (missing.length > 0) {
    return { ...plan, fatal: `ستون لازم پیدا نشد: ${missing.map((column) => `«${column.header}»`).join("، ")}` };
  }

  const dataRows = numbered.slice(1);
  plan.rowCount = dataRows.length;

  // Same id twice in one file: keep the newer copy (a later row wins ties).
  const byId = new Map<string, { record: FileRecord; line: number }>();
  for (const { cells, line } of dataRows) {
    const { record, reasons } = parseRow(kind, columns, index, cells);
    if (!record) {
      plan.invalid.push({ line, reasons });
      continue;
    }
    const previous = byId.get(record.id);
    if (previous) {
      plan.duplicatesInFile += 1;
      if (timeOf(record.updatedAt) < timeOf(previous.record.updatedAt)) continue;
    }
    byId.set(record.id, { record, line });
  }

  const stored = new Map(existing.map((record) => [record.id, record]));
  for (const { record, line } of byId.values()) {
    const current = stored.get(record.id);
    if (!current) plan.toAdd.push(record);
    else if (current.kind !== kind) {
      plan.invalid.push({ line, reasons: ["این شناسه متعلق به پرونده‌ای از بخش دیگری است"] });
    } else if (timeOf(record.updatedAt) > timeOf(current.updatedAt)) plan.toUpdate.push(record);
    else plan.unchanged += 1;
  }

  plan.invalid.sort((a, b) => a.line - b.line);
  return plan;
}
