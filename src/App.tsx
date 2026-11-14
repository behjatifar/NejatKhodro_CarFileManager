import { useEffect, useMemo, useRef, useState } from "react";

// مدل‌های پایه برنامه؛ مقدارهای union اجازه ورود tab یا نوع پرونده نامعتبر را نمی‌دهند.
type Tab = "buyers" | "sellers" | "backup";
type Kind = "buyers" | "sellers";
type IconName =
  | "users"
  | "tag"
  | "database"
  | "search"
  | "chevron"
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
  | "folder";

type FileRecord = {
  id: number;
  kind: Kind;
  customer: string;
  car: string;
  wantedCar?: string;
  date: string;
  owner: string;
  source: string;
  statuses: boolean[];
  followUps: number;
};

type FormState = {
  customer: string;
  car: string;
  wantedCar: string;
  owner: string;
  source: string;
  statuses: boolean[];
  followUps: number;
};

// داده نمونه فقط زمانی استفاده می‌شود که هنوز چیزی در localStorage ذخیره نشده باشد.
const initialRecords: FileRecord[] = [
  {
    id: 1,
    kind: "buyers",
    customer: "علی رضایی",
    car: "پژو ۲۰۶ تیپ ۵",
    date: "۲۳ آبان ۱۴۰۵",
    owner: "احمدی",
    source: "دیوار",
    statuses: [true, true, true, false],
    followUps: 3,
  },
  {
    id: 2,
    kind: "buyers",
    customer: "مریم حسینی",
    car: "کیا سراتو ۱۴۰۱",
    date: "۲۲ آبان ۱۴۰۵",
    owner: "موسوی",
    source: "اینستاگرام",
    statuses: [true, true, true, true],
    followUps: 1,
  },
  {
    id: 3,
    kind: "buyers",
    customer: "محمد کریمی",
    car: "سمند LX",
    date: "۲۰ آبان ۱۴۰۵",
    owner: "احمدی",
    source: "معرفی",
    statuses: [false, false, true, false],
    followUps: 0,
  },
  {
    id: 4,
    kind: "sellers",
    customer: "محمد کریمی",
    car: "تیبا ۲",
    wantedCar: "سمند LX",
    date: "۲۳ آبان ۱۴۰۵",
    owner: "موسوی",
    source: "دیوار",
    statuses: [true, true, false, true],
    followUps: 2,
  },
  {
    id: 5,
    kind: "sellers",
    customer: "مریم حسینی",
    car: "کیا سراتو ۱۴۰۱",
    date: "۱۹ آبان ۱۴۰۵",
    owner: "احمدی",
    source: "اینستاگرام",
    statuses: [true, true, true, true],
    followUps: 4,
  },
];

const emptyForm: FormState = {
  customer: "",
  car: "",
  wantedCar: "",
  owner: "",
  source: "",
  statuses: [false, false, false, false],
  followUps: 0,
};

// تمام اعداد قابل مشاهده را بدون تغییر مقدار محاسباتی، به رقم فارسی تبدیل می‌کند.
const faDigits = (value: number | string) =>
  String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

/**
 * مجموعه آیکن داخلی پروژه.
 * نگه‌داشتن SVGها در این کامپوننت، نیاز به کتابخانه آیکن خارجی را حذف می‌کند.
 */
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
    chevron: <path d="m9 18 6-6-6-6" />,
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
    chat: (
      <>
        <path d="M21 12a8 8 0 0 1-9 8 9 9 0 0 1-4-.9L3 21l1.8-4A8 8 0 1 1 21 12Z" />
      </>
    ),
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

// navigation پایین فقط tab فعال را به App گزارش می‌دهد و router جداگانه‌ای ندارد.
function Nav({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const items: { key: Tab; label: string; icon: IconName }[] = [
    { key: "buyers", label: "خریداران", icon: "users" },
    { key: "sellers", label: "فروشندگان", icon: "tag" },
    { key: "backup", label: "پشتیبان‌گیری", icon: "database" },
  ];
  return (
    <nav className="bottom-nav" aria-label="ناوبری اصلی">
      {items.map((item) => (
        <button
          key={item.key}
          className={tab === item.key ? "nav-item active" : "nav-item"}
          onClick={() => onChange(item.key)}
        >
          <Icon name={item.icon} size={21} />
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

/**
 * نمایش یک پرونده در فهرست.
 * menuOpen یک state صرفاً بصری است؛ تغییر پیگیری از طریق callback در App ذخیره می‌شود.
 */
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
  const labels =
    record.kind === "buyers"
      ? ["استوری", "فرم", "کانال", "مشاوره"]
      : ["استوری", "فرم", "کانال", "دیوار"];
  const icons: IconName[] = [
    "story",
    "form",
    "channel",
    record.kind === "buyers" ? "chat" : "wall",
  ];
  const done = record.statuses.filter(Boolean).length;
  return (
    <article className="file-card">
      <div className="card-clickable" onClick={onEdit}>
        <div className="card-head">
          <div>
            <h2>{record.customer}</h2>
            <p className="car-name">
              <Icon name="car" size={18} />
              {record.car}
            </p>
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
          <b className="progress">{faDigits(done)} از ۴</b>
        </div>
      </div>
      <div className="follow-row">
        <span>پیگیری</span>
        <div className="mini-stepper">
          <button
            aria-label="کاهش پیگیری"
            disabled={record.followUps === 0}
            onClick={() => onFollowUp(-1)}
          >
            −
          </button>
          <strong>{faDigits(record.followUps)}</strong>
          <button aria-label="افزایش پیگیری" onClick={() => onFollowUp(1)}>
            +
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * صفحه مشترک خریدار و فروشنده.
 * جستجو و فیلتر روی records ورودی انجام می‌شود تا داده اصلی دست‌نخورده بماند.
 */
function ListScreen({
  kind,
  records,
  onNew,
  onEdit,
  onDelete,
  onFollowUp,
  onBackup,
}: {
  kind: Kind;
  records: FileRecord[];
  onNew: () => void;
  onEdit: (record: FileRecord) => void;
  onDelete: (record: FileRecord) => void;
  onFollowUp: (id: number, delta: number) => void;
  onBackup: () => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("همه");
  const [banner, setBanner] = useState(true);
  const [loading, setLoading] = useState(true);
  // اسکلت کوتاه، تغییر صفحه را نرم‌تر می‌کند و داده واقعی را با تأخیر بسیار کم نشان می‌دهد.
  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => setLoading(false), 320);
    return () => window.clearTimeout(timer);
  }, [kind]);
  const filters = ["همه", "فرم پر نشده", "انتقال نیافته به کانال", "بدون پیگیری"];
  // useMemo فقط هنگام تغییر داده، جستجو یا فیلتر، فهرست قابل نمایش را دوباره می‌سازد.
  const visible = useMemo(
    () =>
      records.filter((record) => {
        const matchesSearch = [record.customer, record.car, record.owner].some((value) =>
          value.toLowerCase().includes(search.trim().toLowerCase()),
        );
        if (!matchesSearch) return false;
        if (filter === "فرم پر نشده") return !record.statuses[1];
        if (filter === "انتقال نیافته به کانال") return !record.statuses[2];
        if (filter === "بدون پیگیری") return record.followUps === 0;
        if (filter.startsWith("مسئول:")) return record.owner === filter.replace("مسئول: ", "");
        return true;
      }),
    [records, search, filter],
  );

  return (
    <>
      <main className="page list-page">
        <header className="page-header">
          <div>
            <h1>{kind === "buyers" ? "خریداران" : "فروشندگان"}</h1>
            <p>{faDigits(records.length)} پرونده ثبت‌شده</p>
          </div>
          <div className="app-mark">
            <Icon name={kind === "buyers" ? "users" : "tag"} />
          </div>
        </header>

        <label className="search-box">
          <Icon name="search" size={21} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در نام مشتری، خودرو، مسئول فایل..."
          />
          {search && (
            <button aria-label="پاک کردن جستجو" onClick={() => setSearch("")}>
              <Icon name="close" size={18} />
            </button>
          )}
        </label>

        <div className="filter-wrap">
          <div className="filter-scroll">
            {filters.map((item) => {
              return (
                <button
                  key={item}
                  className={filter === item ? "chip active" : "chip"}
                  onClick={() => setFilter(item)}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {banner && (
          <div className="backup-banner">
            <Icon name="warning" size={22} />
            <p>بیش از ۷ روز از آخرین پشتیبان‌گیری گذشته. همین حالا خروجی بگیرید</p>
            <button className="banner-action" onClick={onBackup}>
              خروجی
            </button>
            <button className="banner-close" aria-label="بستن" onClick={() => setBanner(false)}>
              <Icon name="close" size={17} />
            </button>
          </div>
        )}

        <section className="records-list">
          {loading &&
            [1, 2].map((item) => (
              <div className="file-card skeleton-card" key={item} aria-hidden="true">
                <div className="skeleton-line wide" />
                <div className="skeleton-line medium" />
                <div className="skeleton-line short" />
                <div className="skeleton-pills">
                  <i />
                  <i />
                  <i />
                </div>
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
              <button className="primary-button compact" onClick={onNew}>
                ثبت اولین پرونده
              </button>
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
      <button className="fab" onClick={onNew}>
        <span>+</span> پرونده جدید
      </button>
    </>
  );
}

// کنترل وضعیت بدون state داخلی؛ منبع حقیقت همیشه FormState والد است.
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

/**
 * فرم تمام‌صفحه افزودن و ویرایش.
 * وجود record حالت ویرایش و null بودن آن حالت ساخت پرونده جدید را مشخص می‌کند.
 */
function FileSheet({
  kind,
  record,
  onClose,
  onSave,
  onRequestDelete,
}: {
  kind: Kind;
  record: FileRecord | null;
  onClose: () => void;
  onSave: (form: FormState) => void;
  onRequestDelete: () => void;
}) {
  const [form, setForm] = useState<FormState>(() =>
    record
      ? {
          customer: record.customer,
          car: record.car,
          wantedCar: record.wantedCar || "",
          owner: record.owner,
          source: record.source,
          statuses: [...record.statuses],
          followUps: record.followUps,
        }
      : { ...emptyForm, statuses: [...emptyForm.statuses] },
  );
  const [submitted, setSubmitted] = useState(false);
  const customerRef = useRef<HTMLInputElement>(null);
  // helper عمومی برای تغییر یک فیلد بدون mutate کردن object فرم.
  const update = (key: keyof FormState, value: FormState[keyof FormState]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const submit = () => {
    setSubmitted(true);
    // نام مشتری تنها فیلد اجباری فعلی است؛ در خطا focus به همان input برمی‌گردد.
    if (!form.customer.trim()) {
      customerRef.current?.focus();
      return;
    }
    onSave(form);
  };
  const statusLabels =
    kind === "buyers"
      ? ["تولید محتوای استوری", "پرشدن فرم", "انتقال به کانال فایل‌ها", "مشاوره خرید"]
      : ["تولید محتوای استوری", "پرشدن فرم", "انتقال به کانال فایل‌ها", "آگهی دیوار"];

  return (
    <div className="sheet-layer" role="dialog" aria-modal="true">
      <div className="sheet">
        <header className="sheet-header">
          <button className="icon-button" onClick={onClose} aria-label="بستن">
            <Icon name="close" />
          </button>
          <h1>
            {record ? "ویرایش پرونده" : `پرونده جدید ${kind === "buyers" ? "خریدار" : "فروشنده"}`}
          </h1>
          <span className="header-spacer" />
        </header>
        <div className="form-scroll">
          <section className="form-section">
            <h2>
              <span>۱</span> اطلاعات مشتری
            </h2>
            <label className={submitted && !form.customer.trim() ? "field error" : "field"}>
              <span>
                نام مشتری <b>*</b>
              </span>
              <input
                ref={customerRef}
                value={form.customer}
                onChange={(e) => update("customer", e.target.value)}
                placeholder="مثلاً علی رضایی"
                autoComplete="name"
              />
              {submitted && !form.customer.trim() && <small>نام مشتری الزامی است</small>}
            </label>
            <label className="field">
              <span>{kind === "buyers" ? "خودرو درخواستی" : "نام خودرو"}</span>
              <input
                value={form.car}
                onChange={(e) => update("car", e.target.value)}
                placeholder={kind === "buyers" ? "مثلاً پژو ۲۰۶ تیپ ۵" : "مثلاً کیا سراتو ۱۴۰۱"}
              />
            </label>
            {kind === "sellers" && (
              <label className="field">
                <span>
                  خودرو درخواستی در صورت خرید <em>اختیاری</em>
                </span>
                <input
                  value={form.wantedCar}
                  onChange={(e) => update("wantedCar", e.target.value)}
                  placeholder="نام خودرو"
                />
              </label>
            )}
          </section>

          <section className="form-section">
            <h2>
              <span>۲</span> اطلاعات فایل
            </h2>
            <label className="field">
              <span>مبدا فایل</span>
              <input
                value={form.source}
                onChange={(e) => update("source", e.target.value)}
                placeholder="مثلاً دیوار"
              />
            </label>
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
            <label className="field">
              <span>مسئول فایل</span>
              <input
                value={form.owner}
                onChange={(e) => update("owner", e.target.value)}
                placeholder="مثلاً احمدی"
              />
            </label>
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
              <span>۳</span> وضعیت‌ها
            </h2>
            <div className="toggle-group">
              {statusLabels.map((label, index) => (
                <Toggle
                  key={label}
                  label={label}
                  checked={form.statuses[index]}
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
              <span>۴</span> پیگیری‌ها
            </h2>
            <div className="counter-row">
              <span>تعداد پیگیری‌ها</span>
              <div className="large-stepper">
                <button
                  type="button"
                  disabled={form.followUps === 0}
                  onClick={() => update("followUps", Math.max(0, form.followUps - 1))}
                >
                  −
                </button>
                <strong>{faDigits(form.followUps)}</strong>
                <button type="button" onClick={() => update("followUps", form.followUps + 1)}>
                  +
                </button>
              </div>
            </div>
          </section>

          {record && (
            <button className="delete-file" onClick={onRequestDelete}>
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
      </div>
    </div>
  );
}

/**
 * صفحه مدیریت پشتیبان.
 * انتخاب فایل واقعی است، اما parse و export CSV در نسخه فعلی فقط شبیه‌سازی رابط است.
 */
function BackupScreen({ onToast }: { onToast: (text: string) => void }) {
  const [importDialog, setImportDialog] = useState<Kind | null>(null);
  const [pendingImport, setPendingImport] = useState<Kind>("buyers");
  const inputRef = useRef<HTMLInputElement>(null);
  const exportCsv = () => onToast("خروجی آماده شد");
  return (
    <main className="page backup-page">
      <header className="page-header backup-title">
        <div>
          <h1>پشتیبان‌گیری</h1>
          <p>مدیریت خروجی و ورود اطلاعات</p>
        </div>
        <div className="app-mark">
          <Icon name="database" />
        </div>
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
      {(["buyers", "sellers"] as Kind[]).map((kind) => (
        <section className="backup-section" key={kind}>
          <div className="backup-section-head">
            <div className="section-icon">
              <Icon name={kind === "buyers" ? "users" : "tag"} />
            </div>
            <div>
              <h2>پرونده‌های {kind === "buyers" ? "خریداران" : "فروشندگان"}</h2>
              <p>{kind === "buyers" ? "۳" : "۲"} پرونده ثبت‌شده</p>
            </div>
          </div>
          <div className="backup-actions">
            <button className="primary-button" onClick={exportCsv}>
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
      <p className="backup-note">
        <Icon name="warning" size={16} />
        برای اطمینان، فایل خروجی را در فضای امن نگه دارید.
      </p>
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

// دیالوگ عمومی برای عملیات‌هایی که به تأیید صریح کاربر نیاز دارند.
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

/**
 * ریشه و هماهنگ‌کننده برنامه.
 * این کامپوننت مالک رکوردها، tab، modalها و پیام‌های سراسری است.
 */
export default function App() {
  // مقدار اولیه ابتدا از مرورگر خوانده می‌شود و در نبود آن داده نمونه نمایش داده می‌شود.
  const [tab, setTab] = useState<Tab>("buyers");
  const [records, setRecords] = useState<FileRecord[]>(() => {
    try {
      const saved = localStorage.getItem("car-files");
      return saved ? JSON.parse(saved) : initialRecords;
    } catch {
      return initialRecords;
    }
  });
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [sheet, setSheet] = useState<{ kind: Kind; record: FileRecord | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileRecord | null>(null);
  const [toast, setToast] = useState("");

  // هر تغییر records را persist می‌کند؛ خطای private mode به هشدار داخل UI تبدیل می‌شود.
  useEffect(() => {
    try {
      localStorage.setItem("car-files", JSON.stringify(records));
    } catch {
      setStorageUnavailable(true);
    }
  }, [records]);
  // toast بعد از زمان کوتاه خودکار بسته می‌شود و timer هنگام unmount پاک خواهد شد.
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (text: string) => setToast(text);
  // یک مسیر مشترک برای create و update؛ تشخیص حالت با sheet.record انجام می‌شود.
  const saveRecord = (form: FormState) => {
    if (!sheet) return;
    if (sheet.record) {
      setRecords((items) =>
        items.map((item) => (item.id === sheet.record?.id ? { ...item, ...form } : item)),
      );
    } else {
      setRecords((items) => [
        {
          id: Date.now(),
          kind: sheet.kind,
          customer: form.customer,
          car: form.car,
          wantedCar: form.wantedCar,
          owner: form.owner || "ثبت نشده",
          source: form.source || "ثبت نشده",
          date: "۲۳ آبان ۱۴۰۵",
          statuses: form.statuses,
          followUps: form.followUps,
        },
        ...items,
      ]);
    }
    setSheet(null);
    showToast("ذخیره شد");
  };
  // حذف immutable با filter انجام می‌شود تا React تغییر state را درست تشخیص دهد.
  const removeRecord = (record: FileRecord) => {
    setRecords((items) => items.filter((item) => item.id !== record.id));
    setDeleteTarget(null);
    setSheet(null);
    showToast("حذف شد");
  };

  // backup نوع پرونده ندارد؛ در دو tab دیگر نوع فعال از نام tab به دست می‌آید.
  const activeKind = tab === "sellers" ? "sellers" : "buyers";
  return (
    <div className="app-shell" dir="rtl">
      {storageUnavailable && (
        <div className="storage-warning">
          <Icon name="warning" size={19} />
          حافظه مرورگر در دسترس نیست. داده‌ها ذخیره نمی‌شوند.
        </div>
      )}
      {tab === "backup" ? (
        <BackupScreen onToast={showToast} />
      ) : (
        <ListScreen
          kind={activeKind}
          records={records.filter((record) => record.kind === activeKind)}
          onNew={() => setSheet({ kind: activeKind, record: null })}
          onEdit={(record) => setSheet({ kind: activeKind, record })}
          onDelete={setDeleteTarget}
          onFollowUp={(id, delta) =>
            setRecords((items) =>
              items.map((item) =>
                item.id === id ? { ...item, followUps: Math.max(0, item.followUps + delta) } : item,
              ),
            )
          }
          onBackup={() => setTab("backup")}
        />
      )}
      <Nav tab={tab} onChange={setTab} />
      {sheet && (
        <FileSheet
          kind={sheet.kind}
          record={sheet.record}
          onClose={() => setSheet(null)}
          onSave={saveRecord}
          onRequestDelete={() => sheet.record && setDeleteTarget(sheet.record)}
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
