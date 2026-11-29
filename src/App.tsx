import { useEffect, useMemo, useRef, useState } from "react";
import carsData from "./data/cars.json";
import { CLOSE_REASON_LABELS, STATUS_FIELDS, STATUS_LABELS } from "./config/fields";
import { useFiles } from "./hooks/useFiles";
import {
  formatBackupTime,
  latestExport,
  readExportTimes,
  recordExport,
  type BackupReminder,
  type ExportTimes,
} from "./lib/backup";
import { buildCsv, planCsvImport, type CsvImportPlan } from "./lib/csv";
import { csvFilename, downloadCsv } from "./lib/download";
import { useAuth } from "./hooks/useAuth";
import { BootScreen, ConnectionProblem, LoginScreen, ServerUnreachable } from "./LoginScreen";
import { ApiError, errorText, type ApiUser } from "./lib/api";
import { clearLocalFiles, findLocalMigration, type LocalMigration } from "./lib/migration";
import { filterRecords, getStatusSummary, normalizeRecordDate } from "./lib/filters";
import {
  formatBillionInput,
  formatMoney,
  formatRange,
  isBillionInputValid,
  parseBillionInput,
} from "./lib/money";
import { formatNumericLabel, normalizeText, toLatinDigits, toPersianDigits } from "./lib/normalize";
import { normalizePhone } from "./lib/phone";
import { applyForm, createEmptyForm, createRecord } from "./lib/records";
import { buildShareText } from "./lib/shareText";
import type {
  Calendar,
  CarEntry,
  CloseReason,
  FileRecord,
  FormState,
  Kind,
  SearchBy,
} from "./types/file";

type Screen = Kind | "settings";
type StatusKey =
  | "storyContentCreated"
  | "transferredToFilesChannel"
  | "purchaseConsultation"
  | "divarAd";
type ToastState = { text: string; tone: "ok" | "error" };
type FormErrors = Partial<Record<"customer" | "phone" | "years" | "budget" | "salePrice", string>>;
type IconName =
  | "users"
  | "tag"
  | "star"
  | "settings"
  | "database"
  | "search"
  | "car"
  | "check"
  | "story"
  | "form"
  | "channel"
  | "chat"
  | "wall"
  | "more"
  | "close"
  | "trash"
  | "download"
  | "upload"
  | "warning"
  | "folder"
  | "share"
  | "phone"
  | "calendar";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const cars = carsData as CarEntry[];

const KIND_NOUN: Record<Kind, string> = { buyers: "خریدار", sellers: "فروشنده", vip: "VIP" };

const TOGGLE_LABELS: Record<StatusKey, string> = {
  storyContentCreated: "تولید محتوای استوری",
  transferredToFilesChannel: "انتقال به کانال فایل‌ها",
  purchaseConsultation: "مشاوره خرید",
  divarAd: "آگهی دیوار",
};

const STATUS_ICONS: Record<StatusKey, IconName> = {
  storyContentCreated: "story",
  transferredToFilesChannel: "channel",
  purchaseConsultation: "chat",
  divarAd: "wall",
};

const FILTERS = [
  "همه",
  "تولید محتوا نشده",
  "انتقال نیافته به کانال",
  "در حال پیگیری",
  "خاتمه یافته",
];

const SEARCH_OPTIONS: { value: SearchBy; label: string; placeholder: string }[] = [
  { value: "customer", label: "نام مشتری", placeholder: "نام مشتری را جستجو کنید..." },
  { value: "car", label: "نام ماشین", placeholder: "نام ماشین را جستجو کنید..." },
  { value: "price", label: "قیمت", placeholder: "قیمت به میلیارد تومان، مثلاً ۲٫۵..." },
  { value: "date", label: "تاریخ", placeholder: "مثلاً ۱۴۰۵/۰۸ یا ۱۴۰۵/۰۸/۲۳..." },
];

// ---------------------------------------------------------------------------
// Helpers (pure; to be moved into lib/ by the refactor step)
// ---------------------------------------------------------------------------

/** Status toggles that apply to a kind, in display order. */
const statusKeys = (kind: Kind) => STATUS_FIELDS[kind] as StatusKey[];

/** Positive integer from free text (Persian/latin digits, separators ignored); null when empty or 0. */
const parseIntegerInput = (value: string): number | null => {
  const parsed = Number(toLatinDigits(value).replace(/[^\d]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const inputNumber = (value: number | null) => (value ? formatNumericLabel(value) : "");

/** Form validation shared by all three kinds; messages are shown after the first save attempt. */
function validateForm(kind: Kind, form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (!form.customer.trim()) errors.customer = "نام مشتری الزامی است";
  if (form.phone.trim() && !/^09\d{9}$/.test(normalizePhone(form.phone))) {
    errors.phone = "شماره موبایل معتبر نیست (مثلاً ۰۹۱۲۱۲۳۴۵۶۷)";
  }
  if (kind !== "sellers") {
    if (form.yearFrom !== null && form.yearTo !== null && form.yearFrom > form.yearTo) {
      errors.years = "«از سال» نباید بزرگ‌تر از «تا سال» باشد";
    }
    if (form.budgetFrom !== null && form.budgetTo !== null && form.budgetFrom > form.budgetTo) {
      errors.budget = "حداقل بودجه نباید از حداکثر بیشتر باشد";
    }
  }
  if (kind !== "buyers") {
    if (
      form.salePriceFrom !== null &&
      form.salePriceTo !== null &&
      form.salePriceFrom > form.salePriceTo
    ) {
      errors.salePrice = "کف قیمت نباید از سقف قیمت بیشتر باشد";
    }
  }
  return errors;
}

/** Strips identity and timestamps from a stored record to get editable form values. */
function recordToForm(record: FileRecord): FormState {
  const { id, kind, createdAt, updatedAt, ...form } = record;
  void id;
  void kind;
  void createdAt;
  void updatedAt;
  return form;
}

/**
 * Copies text to the clipboard. Falls back to a hidden textarea because the async clipboard API
 * is unavailable on some mobile browsers/contexts. Returns false when both paths fail.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** One flat option per car model: stored/displayed as "brand model" (e.g. «سمند LX»). */
type CarOption = { brand: string; model: string; full: string; haystack: string };

const carOptions: CarOption[] = cars.flatMap((entry) =>
  entry.models.map((model) => ({
    brand: entry.brand,
    model,
    full: `${entry.brand} ${model}`,
    haystack: normalizeText(`${entry.brand} ${entry.brandEn} ${model}`),
  })),
);

function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    tag: (
      <>
        <path d="M20.6 13.6 11 4H4v7l9.6 9.6a2 2 0 0 0 2.8 0l4.2-4.2a2 2 0 0 0 0-2.8Z" />
        <circle cx="7.5" cy="7.5" r="1" />
      </>
    ),
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    settings: (
      <>
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    database: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    car: (
      <>
        <path d="m5 17-1 2M19 17l1 2M3 12l2-5h14l2 5v5H3v-5Z" />
        <circle cx="7" cy="14" r="1" />
        <circle cx="17" cy="14" r="1" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    story: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="3" />
        <path d="m10 9 5 3-5 3V9Z" />
      </>
    ),
    form: (
      <>
        <path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4" />
      </>
    ),
    channel: (
      <>
        <path d="m3 11 18-7-7 18-3-8-8-3Z" />
        <path d="m11 14 4-4" />
      </>
    ),
    chat: <path d="M21 12a8 8 0 0 1-9 8 9 9 0 0 1-4-.9L3 21l1.8-4A8 8 0 1 1 21 12Z" />,
    wall: (
      <>
        <path d="M4 5h16v14H4zM4 10h16M9 5v5M15 10v9" />
      </>
    ),
    more: (
      <>
        <circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none" />
      </>
    ),
    close: <path d="M18 6 6 18M6 6l12 12" />,
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
      </>
    ),
    warning: (
      <>
        <path d="M10.3 4.5 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.5a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    folder: (
      <>
        <path d="M3 6h7l2 2h9v11H3V6Z" />
        <path d="M9 13h6M12 10v6" />
      </>
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
      </>
    ),
    phone: (
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Nav({ screen, onChange }: { screen: Screen; onChange: (screen: Kind) => void }) {
  const items: { key: Kind; label: string; icon: IconName }[] = [
    { key: "buyers", label: "خریداران", icon: "users" },
    { key: "sellers", label: "فروشندگان", icon: "tag" },
    { key: "vip", label: "VIP", icon: "star" },
  ];
  return (
    <nav className="bottom-nav" aria-label="ناوبری اصلی">
      {items.map((item) => (
        <button
          key={item.key}
          className={screen === item.key ? "nav-item active" : "nav-item"}
          onClick={() => onChange(item.key)}
        >
          <Icon name={item.icon} size={21} />
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function FileCard(
  {
  record,
  onEdit,
  onDelete,
}: {
  record: FileRecord;
  onEdit: () => void;
  onDelete: () => void;
}) {
  /** Small colored marker: red = car for sale, green = requested car. */
function KindDot({ tone }: { tone: "sale" | "buy" }) {
  return (
    <i
      className={`kind-dot ${tone}`}
      role="img"
      aria-label={tone === "sale" ? "خودروی فروشی" : "خودروی درخواستی"}
    />
  );
}
  const [menuOpen, setMenuOpen] = useState(false);
  const keys = statusKeys(record.kind);
  const done = getStatusSummary(record);
  const closed = record.fileStatus === "closed";
  const salePrice = formatRange(record.salePriceFrom, record.salePriceTo);
  const budget = formatRange(record.budgetFrom, record.budgetTo);
  return (
    <article className={`file-card ${closed ? "closed-card" : ""}`}>
      <div className="card-clickable" onClick={onEdit}>
        <div className="card-head">
          <div>
            <div className="customer-line">
              <h2>{record.customer}</h2>
              {record.kind === "vip" && <span className="vip-badge">VIP</span>}
            </div>
            {record.kind === "vip" ? (
              <div className="vip-cars">
                <p>
                  <KindDot tone="sale" />
                  <span>فروش:</span> {record.saleCar || "ثبت نشده"}
                </p>
                <p>
                  <KindDot tone="buy" />
                  <span>درخواست:</span> {record.requestCar || "ثبت نشده"}
                </p>
              </div>
            ) : (
              <p className="car-name">
                 <KindDot tone={record.kind === "buyers" ? "buy" : "sale"} />
                <Icon name="car" size={18} />
                {record.kind === "buyers" ? record.requestCar : record.saleCar}
              </p>
            )}
          </div>
          <div className="card-meta">
            <button
              className="icon-button menu-trigger"
              aria-label="گزینه‌های پرونده"
              onClick={(event) => {
                event.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
            >
              <Icon name="more" />
            </button>
            <time>{normalizeRecordDate(record.createdAt)}</time>
            {menuOpen && (
              <div className="overflow-menu" onClick={(event) => event.stopPropagation()}>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit();
                  }}
                >
                  ویرایش
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete();
                  }}
                >
                  حذف
                </button>
              </div>
            )}
          </div>
        </div>
        {record.kind === "vip" ? (
          <>
            {salePrice && <p className="card-price">فروش: {salePrice}</p>}
            {budget && <p className="card-price">بودجه: {budget}</p>}
          </>
        ) : (
          (record.kind === "buyers" ? budget : salePrice) && (
            <p className="card-price">{record.kind === "buyers" ? budget : salePrice}</p>
          )
        )}
        <p className="details">
          مسئول فایل: <b>{record.owner || "—"}</b>
          <span />
          مبدا فایل: <b>{record.source || "—"}</b>
        </p>
        {record.city && (
          <p className="details">
            شهر: <b>{record.city}</b>
          </p>
        )}
        <div className="status-row">
          <div className="badges">
            {keys.map((key) => (
              <span className={record[key] ? "badge done" : "badge"} key={key}>
                <Icon name={record[key] ? "check" : STATUS_ICONS[key]} size={13} />
                {STATUS_LABELS[key]}
              </span>
            ))}
          </div>
          <b className="progress">
            {toPersianDigits(done)} از {toPersianDigits(keys.length)}
          </b>
        </div>
        {closed && (
          <span className={`closed-badge ${record.closeReason === "contract" ? "contract" : ""}`}>
            <Icon name="check" size={13} />
            {record.closeReason ? CLOSE_REASON_LABELS[record.closeReason] : ""}
          </span>
        )}
      </div>
    </article>
  );
}

function ListScreen({
  kind,
  records,
  loading,
  backupReminder,
  onDismissReminder,
  onSettings,
  onEdit,
  onDelete,
}: {
  kind: Kind;
  records: FileRecord[];
  loading: boolean;
  backupReminder: BackupReminder;
  onDismissReminder: () => void;
  onSettings: () => void;
  onEdit: (record: FileRecord) => void;
  onDelete: (record: FileRecord) => void;
}) {
  const [search, setSearch] = useState("");
  const [searchBy, setSearchBy] = useState<SearchBy>("customer");
  const [filter, setFilter] = useState("همه");
  useEffect(() => {
    setSearch("");
    setFilter("همه");
  }, [kind]);
  const visible = useMemo(
    () => filterRecords(records, kind, filter, searchBy, search),
    [records, kind, filter, searchBy, search],
  );
  const title = kind === "buyers" ? "خریداران" : kind === "sellers" ? "فروشندگان" : "پرونده‌های VIP";
  return (
    <main className="page list-page">
      <header className="page-header">
        <div>
          <h1>{title}</h1>
          <p>{toPersianDigits(records.length)} پرونده ثبت‌شده</p>
        </div>
        <button className="app-mark settings-button" onClick={onSettings} aria-label="تنظیمات">
          <Icon name="settings" />
        </button>
      </header>
      {backupReminder && (
        <div className="backup-banner" role="status">
          <Icon name="warning" size={22} />
          <p>
            {backupReminder === "never"
              ? "هنوز از اطلاعات پشتیبان‌گیری نکرده‌اید."
              : "بیش از ۷ روز از آخرین پشتیبان‌گیری گذشته است."}
          </p>
          <button className="banner-action" onClick={onSettings}>
            پشتیبان‌گیری
          </button>
          <button className="banner-close" onClick={onDismissReminder} aria-label="بستن یادآوری">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      <div className="smart-search">
        <select
          aria-label="جستجو براساس"
          value={searchBy}
          onChange={(e) => {
            setSearchBy(e.target.value as SearchBy);
            setSearch("");
          }}
        >
          {SEARCH_OPTIONS.map((item) => (
            <option value={item.value} key={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <label>
          <Icon name="search" size={20} />
          <input
            type="search"
            inputMode={searchBy === "price" ? "decimal" : "search"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={SEARCH_OPTIONS.find((item) => item.value === searchBy)?.placeholder}
          />
          {search && (
            <button onClick={() => setSearch("")}>
              <Icon name="close" size={17} />
            </button>
          )}
        </label>
      </div>
      <div className="filter-wrap">
        <div className="filter-scroll">
          {FILTERS.map((item) => (
            <button
              key={item}
              className={filter === item ? "chip active" : "chip"}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <section className="records-list">
        {loading &&
          [1, 2].map((item) => (
            <div className="file-card skeleton-card" key={item}>
              <div className="skeleton-line wide" />
              <div className="skeleton-line medium" />
              <div className="skeleton-line short" />
            </div>
          ))}
        {!loading &&
          visible.map((record) => (
            <FileCard
              key={record.id}
              record={record}
              onEdit={() => onEdit(record)}
              onDelete={() => onDelete(record)}
            />
          ))}
        {!loading && records.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="folder" size={34} />
            </div>
            <h2>هنوز پرونده‌ای ثبت نشده</h2>
          </div>
        )}
        {!loading && records.length > 0 && visible.length === 0 && (
          <div className="empty-state small">
            <Icon name="search" size={30} />
            <h2>موردی پیدا نشد</h2>
          </div>
        )}
      </section>
    </main>
  );
}

function CarPicker({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Every search word must appear in "brand brandEn model" (normalized), so «سمند lx» and «206» both work.
  const groups = useMemo(() => {
    const tokens = normalizeText(query).split(" ").filter(Boolean);
    const matched =
      tokens.length > 0
        ? carOptions.filter((option) => tokens.every((token) => option.haystack.includes(token)))
        : carOptions;
    const byBrand = new Map<string, CarOption[]>();
    matched.forEach((option) => {
      const list = byBrand.get(option.brand);
      if (list) list.push(option);
      else byBrand.set(option.brand, [option]);
    });
    return [...byBrand.entries()];
  }, [query]);
  const manual = query.trim();
  const choose = (car: string) => {
    onChange(car);
    setOpen(false);
    setQuery("");
  };
  return (
    <>
      <label className="field picker-field">
        <span>{label}</span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={value ? "picker-value selected" : "picker-value"}
        >
          <Icon name="car" size={20} />
          <b>{value || "انتخاب خودرو"}</b>
          <span>انتخاب</span>
        </button>
      </label>
      {open && (
        <div className="dialog-layer sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="picker-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="picker-handle" />
            <div className="picker-title">
              <h2>{label}</h2>
              <button className="icon-button" onClick={() => setOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <label className="search-box">
              <Icon name="search" size={20} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی برند یا مدل..."
              />
            </label>
            <div className="car-list">
              {groups.map(([brand, options]) => (
                <section key={brand}>
                  <h3>{brand}</h3>
                  {options.map((option) => (
                    <button
                      key={option.full}
                      className={value === option.full ? "selected" : ""}
                      onClick={() => choose(option.full)}
                    >
                      <span>{option.model}</span>
                      {value === option.full && <Icon name="check" size={19} />}
                    </button>
                  ))}
                </section>
              ))}
              {groups.length === 0 && <p className="picker-empty">خودرویی پیدا نشد</p>}
              {manual && !carOptions.some((option) => option.full === manual) && (
                <section>
                  <h3>خودرو در لیست نیست؟</h3>
                  <button onClick={() => choose(manual)}>
                    <span>ثبت دستی «{manual}»</span>
                  </button>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function YearPicker({
  calendar,
  value,
  label,
  onChange,
}: {
  calendar: Calendar;
  value: number | null;
  label: string;
  onChange: (value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  // Last 35 years: Jalali 1405..1370, Gregorian 2026..1991.
  const start = calendar === "jalali" ? 1405 : 2026;
  const end = calendar === "jalali" ? 1370 : 1991;
  const years = Array.from({ length: start - end + 1 }, (_, index) => start - index);
  return (
    <>
      <button type="button" className="year-button" onClick={() => setOpen(true)}>
        <small>{label}</small>
        <strong>{value ? toPersianDigits(value) : "انتخاب"}</strong>
      </button>
      {open && (
        <div className="dialog-layer sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="year-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="picker-handle" />
            <div className="picker-title">
              <h2>{label}</h2>
              <button className="icon-button" onClick={() => setOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <div className="year-list">
              {years.map((year) => (
                <button
                  className={value === year ? "selected" : ""}
                  key={year}
                  onClick={() => {
                    onChange(year);
                    setOpen(false);
                  }}
                >
                  {toPersianDigits(year)}
                  {value === year && <Icon name="check" size={18} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Calendar switch + year picker(s). The range mode (requested model years) and the single mode
 * (sale car year) have independent calendars, so switching one never clears the other (VIP form).
 */
function CalendarControl({
  form,
  update,
  mode,
  error,
}: {
  form: FormState;
  update: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  mode: "range" | "single";
  error?: string;
}) {
  const calendarKey = mode === "range" ? "wantedYearCalendar" : "saleYearCalendar";
  const calendar = form[calendarKey];
  const changeCalendar = (next: Calendar) => {
    if (next === calendar) return;
    update(calendarKey, next);
    if (mode === "range") {
      update("yearFrom", null);
      update("yearTo", null);
    } else {
      update("saleYear", null);
    }
  };
  return (
    <div className="year-control">
      <div className="segmented">
        <button
          type="button"
          className={calendar === "jalali" ? "active" : ""}
          onClick={() => changeCalendar("jalali")}
        >
          شمسی
        </button>
        <button
          type="button"
          className={calendar === "gregorian" ? "active" : ""}
          onClick={() => changeCalendar("gregorian")}
        >
          میلادی
        </button>
      </div>
      <div className={mode === "range" ? "year-buttons" : "year-buttons single"}>
        {mode === "range" ? (
          <>
            <YearPicker
              calendar={calendar}
              label="از سال"
              value={form.yearFrom}
              onChange={(value) => update("yearFrom", value)}
            />
            <YearPicker
              calendar={calendar}
              label="تا سال"
              value={form.yearTo}
              onChange={(value) => update("yearTo", value)}
            />
          </>
        ) : (
          <YearPicker
            calendar={calendar}
            label="سال ساخت"
            value={form.saleYear}
            onChange={(value) => update("saleYear", value)}
          />
        )}
      </div>
      {error && <p className="inline-error">{error}</p>}
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  suffix,
  required,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: "text" | "tel" | "number";
  suffix?: string;
  required?: boolean;
  error?: string;
}) {
  return (
    <label className={error ? "field error" : "field"}>
      <span>
        {label}
        {required && <b>*</b>}
      </span>
      <div className="input-wrap">
        <input
          value={value}
          type={type === "number" ? "text" : type}
          inputMode={type === "number" ? "numeric" : undefined}
          onChange={(e) =>
            onChange(type === "number" ? e.target.value.replace(/[^\d۰-۹٠-٩٬,]/g, "") : e.target.value)
          }
          placeholder={placeholder}
        />
        {suffix && <em>{suffix}</em>}
      </div>
      {error && <small>{error}</small>}
    </label>
  );
}

/**
 * Two price inputs in BILLION toman ("2.2" = 2 billion and 200 million). The raw text is kept
 * locally so partial input like "2." works; the parent only receives the parsed million-toman
 * value, plus a validity flag so it can block saving malformed text.
 */
function PriceRange({
  id,
  title,
  firstLabel,
  secondLabel,
  from,
  to,
  onFrom,
  onTo,
  onValidity,
  error,
}: {
  id: string;
  title: string;
  firstLabel: string;
  secondLabel: string;
  from: number | null;
  to: number | null;
  onFrom: (value: number | null) => void;
  onTo: (value: number | null) => void;
  onValidity: (inputId: string, invalid: boolean) => void;
  error?: string;
}) {
  const [fromText, setFromText] = useState(() => toPersianDigits(formatBillionInput(from)));
  const [toText, setToText] = useState(() => toPersianDigits(formatBillionInput(to)));
  const malformed = !isBillionInputValid(fromText) || !isBillionInputValid(toText);
  const change = (side: "from" | "to", raw: string) => {
    const text = raw.replace(/[^\d۰-۹٠-٩.,/٫،]/g, "");
    const valid = isBillionInputValid(text);
    const parsed = valid ? parseBillionInput(text) : null;
    if (side === "from") {
      setFromText(text);
      onFrom(parsed);
    } else {
      setToText(text);
      onTo(parsed);
    }
    onValidity(`${id}-${side}`, !valid);
  };
  return (
    <div className="price-group">
      <span className="field-label">
        {title}
        <small>میلیارد تومان</small>
      </span>
      <div className="range-fields">
        <label>
          <span>{firstLabel}</span>
          <input
            inputMode="decimal"
            value={fromText}
            onChange={(e) => change("from", e.target.value)}
            placeholder="۲٫۵"
          />
        </label>
        <label>
          <span>{secondLabel}</span>
          <input
            inputMode="decimal"
            value={toText}
            onChange={(e) => change("to", e.target.value)}
            placeholder="۳"
          />
        </label>
      </div>
      {(from || to) && <p className="money-helper">{formatRange(from, to)}</p>}
      {malformed && (
        <p className="inline-error">عدد معتبر وارد کنید (مثلاً ۲٫۲ یعنی ۲ میلیارد و ۲۰۰ میلیون)</p>
      )}
      {error && <p className="inline-error">{error}</p>}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button type="button" className="toggle-row" onClick={onChange}>
      <span>{label}</span>
      <span className={checked ? "toggle on" : "toggle"}>
        <i />
      </span>
    </button>
  );
}

function CloseStatusSheet({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: (reason: CloseReason, commission: number | null, cancelReason: string) => void;
}) {
  const [reason, setReason] = useState<CloseReason | null>(null);
  // Optional free-text note, shown and kept only when the reason is «کنسل کرد».
  const [cancelReason, setCancelReason] = useState("");
  // Commission is entered in million toman (integer), unlike prices which are in billions.
  const [commission, setCommission] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const submit = () => {
    setSubmitted(true);
    if (!reason || (reason === "contract" && !commission)) return;
    onConfirm(reason, commission, reason === "cancelled" ? cancelReason.trim() : "");
  };
  return (
    <div className="dialog-layer sheet-backdrop" onClick={onCancel}>
      <div className="status-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="picker-handle" />
        <div className="picker-title">
          <h2>خاتمه پرونده</h2>
          <button className="icon-button" onClick={onCancel}>
            <Icon name="close" />
          </button>
        </div>
        <div className="close-options">
          {(
            [
              ["contract", CLOSE_REASON_LABELS.contract],
              ["cancelled", CLOSE_REASON_LABELS.cancelled],
              ["unresponsive", CLOSE_REASON_LABELS.unresponsive],
            ] as [CloseReason, string][]
          ).map(([key, label]) => (
            <button
              type="button"
              className={reason === key ? "selected" : ""}
              onClick={() => setReason(key)}
              key={key}
            >
              <span>{label}</span>
              <i>{reason === key && <Icon name="check" size={16} />}</i>
            </button>
          ))}
        </div>
        {submitted && !reason && <p className="inline-error">یک نتیجه را انتخاب کنید</p>}
        {reason === "contract" && (
          <div className="commission-field">
            <TextField
              label="مبلغ کمیسیون"
              value={inputNumber(commission)}
              onChange={(value) => setCommission(parseIntegerInput(value))}
              type="number"
              suffix="میلیون تومان"
              required
              error={submitted && !commission ? "مبلغ کمیسیون الزامی است" : undefined}
            />
            {commission && <p className="money-helper">{formatMoney(commission)}</p>}
          </div>
        )}
        {reason === "cancelled" && (
          <div className="commission-field">
            <TextField
              label="علت کنسل شدن"
              value={cancelReason}
              onChange={setCancelReason}
              placeholder="مثلاً: خودرو را جای دیگر فروخت"
            />
          </div>
        )}
        <button className="primary-button" onClick={submit}>
          ثبت
        </button>
      </div>
    </div>
  );
}

function FileSheet({
  kind,
  record,
  onClose,
  onSave,
  onDelete,
  onToast,
}: {
  kind: Kind;
  record: FileRecord | null;
  onClose: () => void;
  onSave: (form: FormState) => Promise<void>;
  onDelete: () => void;
  onToast: (text: string, tone?: ToastState["tone"]) => void;
}) {
  const [form, setForm] = useState<FormState>(() =>
    record ? recordToForm(record) : createEmptyForm(),
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closeSheet, setCloseSheet] = useState(false);
  // Price inputs report malformed raw text here so a half-typed value can never be saved as empty.
  const [invalidInputs, setInvalidInputs] = useState<Record<string, boolean>>({});
  const errors = useMemo(() => validateForm(kind, form), [kind, form]);
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const setValidity = (inputId: string, invalid: boolean) =>
    setInvalidInputs((previous) =>
      previous[inputId] === invalid ? previous : { ...previous, [inputId]: invalid },
    );
  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(errors).length > 0 || Object.values(invalidInputs).some(Boolean)) return;
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };
  const share = async () => {
    const copied = await copyText(buildShareText(kind, form));
    if (copied) onToast("متن کپی شد");
    else onToast("کپی انجام نشد. دوباره تلاش کنید", "error");
  };
  const shown = <K extends keyof FormErrors>(key: K) => (submitted ? errors[key] : undefined);
  const saleFields = (
    <>
      <CarPicker
        label="نام خودرو"
        value={form.saleCar}
        onChange={(value) => update("saleCar", value)}
      />
      <div className="field-block">
        <span className="field-label">سال ساخت</span>
        <CalendarControl form={form} update={update} mode="single" />
      </div>
      <TextField
        label="کارکرد"
        value={inputNumber(form.mileage)}
        onChange={(value) => update("mileage", parseIntegerInput(value))}
        type="number"
        suffix="کیلومتر"
        placeholder="مثلاً ۵۰٬۰۰۰"
      />
      <TextField
        label="رنگ خودرو"
        value={form.color}
        onChange={(value) => update("color", value)}
        placeholder="مثلاً سفید"
      />
      <PriceRange
        id="salePrice"
        title="قیمت فروش"
        firstLabel="کف قیمت"
        secondLabel="سقف قیمت"
        from={form.salePriceFrom}
        to={form.salePriceTo}
        onFrom={(value) => update("salePriceFrom", value)}
        onTo={(value) => update("salePriceTo", value)}
        onValidity={setValidity}
        error={shown("salePrice")}
      />
      <TextField
        label="وضعیت کارشناسی"
        value={form.inspection}
        onChange={(value) => update("inspection", value)}
        placeholder="مثلاً بدون رنگ"
      />
    </>
  );
  const requestFields = (
    <>
      <CarPicker
        label="خودرو درخواستی"
        value={form.requestCar}
        onChange={(value) => update("requestCar", value)}
      />
      <div className="field-block">
        <span className="field-label">بازه سال مدل</span>
        <CalendarControl form={form} update={update} mode="range" error={shown("years")} />
      </div>
      <PriceRange
        id="budget"
        title="بودجه خرید"
        firstLabel="از"
        secondLabel="تا"
        from={form.budgetFrom}
        to={form.budgetTo}
        onFrom={(value) => update("budgetFrom", value)}
        onTo={(value) => update("budgetTo", value)}
        onValidity={setValidity}
        error={shown("budget")}
      />
      <TextField
        label="رنگ مورد نظر"
        value={form.wantedColor}
        onChange={(value) => update("wantedColor", value)}
        placeholder="مثلاً سفید یا مشکی"
      />
      <TextField
        label="وضعیت کارشناسی"
        value={form.wantedInspection}
        onChange={(value) => update("wantedInspection", value)}
        placeholder="مثلاً بدون رنگ"
      />
    </>
  );
  const sectionNumber = (base: number) => toPersianDigits(kind === "vip" ? base + 1 : base);
  return (
    <div className="sheet-layer" role="dialog" aria-modal="true">
      <div className="sheet">
        <header className="sheet-header">
          <button className="icon-button" onClick={onClose} aria-label="بستن">
            <Icon name="close" />
          </button>
          <h1>{record ? "ویرایش پرونده" : `پرونده جدید ${KIND_NOUN[kind]}`}</h1>
          <span />
        </header>
        <div className="form-scroll">
          <section className={kind === "vip" ? "form-section section-card" : "form-section"}>
            <h2>
              <span>۱</span> اطلاعات مشتری
            </h2>
            <TextField
              label="نام مشتری"
              value={form.customer}
              onChange={(value) => update("customer", value)}
              placeholder="مثلاً علی رضایی"
              required
              error={shown("customer")}
            />
            <TextField
              label="شماره تماس"
              value={form.phone}
              onChange={(value) => update("phone", value)}
              type="tel"
              placeholder="۰۹۱۲۱۲۳۴۵۶۷"
              error={shown("phone")}
            />
            <TextField
              label="شهر مشتری"
              value={form.city}
              onChange={(value) => update("city", value)}
              placeholder="مثلاً مشهد"
            />
          </section>
          {kind === "buyers" && (
            <section className="form-section">
              <h2>
                <span>۲</span> خودروی درخواستی
              </h2>
              {requestFields}
            </section>
          )}
          {kind === "sellers" && (
            <section className="form-section">
              <h2>
                <span>۲</span> اطلاعات خودرو
              </h2>
              {saleFields}
            </section>
          )}
          {kind === "vip" && (
            <>
              <section className="form-section section-card">
                <h2>
                  <span>۲</span> خودروی فروشی
                </h2>
                {saleFields}
              </section>
              <section className="form-section section-card">
                <h2>
                  <span>۳</span> خودروی درخواستی
                </h2>
                {requestFields}
              </section>
            </>
          )}
          <section className="form-section">
            <h2>
              <span>{sectionNumber(3)}</span> اطلاعات فایل
            </h2>
            <TextField
              label="مبدا فایل"
              value={form.source}
              onChange={(value) => update("source", value)}
              placeholder="مثلاً دیوار"
            />
            <div className="quick-chips">
              {["دیوار", "اینستاگرام", "معرفی"].map((item) => (
                <button
                  type="button"
                  className={form.source === item ? "quick active" : "quick"}
                  onClick={() => update("source", item)}
                  key={item}
                >
                  {item}
                </button>
              ))}
            </div>
            <TextField
              label="مسئول فایل"
              value={form.owner}
              onChange={(value) => update("owner", value)}
              placeholder="مثلاً احمدی"
            />
            <div className="quick-chips">
              {["احمدی", "موسوی"].map((item) => (
                <button
                  type="button"
                  className={form.owner === item ? "quick active" : "quick"}
                  onClick={() => update("owner", item)}
                  key={item}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>
          <section className="form-section">
            <h2>
              <span>{sectionNumber(4)}</span> وضعیت‌ها
            </h2>
            <div className="toggle-group">
              {statusKeys(kind).map((key) => (
                <Toggle
                  key={key}
                  label={TOGGLE_LABELS[key]}
                  checked={form[key]}
                  onChange={() => update(key, !form[key])}
                />
              ))}
            </div>
          </section>
          <section className="form-section">
            <label className="field">
              <span>یادداشت پرونده</span>
              <textarea
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
                placeholder="توضیحات تکمیلی را بنویسید..."
                rows={4}
              />
            </label>
          </section>
          <section className="form-section">
            <h2>وضعیت پرونده</h2>
            <div className="status-control">
              <button
                type="button"
                className={form.fileStatus === "active" ? "active" : ""}
                onClick={() =>
                  setForm((previous) => ({
                    ...previous,
                    fileStatus: "active",
                    closeReason: undefined,
                    commission: null,
                    cancelReason: undefined,
                  }))
                }
              >
                در جریان
              </button>
              <button
                type="button"
                className={form.fileStatus === "closed" ? "closed" : ""}
                onClick={() => setCloseSheet(true)}
              >
                خاتمه یافته
              </button>
            </div>
            {form.fileStatus === "closed" && form.closeReason && (
              <p className="closed-summary">
                <Icon name="check" size={16} />
                {CLOSE_REASON_LABELS[form.closeReason]}
                {form.closeReason === "contract" && form.commission
                  ? `، کمیسیون ${formatMoney(form.commission)}`
                  : ""}
                {form.closeReason === "cancelled" && form.cancelReason ? `، علت: ${form.cancelReason}` : ""}
              </p>
            )}
          </section>
          <button className="secondary-button share-button" onClick={share}>
            <Icon name="share" size={20} />
            اشتراک‌گذاری فایل
          </button>
          {record && (
            <button className="delete-file" onClick={onDelete}>
              <Icon name="trash" size={19} />
              حذف پرونده
            </button>
          )}
        </div>
        <div className="sticky-action">
          <button className="primary-button" onClick={submit} disabled={saving}>
            ذخیره
          </button>
        </div>
        {closeSheet && (
          <CloseStatusSheet
            onCancel={() => setCloseSheet(false)}
            onConfirm={(reason, commission, cancelReason) => {
              setForm((previous) => ({
                ...previous,
                fileStatus: "closed",
                closeReason: reason,
                commission,
                cancelReason: cancelReason || undefined,
              }));
              setCloseSheet(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

function SettingsScreen({
  records,
  exportTimes,
  user,
  onSignOut,
  onClose,
  onExport,
  onImport,
}: {
  records: FileRecord[];
  exportTimes: ExportTimes;
  user: ApiUser;
  onSignOut: () => void;
  onClose: () => void;
  onExport: (kind: Kind) => void;
  onImport: (kind: Kind, file: File) => void;
}) {
  const [pendingImport, setPendingImport] = useState<Kind>("buyers");
  const inputRef = useRef<HTMLInputElement>(null);
  const lastExport = latestExport(exportTimes);
  return (
    <main className="page backup-page settings-page">
      <header className="page-header">
        <div>
          <h1>تنظیمات</h1>
          <p>پشتیبان‌گیری اطلاعات</p>
        </div>
        <button className="app-mark settings-button" onClick={onClose} aria-label="بستن تنظیمات">
          <Icon name="close" />
        </button>
      </header>
      <section className="info-card">
        <div className="info-icon">
          <Icon name="database" />
        </div>
        <p>پرونده‌ها روی سرور مشترک ذخیره می‌شوند و همه‌ی کارشناس‌ها یک مجموعه را می‌بینند. خروجی CSV فقط برای نسخه‌ی پشتیبان شخصی یا انتقال داده است.</p>
      </section>
      <section className="account-card">
        <div>
          <small>واردشده با نام</small>
          <strong>{user.displayName}</strong>
        </div>
        <button className="secondary-button" onClick={onSignOut}>
          خروج از حساب
        </button>
      </section>
      <div className="last-backup">
        <span className="status-dot" />
        <div>
          <small>آخرین پشتیبان‌گیری</small>
          <strong>{lastExport ? formatBackupTime(lastExport) : "هنوز پشتیبان‌گیری نشده"}</strong>
        </div>
      </div>
      {(["buyers", "sellers", "vip"] as Kind[]).map((kind) => (
        <section className="backup-section" key={kind}>
          <div className="backup-section-head">
            <div className="section-icon">
              <Icon name={kind === "buyers" ? "users" : kind === "sellers" ? "tag" : "star"} />
            </div>
            <div>
              <h2>
                پرونده‌های{" "}
                {kind === "buyers" ? "خریداران" : kind === "sellers" ? "فروشندگان" : "VIP"}
              </h2>
              <p>
                {toPersianDigits(records.filter((item) => item.kind === kind).length)} پرونده ثبت‌شده
                {exportTimes[kind] ? ` · آخرین خروجی ${normalizeRecordDate(exportTimes[kind] as string)}` : ""}
              </p>
            </div>
          </div>
          <div className="backup-actions">
            <button className="primary-button" onClick={() => onExport(kind)}>
              <Icon name="download" size={20} />
              خروجی CSV
            </button>
            <button
              className="secondary-button"
              onClick={() => {
                setPendingImport(kind);
                inputRef.current?.click();
              }}
            >
              <Icon name="upload" size={20} />
              ورود از CSV
            </button>
          </div>
        </section>
      ))}
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv,application/vnd.ms-excel,text/plain"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onImport(pendingImport, file);
          event.target.value = "";
        }}
      />
    </main>
  );
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "انصراف",
  danger,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  /** Omit to show an information-only dialog with a single close button. */
  onConfirm?: () => void;
}) {
  return (
    <div className="dialog-layer" role="alertdialog" aria-modal="true">
      <div className="dialog">
        <h2>{title}</h2>
        <div className="dialog-body">{body}</div>
        <div className="dialog-actions">
          {onConfirm && (
            <button
              className={danger ? "dialog-confirm danger-bg" : "dialog-confirm"}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          )}
          <button
            className="dialog-cancel"
            style={onConfirm ? undefined : { gridColumn: "1 / -1" }}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Body of the CSV import preview: real counts, then the first invalid rows with reasons. */
function ImportSummary({ plan, fileName }: { plan: CsvImportPlan; fileName: string }) {
  const count = (value: number) => toPersianDigits(value);
  const shownIssues = plan.invalid.slice(0, 5);
  return (
    <div className="import-summary">
      <div>{fileName}</div>
      {plan.fatal ? (
        <ul>
          <li className="invalid">{plan.fatal}</li>
        </ul>
      ) : (
        <>
          <ul>
            <li>{count(plan.toAdd.length)} پرونده جدید</li>
            <li>{count(plan.toUpdate.length)} پرونده به‌روزرسانی می‌شود (نسخه جدیدتر)</li>
            <li>{count(plan.unchanged)} پرونده بدون تغییر (نسخه فعلی برابر یا جدیدتر است)</li>
            {plan.duplicatesInFile > 0 && <li>{count(plan.duplicatesInFile)} ردیف تکراری داخل فایل</li>}
            <li className="invalid">{count(plan.invalid.length)} ردیف نامعتبر</li>
          </ul>
          {shownIssues.length > 0 && (
            <ul>
              {shownIssues.map((issue) => (
                <li className="invalid" key={issue.line}>
                  ردیف {count(issue.line)}: {issue.reasons[0]}
                </li>
              ))}
              {plan.invalid.length > shownIssues.length && (
                <li className="invalid">و {count(plan.invalid.length - shownIssues.length)} ردیف نامعتبر دیگر</li>
              )}
            </ul>
          )}
          {plan.unknownColumns.length > 0 && (
            <div>ستون‌های ناشناخته نادیده گرفته شد: {plan.unknownColumns.join("، ")}</div>
          )}
        </>
      )}
    </div>
  );
}

function AddMenu({ onSelect, onClose }: { onSelect: (kind: Kind) => void; onClose: () => void }) {
  return (
    <>
      <button className="fab-backdrop" aria-label="بستن منو" onClick={onClose} />
      <div className="add-menu">
        <button onClick={() => onSelect("buyers")}>
          <span className="menu-icon">
            <Icon name="users" size={19} />
          </span>
          پرونده خریدار
        </button>
        <button onClick={() => onSelect("sellers")}>
          <span className="menu-icon">
            <Icon name="tag" size={19} />
          </span>
          پرونده فروشنده
        </button>
        <button onClick={() => onSelect("vip")}>
          <span className="menu-icon vip">
            <Icon name="star" size={19} />
          </span>
          پرونده VIP
        </button>
      </div>
    </>
  );
}

/** The signed-in app: everything that needs the shared data. Mounted only while a session exists. */
function Workspace({ user, onSignOut }: { user: ApiUser; onSignOut: () => Promise<void> }) {
  const { records, loading, loadFailed, syncError, refresh, addRecord, updateRecord, removeRecord, importRecords } =
    useFiles();
  const [screen, setScreen] = useState<Screen>("buyers");
  const [previousScreen, setPreviousScreen] = useState<Kind>("buyers");
  const [sheet, setSheet] = useState<{ kind: Kind; record: FileRecord | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [exportTimes, setExportTimes] = useState<ExportTimes>(readExportTimes);
  const [migration, setMigration] = useState<LocalMigration | null>(null);
  const migrationChecked = useRef(false);
  const [importPreview, setImportPreview] = useState<{ plan: CsvImportPlan; fileName: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.tone === "error" ? 4500 : 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  // After the first successful load, offer to move records an older version kept in this browser.
  useEffect(() => {
    if (loading || loadFailed || migrationChecked.current) return;
    migrationChecked.current = true;
    void findLocalMigration(records).then(setMigration);
  }, [loading, loadFailed, records]);
  const showToast = (text: string, tone: ToastState["tone"] = "ok") => setToast({ text, tone });
  const changeTab = (kind: Kind) => {
    setScreen(kind);
    setPreviousScreen(kind);
    setAddOpen(false);
  };
  const openSettings = () => {
    if (screen !== "settings") setPreviousScreen(screen);
    setScreen("settings");
  };
  const saveRecord = async (form: FormState) => {
    if (!sheet) return;
    // Trim and normalize on save so stored values (and later CSV/share text) are clean.
    const cleaned: FormState = {
      ...form,
      customer: form.customer.trim(),
      phone: normalizePhone(form.phone),
      city: form.city.trim(),
      owner: form.owner.trim(),
      source: form.source.trim(),
    };
    try {
      if (sheet.record) await updateRecord(applyForm(sheet.record, cleaned));
      else await addRecord(createRecord(sheet.kind, cleaned));
      setSheet(null);
      showToast("ذخیره شد");
    } catch (error) {
      if (error instanceof ApiError && error.code === "version_conflict") {
        // useFiles already replaced the file with the server's current copy; reopen it fresh.
        setSheet(null);
        showToast("این پرونده توسط کارشناس دیگری تغییر کرده؛ نسخه جدید بارگذاری شد", "error");
      } else if (error instanceof ApiError && error.code === "not_found") {
        setSheet(null);
        showToast("این پرونده توسط کارشناس دیگری حذف شده است", "error");
      } else {
        showToast(errorText(error, "ذخیره نشد. دوباره تلاش کنید"), "error");
      }
    }
  };
  const confirmDelete = async (record: FileRecord) => {
    try {
      await removeRecord(record.id);
      setDeleteTarget(null);
      setSheet(null);
      showToast("حذف شد");
    } catch (error) {
      showToast(errorText(error, "حذف نشد. دوباره تلاش کنید"), "error");
    }
  };
  /** Downloads one CSV for the kind and remembers the export time for the backup reminder. */
  const exportCsv = (kind: Kind) => {
    const rows = records.filter((record) => record.kind === kind);
    if (rows.length === 0) {
      showToast("پرونده‌ای برای خروجی گرفتن وجود ندارد", "error");
      return;
    }
    try {
      const now = new Date();
      downloadCsv(csvFilename(kind, now), buildCsv(kind, rows));
      setExportTimes(recordExport(kind, now));
      showToast("فایل CSV ساخته شد");
    } catch {
      showToast("خروجی گرفته نشد. دوباره تلاش کنید", "error");
    }
  };
  /** Reads the chosen file and shows a preview; nothing is saved until the user confirms. */
  const importCsv = async (kind: Kind, file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      showToast("فایل خیلی بزرگ است (حداکثر ۵ مگابایت)", "error");
      return;
    }
    try {
      const text = await file.text();
      setImportPreview({ plan: planCsvImport(kind, text, records), fileName: file.name });
    } catch {
      showToast("فایل خوانده نشد", "error");
    }
  };
  const confirmImport = async () => {
    if (!importPreview) return;
    const { plan } = importPreview;
    try {
      const result = await importRecords([...plan.toAdd, ...plan.toUpdate]);
      setImportPreview(null);
      const done = toPersianDigits(result.added + result.updated);
      if (result.failed > 0) showToast(`${done} پرونده وارد شد و ${toPersianDigits(result.failed)} مورد انجام نشد`, "error");
      else showToast(`${done} پرونده وارد شد`);
    } catch {
      showToast("ورود اطلاعات انجام نشد. دوباره تلاش کنید", "error");
    }
  };
  /** Moves this browser's old records to the server, then clears them from IndexedDB. */
  const confirmMigration = async () => {
    if (!migration) return;
    const result = await importRecords([...migration.toAdd, ...migration.toUpdate]);
    setMigration(null);
    if (result.failed === 0) {
      await clearLocalFiles(migration.local);
      showToast(`${toPersianDigits(result.added + result.updated)} پرونده به سرور منتقل شد`);
    } else {
      showToast(`${toPersianDigits(result.failed)} پرونده منتقل نشد. دفعه بعد دوباره پیشنهاد می‌شود`, "error");
    }
  };
  const signOut = async () => {
    try {
      await onSignOut();
    } catch {
      showToast("خروج انجام نشد. اتصال اینترنت را بررسی کنید", "error");
    }
  };
  return (
    <div className="app-shell" dir="rtl">
      {syncError && !loadFailed && (
        <div className="storage-warning" role="status">
          <Icon name="warning" size={19} />
          ارتباط با سرور برقرار نیست؛ آخرین داده‌های دریافت‌شده نمایش داده می‌شود.
          <button onClick={() => void refresh()}>تلاش دوباره</button>
        </div>
      )}
      {screen === "settings" ? (
        <SettingsScreen
          records={records}
          exportTimes={exportTimes}
          user={user}
          onSignOut={signOut}
          onClose={() => setScreen(previousScreen)}
          onExport={exportCsv}
          onImport={importCsv}
        />
      ) : loadFailed ? (
        <main className="login-page">
          <ConnectionProblem onRetry={() => void refresh()} />
        </main>
      ) : (
        <ListScreen
          kind={screen}
          records={records.filter((record) => record.kind === screen)}
          loading={loading}
          // The server keeps the data and its daily backups, so the weekly CSV reminder is off.
          backupReminder={null}
          onDismissReminder={() => undefined}
          onSettings={openSettings}
          onEdit={(record) => setSheet({ kind: screen, record })}
          onDelete={setDeleteTarget}
        />
      )}
      {screen !== "settings" && (
        <>
          <button
            className={`fab icon-fab ${addOpen ? "open" : ""}`}
            onClick={() => setAddOpen(!addOpen)}
            aria-label="پرونده جدید"
          >
            <span>+</span>
          </button>
          {addOpen && (
            <AddMenu
              onClose={() => setAddOpen(false)}
              onSelect={(kind) => {
                setAddOpen(false);
                setSheet({ kind, record: null });
              }}
            />
          )}
          <Nav screen={screen} onChange={changeTab} />
        </>
      )}
      {sheet && (
        <FileSheet
          kind={sheet.kind}
          record={sheet.record}
          onClose={() => setSheet(null)}
          onSave={saveRecord}
          onDelete={() => sheet.record && setDeleteTarget(sheet.record)}
          onToast={showToast}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="حذف پرونده"
          body="این پرونده حذف شود؟ این کار قابل بازگشت نیست."
          confirmLabel="حذف"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => confirmDelete(deleteTarget)}
        />
      )}
      {migration && (
        <ConfirmDialog
          title="انتقال پرونده‌های این مرورگر به سرور"
          body={
            <div className="import-summary">
              <div>
                روی این مرورگر {toPersianDigits(migration.local.length)} پرونده از نسخه‌ی قدیمی برنامه (بدون سرور) ذخیره شده
                است.
              </div>
              <ul>
                <li>{toPersianDigits(migration.toAdd.length)} پرونده جدید به سرور اضافه می‌شود</li>
                {migration.toUpdate.length > 0 && (
                  <li>{toPersianDigits(migration.toUpdate.length)} پرونده جدیدتر از نسخه‌ی سرور است و جایگزین می‌شود</li>
                )}
                {migration.skipped > 0 && (
                  <li>{toPersianDigits(migration.skipped)} پرونده روی سرور هست و تغییری نمی‌کند</li>
                )}
              </ul>
              <div>بعد از انتقال کامل، نسخه‌ی این مرورگر پاک می‌شود. اگر نگرانید، اول از تنظیمات خروجی CSV بگیرید.</div>
            </div>
          }
          confirmLabel="انتقال به سرور"
          cancelLabel="بعداً"
          onCancel={() => setMigration(null)}
          onConfirm={confirmMigration}
        />
      )}
      {importPreview && (
        <ConfirmDialog
          title="پیش‌نمایش ورود اطلاعات"
          body={<ImportSummary plan={importPreview.plan} fileName={importPreview.fileName} />}
          confirmLabel="ورود اطلاعات"
          cancelLabel={importPreview.plan.toAdd.length + importPreview.plan.toUpdate.length > 0 ? "انصراف" : "بستن"}
          onCancel={() => setImportPreview(null)}
          onConfirm={
            importPreview.plan.toAdd.length + importPreview.plan.toUpdate.length > 0 ? confirmImport : undefined
          }
        />
      )}
      {toast && (
        <div className={toast.tone === "error" ? "toast error" : "toast"}>
          <Icon name={toast.tone === "error" ? "warning" : "check"} size={19} />
          {toast.text}
        </div>
      )}
    </div>
  );
}

/** Decides what to show: loading, login, connection error, or the workspace for a signed-in user. */
export default function App() {
  const { state, signIn, signOut, retry } = useAuth();
  if (state.status === "checking") return <BootScreen />;
  if (state.status === "unreachable") return <ServerUnreachable onRetry={() => void retry()} />;
  if (state.status === "anonymous") return <LoginScreen onSubmit={signIn} />;
  return <Workspace user={state.user} onSignOut={signOut} />;
}
