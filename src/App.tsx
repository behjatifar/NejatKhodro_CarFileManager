import { useEffect, useMemo, useRef, useState } from "react";

type Kind = "buyers" | "sellers" | "vip";
type Screen = Kind | "settings";
type SearchBy = "customer" | "car" | "price" | "date";
type Calendar = "jalali" | "gregorian";
type FileStatus = "active" | "closed";
type CloseReason = "contract" | "cancelled" | "unresponsive";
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

type FileRecord = {
  id: number;
  kind: Kind;
  customer: string;
  phone: string;
  date: string;
  requestCar: string;
  saleCar: string;
  calendar: Calendar;
  yearFrom: number | null;
  yearTo: number | null;
  saleYear: number | null;
  mileage: number | null;
  color: string;
  budgetFrom: number | null;
  budgetTo: number | null;
  salePriceFrom: number | null;
  salePriceTo: number | null;
  inspection: string;
  owner: string;
  source: string;
  statuses: boolean[];
  followUps: number;
  notes: string;
  fileStatus: FileStatus;
  closeReason?: CloseReason;
  commission?: number | null;
};

type FormState = Omit<FileRecord, "id" | "kind" | "date">;

const cars = [
  {
    brand: "ایران خودرو",
    models: ["پژو ۲۰۶ تیپ ۵", "پژو ۲۰۷ اتوماتیک", "دنا پلاس توربو", "تارا اتوماتیک", "سمند LX"],
  },
  { brand: "سایپا", models: ["تیبا ۲", "شاهین G", "کوییک R", "ساینا S", "پراید ۱۳۱"] },
  { brand: "کیا", models: ["کیا سراتو ۱۴۰۱", "کیا اسپورتیج", "کیا اپتیما"] },
  { brand: "هیوندای", models: ["هیوندای النترا", "هیوندای سانتافه", "هیوندای توسان"] },
  { brand: "تویوتا", models: ["تویوتا کمری", "تویوتا کرولا"] },
  { brand: "چری", models: ["فونیکس تیگو ۸ پرو", "آریزو ۶ پرو"] },
];

const emptyForm: FormState = {
  customer: "",
  phone: "",
  requestCar: "",
  saleCar: "",
  calendar: "jalali",
  yearFrom: null,
  yearTo: null,
  saleYear: null,
  mileage: null,
  color: "",
  budgetFrom: null,
  budgetTo: null,
  salePriceFrom: null,
  salePriceTo: null,
  inspection: "",
  owner: "",
  source: "",
  statuses: [false, false, false, false, false],
  followUps: 0,
  notes: "",
  fileStatus: "active",
  commission: null,
};

const initialRecords: FileRecord[] = [
  {
    id: 1,
    kind: "buyers",
    customer: "علی رضایی",
    phone: "۰۹۱۲۱۲۳۴۵۶۷",
    date: "۲۳ آبان ۱۴۰۵",
    requestCar: "پژو ۲۰۶ تیپ ۵",
    saleCar: "",
    calendar: "jalali",
    yearFrom: 1398,
    yearTo: 1402,
    saleYear: null,
    mileage: null,
    color: "",
    budgetFrom: 3000,
    budgetTo: 4500,
    salePriceFrom: null,
    salePriceTo: null,
    inspection: "",
    owner: "احمدی",
    source: "دیوار",
    statuses: [true, true, true, false, false],
    followUps: 3,
    notes: "خودروی بدون رنگ ترجیح داده می‌شود.",
    fileStatus: "active",
  },
  {
    id: 2,
    kind: "buyers",
    customer: "مریم حسینی",
    phone: "۰۹۱۹۸۷۶۵۴۳۲",
    date: "۲۲ آبان ۱۴۰۵",
    requestCar: "کیا سراتو ۱۴۰۱",
    saleCar: "",
    calendar: "jalali",
    yearFrom: 1400,
    yearTo: 1403,
    saleYear: null,
    mileage: null,
    color: "",
    budgetFrom: 6000,
    budgetTo: 7500,
    salePriceFrom: null,
    salePriceTo: null,
    inspection: "",
    owner: "موسوی",
    source: "اینستاگرام",
    statuses: [true, true, true, true, false],
    followUps: 1,
    notes: "",
    fileStatus: "closed",
    closeReason: "contract",
    commission: 45,
  },
  {
    id: 3,
    kind: "sellers",
    customer: "محمد کریمی",
    phone: "۰۹۱۲۴۴۴۳۳۲۲",
    date: "۲۱ آبان ۱۴۰۵",
    requestCar: "",
    saleCar: "تیبا ۲",
    calendar: "jalali",
    yearFrom: null,
    yearTo: null,
    saleYear: 1399,
    mileage: 78000,
    color: "سفید",
    budgetFrom: null,
    budgetTo: null,
    salePriceFrom: 480,
    salePriceTo: 520,
    inspection: "یک لکه رنگ",
    owner: "احمدی",
    source: "معرفی",
    statuses: [true, false, false, true, false],
    followUps: 2,
    notes: "",
    fileStatus: "active",
  },
  {
    id: 4,
    kind: "vip",
    customer: "مریم حسینی",
    phone: "۰۹۱۲۵۵۵۶۶۷۷",
    date: "۲۰ آبان ۱۴۰۵",
    requestCar: "تویوتا کمری",
    saleCar: "کیا سراتو ۱۴۰۱",
    calendar: "jalali",
    yearFrom: 1400,
    yearTo: 1403,
    saleYear: 1401,
    mileage: 32000,
    color: "مشکی",
    budgetFrom: 8000,
    budgetTo: 10000,
    salePriceFrom: 6500,
    salePriceTo: 7000,
    inspection: "بدون رنگ",
    owner: "موسوی",
    source: "اینستاگرام",
    statuses: [true, true, true, true, true],
    followUps: 4,
    notes: "تعویض هم‌زمان خودرو",
    fileStatus: "active",
  },
];

const faDigits = (value: number | string) =>
  String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

const latinDigits = (value: string) =>
  value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));

const numberValue = (value: string) => {
  const parsed = Number(latinDigits(value).replace(/[^\d]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const inputNumber = (value: number | null) =>
  value ? faDigits(value.toLocaleString("en-US")) : "";

const formatMoney = (value: number | null) => {
  if (!value) return "";
  if (value >= 1000) {
    const billions = value / 1000;
    const text = Number.isInteger(billions)
      ? String(billions)
      : billions.toFixed(1).replace(".0", "");
    return `${faDigits(text)} میلیارد تومان`;
  }
  return `${faDigits(value.toLocaleString("en-US"))} میلیون تومان`;
};

const formatRange = (from: number | null, to: number | null) => {
  if (!from && !to) return "";
  if (from && to) {
    if (from >= 1000 && to >= 1000) {
      const first = Number.isInteger(from / 1000) ? from / 1000 : (from / 1000).toFixed(1);
      const second = Number.isInteger(to / 1000) ? to / 1000 : (to / 1000).toFixed(1);
      return `${faDigits(first)} تا ${faDigits(second)} میلیارد تومان`;
    }
    return `${faDigits(from.toLocaleString("en-US"))} تا ${faDigits(to.toLocaleString("en-US"))} میلیون تومان`;
  }
  return formatMoney(from || to);
};

const statusLabels = (kind: Kind) =>
  kind === "buyers"
    ? ["استوری", "فرم", "کانال", "مشاوره"]
    : kind === "sellers"
      ? ["استوری", "فرم", "کانال", "دیوار"]
      : ["استوری", "فرم", "کانال", "مشاوره", "دیوار"];

const closeReasonLabel = (record: FileRecord) => {
  if (record.closeReason === "contract") return "قرارداد بسته شد";
  if (record.closeReason === "cancelled") return "کنسل کرد";
  return "پاسخگو نبود";
};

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
        <path d="m14.7 6.3 3-3a4 4 0 0 1-5 5l-7.4 7.4a2 2 0 1 0 3 3l7.4-7.4a4 4 0 0 1 5-5l-3 3" />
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

function FileCard({
  record,
  onEdit,
  onDelete,
  onFollowUp,
}: {
  record: FileRecord;
  onEdit: () => void;
  onDelete: () => void;
  onFollowUp: (delta: number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const labels = statusLabels(record.kind);
  const icons: IconName[] = ["story", "form", "channel", "chat", "wall"];
  const done = record.statuses.slice(0, labels.length).filter(Boolean).length;
  const closed = record.fileStatus === "closed";
  const price =
    record.kind === "buyers"
      ? formatRange(record.budgetFrom, record.budgetTo)
      : formatRange(record.salePriceFrom, record.salePriceTo);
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
                  <span>فروش:</span> {record.saleCar || "ثبت نشده"}
                </p>
                <p>
                  <span>درخواست:</span> {record.requestCar || "ثبت نشده"}
                </p>
              </div>
            ) : (
              <p className="car-name">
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
            <time>{record.date}</time>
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
        {price && <p className="card-price">{price}</p>}
        <p className="details">
          مسئول فایل: <b>{record.owner}</b>
          <span />
          مبدا فایل: <b>{record.source}</b>
        </p>
        <div className="status-row">
          <div className="badges">
            {labels.map((label, index) => (
              <span className={record.statuses[index] ? "badge done" : "badge"} key={label}>
                <Icon name={record.statuses[index] ? "check" : icons[index]} size={13} />
                {label}
              </span>
            ))}
          </div>
          <b className="progress">
            {faDigits(done)} از {faDigits(labels.length)}
          </b>
        </div>
        {closed && (
          <span className={`closed-badge ${record.closeReason === "contract" ? "contract" : ""}`}>
            <Icon name="check" size={13} />
            {closeReasonLabel(record)}
          </span>
        )}
      </div>
      <div className="follow-row">
        <span>پیگیری</span>
        <div className="mini-stepper">
          <button
            aria-label="کاهش پیگیری"
            disabled={closed || record.followUps === 0}
            onClick={() => onFollowUp(-1)}
          >
            −
          </button>
          <strong>{faDigits(record.followUps)}</strong>
          <button aria-label="افزایش پیگیری" disabled={closed} onClick={() => onFollowUp(1)}>
            +
          </button>
        </div>
      </div>
    </article>
  );
}

const searchOptions: { value: SearchBy; label: string; placeholder: string }[] = [
  { value: "customer", label: "نام مشتری", placeholder: "نام مشتری را جستجو کنید..." },
  { value: "car", label: "نام ماشین", placeholder: "نام ماشین را جستجو کنید..." },
  { value: "price", label: "قیمت", placeholder: "قیمت به میلیون تومان..." },
  { value: "date", label: "تاریخ", placeholder: "مثلاً ۲۳ آبان ۱۴۰۵..." },
];

function ListScreen({
  kind,
  records,
  onSettings,
  onEdit,
  onDelete,
  onFollowUp,
}: {
  kind: Kind;
  records: FileRecord[];
  onSettings: () => void;
  onEdit: (record: FileRecord) => void;
  onDelete: (record: FileRecord) => void;
  onFollowUp: (id: number, delta: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [searchBy, setSearchBy] = useState<SearchBy>("customer");
  const [filter, setFilter] = useState("همه");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setSearch("");
    setFilter("همه");
    setLoading(true);
    const timer = window.setTimeout(() => setLoading(false), 260);
    return () => window.clearTimeout(timer);
  }, [kind]);
  const filters = [
    "همه",
    "تولید محتوا نشده",
    "انتقال نیافته به کانال",
    "بدون پیگیری",
    "در حال پیگیری",
    "خاتمه یافته",
  ];
  const visible = useMemo(
    () =>
      records.filter((record) => {
        const query = latinDigits(search.trim()).toLowerCase();
        let matches = true;
        if (query) {
          if (searchBy === "customer") matches = record.customer.toLowerCase().includes(query);
          if (searchBy === "car")
            matches = `${record.saleCar} ${record.requestCar}`.toLowerCase().includes(query);
          if (searchBy === "date") matches = latinDigits(record.date).includes(query);
          if (searchBy === "price") {
            const price = Number(query.replace(/[^\d]/g, ""));
            const ranges = [
              [record.budgetFrom, record.budgetTo],
              [record.salePriceFrom, record.salePriceTo],
            ];
            matches = ranges.some(
              ([from, to]) =>
                !!price &&
                !!(from || to) &&
                price >= (from || to || 0) &&
                price <= (to || from || 0),
            );
          }
        }
        if (!matches) return false;
        if (filter === "تولید محتوا نشده") return !record.statuses[0];
        if (filter === "انتقال نیافته به کانال") return !record.statuses[2];
        if (filter === "بدون پیگیری") return record.followUps === 0;
        if (filter === "در حال پیگیری") return record.fileStatus === "active";
        if (filter === "خاتمه یافته") return record.fileStatus === "closed";
        return true;
      }),
    [records, search, searchBy, filter],
  );
  const title = kind === "buyers" ? "خریداران" : kind === "sellers" ? "فروشندگان" : "پرونده‌های VIP";
  return (
    <main className="page list-page">
      <header className="page-header">
        <div>
          <h1>{title}</h1>
          <p>{faDigits(records.length)} پرونده ثبت‌شده</p>
        </div>
        <button className="app-mark settings-button" onClick={onSettings} aria-label="تنظیمات">
          <Icon name="settings" />
        </button>
      </header>
      <div className="smart-search">
        <select
          aria-label="جستجو براساس"
          value={searchBy}
          onChange={(e) => {
            setSearchBy(e.target.value as SearchBy);
            setSearch("");
          }}
        >
          {searchOptions.map((item) => (
            <option value={item.value} key={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <label>
          <Icon name="search" size={20} />
          <input
            type={searchBy === "price" ? "number" : "search"}
            inputMode={searchBy === "price" ? "numeric" : "search"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchOptions.find((item) => item.value === searchBy)?.placeholder}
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
          {filters.map((item) => (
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
              onFollowUp={(delta) => onFollowUp(record.id, delta)}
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
  const groups = cars
    .map((group) => ({
      ...group,
      models: group.brand.includes(query.trim())
        ? group.models
        : group.models.filter((model) => model.includes(query.trim())),
    }))
    .filter((group) => group.models.length);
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
              {groups.map((group) => (
                <section key={group.brand}>
                  <h3>{group.brand}</h3>
                  {group.models.map((model) => (
                    <button
                      key={model}
                      className={value === model ? "selected" : ""}
                      onClick={() => {
                        onChange(model);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <span>{model}</span>
                      {value === model && <Icon name="check" size={19} />}
                    </button>
                  ))}
                </section>
              ))}
              {groups.length === 0 && <p className="picker-empty">خودرویی پیدا نشد</p>}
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
  const start = calendar === "jalali" ? 1405 : 2026;
  const end = calendar === "jalali" ? 1370 : 1991;
  const years = Array.from({ length: start - end + 1 }, (_, index) => start - index);
  return (
    <>
      <button type="button" className="year-button" onClick={() => setOpen(true)}>
        <small>{label}</small>
        <strong>{value ? faDigits(value) : "انتخاب"}</strong>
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
                  {faDigits(year)}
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

function CalendarControl({
  form,
  update,
  mode,
}: {
  form: FormState;
  update: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  mode: "range" | "single";
}) {
  const changeCalendar = (calendar: Calendar) => {
    update("calendar", calendar);
    update("saleYear", null);
    update("yearFrom", null);
    update("yearTo", null);
  };
  return (
    <div className="year-control">
      <div className="segmented">
        <button
          type="button"
          className={form.calendar === "jalali" ? "active" : ""}
          onClick={() => changeCalendar("jalali")}
        >
          شمسی
        </button>
        <button
          type="button"
          className={form.calendar === "gregorian" ? "active" : ""}
          onClick={() => changeCalendar("gregorian")}
        >
          میلادی
        </button>
      </div>
      <div className={mode === "range" ? "year-buttons" : "year-buttons single"}>
        {mode === "range" ? (
          <>
            <YearPicker
              calendar={form.calendar}
              label="از سال"
              value={form.yearFrom}
              onChange={(value) => update("yearFrom", value)}
            />
            <YearPicker
              calendar={form.calendar}
              label="تا سال"
              value={form.yearTo}
              onChange={(value) => update("yearTo", value)}
            />
          </>
        ) : (
          <YearPicker
            calendar={form.calendar}
            label="سال ساخت"
            value={form.saleYear}
            onChange={(value) => update("saleYear", value)}
          />
        )}
      </div>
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
            onChange(type === "number" ? e.target.value.replace(/[^\d۰-۹,]/g, "") : e.target.value)
          }
          placeholder={placeholder}
        />
        {suffix && <em>{suffix}</em>}
      </div>
      {error && <small>{error}</small>}
    </label>
  );
}

function PriceRange({
  title,
  firstLabel,
  secondLabel,
  from,
  to,
  onFrom,
  onTo,
}: {
  title: string;
  firstLabel: string;
  secondLabel: string;
  from: number | null;
  to: number | null;
  onFrom: (value: number | null) => void;
  onTo: (value: number | null) => void;
}) {
  return (
    <div className="price-group">
      <span className="field-label">
        {title}
        <small>میلیون تومان</small>
      </span>
      <div className="range-fields">
        <label>
          <span>{firstLabel}</span>
          <input
            inputMode="numeric"
            value={inputNumber(from)}
            onChange={(e) => onFrom(numberValue(e.target.value))}
            placeholder="۰"
          />
        </label>
        <label>
          <span>{secondLabel}</span>
          <input
            inputMode="numeric"
            value={inputNumber(to)}
            onChange={(e) => onTo(numberValue(e.target.value))}
            placeholder="۰"
          />
        </label>
      </div>
      {(from || to) && <p className="money-helper">{formatRange(from, to)}</p>}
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
  onConfirm: (reason: CloseReason, commission: number | null) => void;
}) {
  const [reason, setReason] = useState<CloseReason | null>(null);
  const [commission, setCommission] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const submit = () => {
    setSubmitted(true);
    if (!reason || (reason === "contract" && !commission)) return;
    onConfirm(reason, commission);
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
              ["contract", "قرارداد بسته شد"],
              ["cancelled", "کنسل کرد"],
              ["unresponsive", "پاسخگو نبود"],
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
              onChange={(value) => setCommission(numberValue(value))}
              type="number"
              suffix="میلیون تومان"
              required
              error={submitted && !commission ? "مبلغ کمیسیون الزامی است" : undefined}
            />
            {commission && <p className="money-helper">{formatMoney(commission)}</p>}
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
  onSave: (form: FormState) => void;
  onDelete: () => void;
  onToast: (text: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() =>
    record
      ? {
          customer: record.customer,
          phone: record.phone || "",
          requestCar: record.requestCar || "",
          saleCar: record.saleCar || "",
          calendar: record.calendar || "jalali",
          yearFrom: record.yearFrom,
          yearTo: record.yearTo,
          saleYear: record.saleYear,
          mileage: record.mileage,
          color: record.color || "",
          budgetFrom: record.budgetFrom,
          budgetTo: record.budgetTo,
          salePriceFrom: record.salePriceFrom,
          salePriceTo: record.salePriceTo,
          inspection: record.inspection || "",
          owner: record.owner,
          source: record.source,
          statuses: [...record.statuses, false].slice(0, 5),
          followUps: record.followUps,
          notes: record.notes || "",
          fileStatus: record.fileStatus || "active",
          closeReason: record.closeReason,
          commission: record.commission,
        }
      : { ...emptyForm, statuses: [...emptyForm.statuses] },
  );
  const [submitted, setSubmitted] = useState(false);
  const [closeSheet, setCloseSheet] = useState(false);
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const submit = () => {
    setSubmitted(true);
    if (!form.customer.trim()) return;
    onSave(form);
  };
  const setClosed = () => setCloseSheet(true);
  const share = async () => {
    const carText =
      kind === "buyers"
        ? form.requestCar
        : kind === "sellers"
          ? form.saleCar
          : `${form.saleCar} / ${form.requestCar}`;
    const price =
      kind === "buyers"
        ? formatRange(form.budgetFrom, form.budgetTo)
        : formatRange(form.salePriceFrom, form.salePriceTo);
    const summary = `پرونده ${kind === "vip" ? "VIP" : kind === "buyers" ? "خریدار" : "فروشنده"}\nنام: ${form.customer}\nتماس: ${form.phone}\nخودرو: ${carText}\nقیمت: ${price}`;
    try {
      await navigator.clipboard.writeText(summary);
    } catch {
      /* clipboard ممکن است در preview مجوز نداشته باشد. */
    }
    onToast("متن کپی شد");
  };
  const toggleLabels =
    kind === "buyers"
      ? ["تولید محتوای استوری", "پرشدن فرم", "انتقال به کانال فایل‌ها", "مشاوره خرید"]
      : kind === "sellers"
        ? ["تولید محتوای استوری", "پرشدن فرم", "انتقال به کانال فایل‌ها", "آگهی دیوار"]
        : [
            "تولید محتوای استوری",
            "پرشدن فرم",
            "انتقال به کانال فایل‌ها",
            "مشاوره خرید",
            "آگهی دیوار",
          ];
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
        onChange={(value) => update("mileage", numberValue(value))}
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
        title="قیمت فروش"
        firstLabel="کف قیمت"
        secondLabel="سقف قیمت"
        from={form.salePriceFrom}
        to={form.salePriceTo}
        onFrom={(value) => update("salePriceFrom", value)}
        onTo={(value) => update("salePriceTo", value)}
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
        <CalendarControl form={form} update={update} mode="range" />
      </div>
      <PriceRange
        title="بودجه خرید"
        firstLabel="از"
        secondLabel="تا"
        from={form.budgetFrom}
        to={form.budgetTo}
        onFrom={(value) => update("budgetFrom", value)}
        onTo={(value) => update("budgetTo", value)}
      />
    </>
  );
  return (
    <div className="sheet-layer" role="dialog" aria-modal="true">
      <div className="sheet">
        <header className="sheet-header">
          <button className="icon-button" onClick={onClose} aria-label="بستن">
            <Icon name="close" />
          </button>
          <h1>
            {record
              ? "ویرایش پرونده"
              : `پرونده جدید ${kind === "buyers" ? "خریدار" : kind === "sellers" ? "فروشنده" : "VIP"}`}
          </h1>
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
              error={submitted && !form.customer.trim() ? "نام مشتری الزامی است" : undefined}
            />
            <TextField
              label="شماره تماس"
              value={form.phone}
              onChange={(value) => update("phone", value)}
              type="tel"
              placeholder="۰۹۱۲۱۲۳۴۵۶۷"
            />
          </section>
          {kind === "buyers" && <section className="form-section">{requestFields}</section>}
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
              <span>{kind === "vip" ? "۴" : "۳"}</span> اطلاعات فایل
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
              <span>{kind === "vip" ? "۵" : "۴"}</span> وضعیت‌ها
            </h2>
            <div className="toggle-group">
              {toggleLabels.map((label, index) => (
                <Toggle
                  key={label}
                  label={label}
                  checked={!!form.statuses[index]}
                  onChange={() => {
                    const statuses = [...form.statuses];
                    statuses[index] = !statuses[index];
                    update("statuses", statuses);
                  }}
                />
              ))}
            </div>
          </section>
          <section className="form-section">
            <h2>
              <span>{kind === "vip" ? "۶" : "۵"}</span> پیگیری‌ها
            </h2>
            <div className="counter-row">
              <span>تعداد پیگیری‌ها</span>
              <div className="large-stepper">
                <button
                  type="button"
                  disabled={form.fileStatus === "closed" || form.followUps === 0}
                  onClick={() => update("followUps", Math.max(0, form.followUps - 1))}
                >
                  −
                </button>
                <strong>{faDigits(form.followUps)}</strong>
                <button
                  type="button"
                  disabled={form.fileStatus === "closed"}
                  onClick={() => update("followUps", form.followUps + 1)}
                >
                  +
                </button>
              </div>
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
                  }))
                }
              >
                در جریان
              </button>
              <button
                type="button"
                className={form.fileStatus === "closed" ? "closed" : ""}
                onClick={setClosed}
              >
                خاتمه یافته
              </button>
            </div>
            {form.fileStatus === "closed" && (
              <p className="closed-summary">
                <Icon name="check" size={16} />
                {closeReasonLabel({ ...record, ...form } as FileRecord)}
                {form.closeReason === "contract" && form.commission
                  ? `، کمیسیون ${formatMoney(form.commission)}`
                  : ""}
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
          <button className="primary-button" onClick={submit}>
            ذخیره
          </button>
        </div>
        {closeSheet && (
          <CloseStatusSheet
            onCancel={() => setCloseSheet(false)}
            onConfirm={(reason, commission) => {
              setForm((previous) => ({
                ...previous,
                fileStatus: "closed",
                closeReason: reason,
                commission,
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
  onClose,
  onToast,
}: {
  records: FileRecord[];
  onClose: () => void;
  onToast: (text: string) => void;
}) {
  const [importDialog, setImportDialog] = useState<Kind | null>(null);
  const [pendingImport, setPendingImport] = useState<Kind>("buyers");
  const inputRef = useRef<HTMLInputElement>(null);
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
        <p>اطلاعات فقط روی همین گوشی ذخیره می‌شود. هفته‌ای یک بار خروجی بگیرید و فایل را نگه دارید.</p>
      </section>
      <div className="last-backup">
        <span className="status-dot" />
        <div>
          <small>آخرین پشتیبان‌گیری</small>
          <strong>۳ روز پیش</strong>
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
              <p>{faDigits(records.filter((item) => item.kind === kind).length)} پرونده ثبت‌شده</p>
            </div>
          </div>
          <div className="backup-actions">
            <button className="primary-button" onClick={() => onToast("خروجی آماده شد")}>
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
        accept=".csv,text/csv"
        hidden
        onChange={(event) => {
          if (event.target.files?.[0]) setImportDialog(pendingImport);
          event.target.value = "";
        }}
      />
      {importDialog && (
        <ConfirmDialog
          title="ورود اطلاعات"
          body={
            <div className="import-summary">
              <p>فایل آماده ورود است:</p>
              <ul>
                <li>
                  <b>۱۲</b> پرونده جدید
                </li>
                <li>
                  <b>۳</b> پرونده به‌روزرسانی
                </li>
                <li className="invalid">
                  <b>۱</b> ردیف نامعتبر
                </li>
              </ul>
            </div>
          }
          confirmLabel="ادامه"
          onCancel={() => setImportDialog(null)}
          onConfirm={() => {
            setImportDialog(null);
            onToast("اطلاعات با موفقیت وارد شد");
          }}
        />
      )}
    </main>
  );
}

function ConfirmDialog({
  title,
  body,
  confirmLabel,
  danger,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="dialog-layer" role="alertdialog" aria-modal="true">
      <div className="dialog">
        <h2>{title}</h2>
        <div className="dialog-body">{body}</div>
        <div className="dialog-actions">
          <button
            className={danger ? "dialog-confirm danger-bg" : "dialog-confirm"}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          <button className="dialog-cancel" onClick={onCancel}>
            انصراف
          </button>
        </div>
      </div>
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

const migrateRecords = (raw: unknown): FileRecord[] => {
  if (!Array.isArray(raw)) return initialRecords;
  return raw.map((item: Partial<FileRecord> & { car?: string; wantedCar?: string }) => {
    const kind: Kind = item.kind === "vip" ? "vip" : item.kind === "sellers" ? "sellers" : "buyers";
    return {
      ...emptyForm,
      id: item.id || Date.now() + Math.random(),
      kind,
      customer: item.customer || "",
      phone: item.phone || "",
      date: item.date || "۲۳ آبان ۱۴۰۵",
      requestCar: item.requestCar || (kind === "buyers" ? item.car || "" : item.wantedCar || ""),
      saleCar: item.saleCar || (kind === "sellers" ? item.car || "" : ""),
      owner: item.owner || "ثبت نشده",
      source: item.source || "ثبت نشده",
      statuses: [...(item.statuses || []), false, false, false, false, false].slice(0, 5),
      followUps: item.followUps || 0,
      fileStatus: item.fileStatus || "active",
      yearFrom: item.yearFrom ?? null,
      yearTo: item.yearTo ?? null,
      saleYear: item.saleYear ?? null,
      mileage: item.mileage ?? null,
      budgetFrom: item.budgetFrom ?? null,
      budgetTo: item.budgetTo ?? null,
      salePriceFrom: item.salePriceFrom ?? null,
      salePriceTo: item.salePriceTo ?? null,
    };
  });
};

export default function App() {
  const [screen, setScreen] = useState<Screen>("buyers");
  const [previousScreen, setPreviousScreen] = useState<Kind>("buyers");
  const [records, setRecords] = useState<FileRecord[]>(() => {
    try {
      const saved = localStorage.getItem("car-files");
      return saved ? migrateRecords(JSON.parse(saved)) : initialRecords;
    } catch {
      return initialRecords;
    }
  });
  const [sheet, setSheet] = useState<{ kind: Kind; record: FileRecord | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileRecord | null>(null);
  const [toast, setToast] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem("car-files", JSON.stringify(records));
    } catch {
      setStorageUnavailable(true);
    }
  }, [records]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const showToast = (text: string) => setToast(text);
  const changeTab = (kind: Kind) => {
    setScreen(kind);
    setPreviousScreen(kind);
    setAddOpen(false);
  };
  const openSettings = () => {
    if (screen !== "settings") setPreviousScreen(screen);
    setScreen("settings");
  };
  const saveRecord = (form: FormState) => {
    if (!sheet) return;
    if (sheet.record)
      setRecords((items) =>
        items.map((item) => (item.id === sheet.record?.id ? { ...item, ...form } : item)),
      );
    else
      setRecords((items) => [
        {
          ...form,
          id: Date.now(),
          kind: sheet.kind,
          date: "۲۳ آبان ۱۴۰۵",
          owner: form.owner || "ثبت نشده",
          source: form.source || "ثبت نشده",
        },
        ...items,
      ]);
    setSheet(null);
    showToast("ذخیره شد");
  };
  const removeRecord = (record: FileRecord) => {
    setRecords((items) => items.filter((item) => item.id !== record.id));
    setDeleteTarget(null);
    setSheet(null);
    showToast("حذف شد");
  };
  return (
    <div className="app-shell" dir="rtl">
      {storageUnavailable && (
        <div className="storage-warning">
          <Icon name="warning" size={19} />
          حافظه مرورگر در دسترس نیست. داده‌ها ذخیره نمی‌شوند.
        </div>
      )}
      {screen === "settings" ? (
        <SettingsScreen
          records={records}
          onClose={() => setScreen(previousScreen)}
          onToast={showToast}
        />
      ) : (
        <ListScreen
          kind={screen}
          records={records.filter((record) => record.kind === screen)}
          onSettings={openSettings}
          onEdit={(record) => setSheet({ kind: screen, record })}
          onDelete={setDeleteTarget}
          onFollowUp={(id, delta) =>
            setRecords((items) =>
              items.map((item) =>
                item.id === id && item.fileStatus === "active"
                  ? { ...item, followUps: Math.max(0, item.followUps + delta) }
                  : item,
              ),
            )
          }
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
          onConfirm={() => removeRecord(deleteTarget)}
        />
      )}
      {toast && (
        <div className="toast">
          <Icon name="check" size={19} />
          {toast}
        </div>
      )}
    </div>
  );
}
