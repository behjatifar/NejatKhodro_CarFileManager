import type { Calendar, CloseReason, FileRecord, FileStatus, Kind } from "../types/file";

export const KIND_LABELS: Record<Kind, string> = {
  buyers: "خریداران",
  sellers: "فروشندگان",
  vip: "VIP",
};

export const STATUS_FIELDS: Record<Kind, string[]> = {
  buyers: ["storyContentCreated", "transferredToFilesChannel", "purchaseConsultation",],
  sellers: ["storyContentCreated", "transferredToFilesChannel", "divarAd"],
  vip: ["storyContentCreated", "transferredToFilesChannel", "purchaseConsultation", "divarAd"],
};

export const STATUS_LABELS: Record<string, string> = {
  storyContentCreated: "استوری",
  transferredToFilesChannel: "کانال",
  purchaseConsultation: "مشاوره",
  divarAd: "دیوار",
};

export const CLOSE_REASON_LABELS: Record<CloseReason, string> = {
  contract: "قرارداد بسته شد",
  cancelled: "کنسل کرد",
  unresponsive: "پاسخگو نبود",
};

export const KIND_FIELDS: Record<Kind, string[]> = {
  buyers: ["requestCar", "yearFrom", "yearTo", "budgetFrom", "budgetTo"],
  sellers: ["saleCar", "saleYear", "mileage", "salePriceFrom", "salePriceTo"],
  vip: ["requestCar", "saleCar", "yearFrom", "yearTo", "saleYear", "budgetFrom", "budgetTo", "salePriceFrom", "salePriceTo"],
};

export const CALENDAR_LABELS: Record<Calendar, string> = { jalali: "شمسی", gregorian: "میلادی" };

export const FILE_STATUS_LABELS: Record<FileStatus, string> = { active: "در جریان", closed: "خاتمه یافته" };

// ---------------------------------------------------------------------------
// CSV column schema (single source of truth for export and import)
// ---------------------------------------------------------------------------

/** How a CSV cell is written and parsed. */
export type CsvColumnType = "text" | "int" | "bool" | "calendar" | "fileStatus" | "closeReason" | "iso" | "kind";

/** One CSV column: the record key, its Persian header and the cell type. */
export interface CsvColumn {
  key: keyof FileRecord;
  header: string;
  type: CsvColumnType;
}

const col = (key: keyof FileRecord, header: string, type: CsvColumnType = "text"): CsvColumn => ({ key, header, type });

const IDENTITY_COLUMNS: CsvColumn[] = [
  col("id", "شناسه"),
  col("kind", "نوع پرونده", "kind"),
  col("createdAt", "تاریخ ایجاد", "iso"),
  col("updatedAt", "آخرین ویرایش", "iso"),
  col("customer", "نام مشتری"),
  col("phone", "شماره تماس"),
  col("city", "شهر مشتری"),
];

const WANTED_COLUMNS: CsvColumn[] = [
  col("requestCar", "خودروی درخواستی"),
  col("wantedYearCalendar", "تقویم سال درخواستی", "calendar"),
  col("yearFrom", "از سال", "int"),
  col("yearTo", "تا سال", "int"),
  col("budgetFrom", "بودجه از (میلیون تومان)", "int"),
  col("budgetTo", "بودجه تا (میلیون تومان)", "int"),
  col("wantedColor", "رنگ مورد نظر"),
  col("wantedInspection", "وضعیت کارشناسی مورد نظر"),
];

const SALE_COLUMNS: CsvColumn[] = [
  col("saleCar", "خودروی فروشی"),
  col("saleYearCalendar", "تقویم سال ساخت", "calendar"),
  col("saleYear", "سال ساخت", "int"),
  col("mileage", "کارکرد (کیلومتر)", "int"),
  col("color", "رنگ"),
  col("salePriceFrom", "کف قیمت (میلیون تومان)", "int"),
  col("salePriceTo", "سقف قیمت (میلیون تومان)", "int"),
  col("inspection", "وضعیت کارشناسی"),
];

const OWNER_COLUMNS: CsvColumn[] = [col("owner", "مسئول فایل"), col("source", "مبدا فایل")];

const TOGGLE_HEADERS: Record<string, string> = {
  storyContentCreated: "تولید محتوا انجام شده",
  transferredToFilesChannel: "انتقال به کانال فایل‌ها",
  purchaseConsultation: "مشاوره خرید",
  divarAd: "آگهی دیوار",
};

const CLOSING_COLUMNS: CsvColumn[] = [
  col("notes", "یادداشت"),
  col("fileStatus", "وضعیت فایل", "fileStatus"),
  col("closeReason", "دلیل خاتمه", "closeReason"),
  col("commission", "کمیسیون (میلیون تومان)", "int"),
  col("closeReason", "دلیل خاتمه", "closeReason"),
  col("cancelReason", "علت کنسل شدن"),
];

/** Toggle columns of a kind, taken from STATUS_FIELDS so the toggle list stays defined once. */
const toggleColumns = (kind: Kind): CsvColumn[] =>
  STATUS_FIELDS[kind].map((key) => col(key as keyof FileRecord, TOGGLE_HEADERS[key] ?? key, "bool"));

/** Ordered CSV columns per kind (VIP lists the car for sale first, like the share text). */
export const CSV_COLUMNS: Record<Kind, CsvColumn[]> = {
  buyers: [...IDENTITY_COLUMNS, ...WANTED_COLUMNS, ...OWNER_COLUMNS, ...toggleColumns("buyers"), ...CLOSING_COLUMNS],
  sellers: [...IDENTITY_COLUMNS, ...SALE_COLUMNS, ...OWNER_COLUMNS, ...toggleColumns("sellers"), ...CLOSING_COLUMNS],
  vip: [
    ...IDENTITY_COLUMNS,
    ...SALE_COLUMNS,
    ...WANTED_COLUMNS,
    ...OWNER_COLUMNS,
    ...toggleColumns("vip"),
    ...CLOSING_COLUMNS,
  ],
};
