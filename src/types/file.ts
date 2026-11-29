export type Kind = "buyers" | "sellers" | "vip";
export type Calendar = "jalali" | "gregorian";
export type FileStatus = "active" | "closed";
export type CloseReason = "contract" | "cancelled" | "unresponsive";
export type SearchBy = "customer" | "car" | "price" | "date";

/** Author reference sent by the server (null when that user was deleted). */
export interface UserRef {
  id: number;
  displayName: string;
}

export interface FileRecord {
  id: string;
  kind: Kind;
  createdAt: string;
  updatedAt: string;
  customer: string;
  phone: string;
  city: string;
  requestCar: string;
  wantedYearCalendar: Calendar;
  yearFrom: number | null;
  yearTo: number | null;
  budgetFrom: number | null;
  budgetTo: number | null;
  wantedColor: string;
  wantedInspection: string;
  saleCar: string;
  saleYearCalendar: Calendar;
  saleYear: number | null;
  mileage: number | null;
  color: string;
  salePriceFrom: number | null;
  salePriceTo: number | null;
  inspection: string;
  owner: string;
  source: string;
  storyContentCreated: boolean;
  transferredToFilesChannel: boolean;
  purchaseConsultation: boolean;
  divarAd: boolean;
  notes: string;
  fileStatus: FileStatus;
  closeReason?: CloseReason;
  commission?: number | null;
  /** Free-text reason, filled by the expert only when closeReason is "cancelled". */
  cancelReason?: string;
  /** Set by the server: increases on every save; sent back on update (optimistic lock). */
  version?: number;
  /** Set by the server only. */
  createdBy?: UserRef | null;
  updatedBy?: UserRef | null;
}

/** Editable part of a record: everything except identity and timestamps. */
export type FormState = Omit<FileRecord, "id" | "kind" | "createdAt" | "updatedAt">;

export interface CarEntry {
  brand: string;
  brandEn: string;
  models: string[];
}
