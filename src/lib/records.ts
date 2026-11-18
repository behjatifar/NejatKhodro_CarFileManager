/**
 * Record factories and normalization. Pure helpers: creating a record stamps id and
 * timestamps; reading from storage fills missing fields so old/partial rows never crash the UI.
 */
import type { FileRecord, FormState, Kind } from "../types/file";

/** Empty form values for a new file. */
export const DEFAULT_FORM: FormState = {
  customer: "",
  phone: "",
  city: "",
  requestCar: "",
  wantedYearCalendar: "jalali",
  yearFrom: null,
  yearTo: null,
  budgetFrom: null,
  budgetTo: null,
  wantedColor: "",
  wantedInspection: "",
  saleCar: "",
  saleYearCalendar: "jalali",
  saleYear: null,
  mileage: null,
  color: "",
  salePriceFrom: null,
  salePriceTo: null,
  inspection: "",
  owner: "",
  source: "",
  storyContentCreated: false,
  formFilled: false,
  transferredToFilesChannel: false,
  purchaseConsultation: false,
  divarAd: false,
  followUps: 0,
  notes: "",
  fileStatus: "active",
};

export function createEmptyForm(): FormState {
  return { ...DEFAULT_FORM };
}

/** crypto.randomUUID needs a secure context; fall back for plain http during local testing. */
export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Builds a new record from form values, stamping id and both timestamps. */
export function createRecord(kind: Kind, form: FormState, now: Date = new Date()): FileRecord {
  const iso = now.toISOString();
  return { ...DEFAULT_FORM, ...form, id: generateId(), kind, createdAt: iso, updatedAt: iso };
}

/** Applies edited form values to an existing record and refreshes updatedAt. */
export function applyForm(record: FileRecord, form: FormState, now: Date = new Date()): FileRecord {
  return { ...record, ...form, updatedAt: now.toISOString() };
}

/** Fills defaults for rows read from IndexedDB or CSV and clamps the follow-up counter. */
export function normalizeRecord(raw: Partial<FileRecord> & Pick<FileRecord, "id" | "kind">): FileRecord {
  const now = new Date().toISOString();
  const merged: FileRecord = {
    ...DEFAULT_FORM,
    ...raw,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
  return { ...merged, followUps: Math.max(0, Math.trunc(Number(merged.followUps) || 0)) };
}
