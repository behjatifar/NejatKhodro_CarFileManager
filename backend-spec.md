# مستند بک‌اند مشترک پرونده‌ها (Go + SQLite)

هدف: همه کارشناس‌ها با نام کاربری و رمز وارد شوند و **یک مجموعه پرونده مشترک** را ببینند. هر پرونده‌ای که یکی اضافه، ویرایش یا حذف کند، برای بقیه هم همان‌طور باشد.

این سند برای اجرای agentic نوشته شده است. هر مرحله هدف، فایل‌ها و معیار پذیرش مشخص دارد.

---

## ۱. فلو نهایی

1. کارشناس صفحه ورود را می‌بیند و نام کاربری و رمز را وارد می‌کند.
2. پس از ورود موفق، همه پرونده‌های ذخیره‌شده (همه کارشناس‌ها) در سه تب خریدار، فروشنده و VIP نمایش داده می‌شود.
3. پرونده جدید اضافه شود ← در دیتابیس سرور ذخیره می‌شود ← بقیه کارشناس‌ها در تازه‌سازی بعدی (حداکثر ۱۵ ثانیه) آن را می‌بینند.
4. حذف پرونده ← از دیتابیس پاک می‌شود ← برای همه حذف می‌شود.
5. ویرایش و پیگیری سریع (+ و −) هم همین‌طور مشترک است.
6. خروج از حساب ← نشست پاک می‌شود و دوباره صفحه ورود نمایش داده می‌شود.

**خارج از محدوده فعلی:** نقش و سطح دسترسی (همه کارشناس‌ها دسترسی برابر دارند)، ثبت‌نام عمومی، بازیابی رمز، realtime با WebSocket، تاریخ شمسی خودکار، CSV.

---

## ۲. تصمیم‌های معماری (تغییر ندهید مگر دلیل قوی باشد)

| موضوع | تصمیم | دلیل |
| --- | --- | --- |
| زبان و سرور | Go (حداقل ۱.۲۲) با `net/http` استاندارد و ServeMux جدید | بدون فریم‌ورک؛ مسیریابی با method و path پارامتر |
| دیتابیس | SQLite با درایور `modernc.org/sqlite` | pure Go، بدون CGO، build ساده و یک فایل باینری |
| رمز | `golang.org/x/crypto/bcrypt` | استاندارد و ساده |
| نشست | توکن تصادفی مات (opaque) در کوکی `HttpOnly` | ساده‌تر و امن‌تر از JWT برای این اندازه |
| ذخیره پرونده | ستون‌های ثابت + یک ستون `data` از نوع JSON | مدل پرونده مرتب تغییر می‌کند؛ مهاجرت دیتابیس برای هر فیلد جدید لازم نیست |
| سرو فرانت | همان سرور Go فایل‌های `dist/` را سرو می‌کند | همه‌چیز هم‌مبدأ است؛ CORS و مشکل کوکی ندارد |
| تازه‌سازی | polling هر ۱۵ ثانیه | برای چند کارشناس کافی است |
| تداخل ویرایش | قفل خوش‌بینانه با `version` | جلوگیری از بازنویسی ناخواسته ویرایش دیگری |
| ساخت کاربر | فقط با دستور CLI روی سرور | نیازی به endpoint ثبت‌نام نیست |

---

## ۳. ساختار مخزن

```text
/
├── src/ ...                  فرانت‌اند فعلی (React)
├── dist/                     خروجی pnpm build (توسط Go سرو می‌شود)
├── server/
│   ├── go.mod
│   ├── cmd/server/main.go    راه‌اندازی، کانفیگ، دستورات CLI
│   └── internal/
│       ├── config/           خواندن env
│       ├── db/               اتصال، migration، queryها
│       ├── auth/             bcrypt، نشست، middleware
│       ├── files/            handlerها و اعتبارسنجی پرونده
│       └── httpx/            helperهای JSON و خطا
├── deploy/
│   ├── file-app.service      واحد systemd
│   └── Caddyfile
└── backend-spec.md           همین سند
```

متغیرهای محیطی:

| نام | پیش‌فرض | توضیح |
| --- | --- | --- |
| `ADDR` | `:8080` | آدرس listen |
| `DB_PATH` | `./data/app.db` | مسیر فایل SQLite |
| `STATIC_DIR` | `./dist` | مسیر فرانت build شده |
| `COOKIE_SECURE` | `true` | در توسعه محلی `false` |
| `SESSION_TTL_HOURS` | `720` | عمر نشست (۳۰ روز) |

---

## ۴. دیتابیس

هنگام راه‌اندازی، migration به‌صورت idempotent اجرا شود. بعد از باز کردن دیتابیس این‌ها اجرا شود: `PRAGMA journal_mode=WAL`، `PRAGMA foreign_keys=ON`، `PRAGMA busy_timeout=5000`.

```sql
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name  TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,          -- SHA-256 توکن؛ خود توکن ذخیره نشود
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL CHECK (kind IN ('buyers','sellers','vip')),
  data       TEXT NOT NULL,              -- JSON: بقیه فیلدهای FileRecord
  version    INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES users(id),
  updated_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_files_kind ON files(kind);
```

زمان‌ها به‌صورت RFC 3339 و UTC ذخیره شوند.

---

## ۵. API

همه مسیرها زیر `/api` هستند و JSON می‌گیرند و برمی‌گردانند. به‌جز `login`، همه نیاز به نشست معتبر دارند و در غیر این صورت `401` می‌دهند.

### قالب خطا (برای همه)

```json
{ "error": { "code": "invalid_credentials", "message": "نام کاربری یا رمز اشتباه است" } }
```

### احراز هویت

| متد و مسیر | بدنه | موفقیت | خطا |
| --- | --- | --- | --- |
| `POST /api/login` | `{ "username": "...", "password": "..." }` | `200` + کوکی نشست + `{ "user": { "id", "username", "displayName" } }` | `401 invalid_credentials`، `429 too_many_attempts` |
| `POST /api/logout` | ندارد | `204` + پاک‌کردن کوکی | |
| `GET /api/me` | ندارد | `200 { "user": {...} }` | `401` |

کوکی نشست: نام `session`، `HttpOnly`، `SameSite=Lax`، `Path=/`، `Secure` طبق `COOKIE_SECURE`، و `Max-Age` برابر `SESSION_TTL_HOURS`.

### پرونده‌ها

| متد و مسیر | توضیح | موفقیت |
| --- | --- | --- |
| `GET /api/files` | همه پرونده‌ها (همه کارشناس‌ها)، با فیلتر اختیاری `?kind=buyers` | `200 { "files": [File, ...] }` |
| `POST /api/files` | ساخت پرونده | `201 File` |
| `PUT /api/files/{id}` | ویرایش کامل | `200 File` |
| `DELETE /api/files/{id}` | حذف | `204` |

#### شکل `File` در پاسخ

فیلدهای `data` در سطح بالا ادغام می‌شوند تا با `FileRecord` فرانت سازگار باشد:

```json
{
  "id": 12,
  "kind": "buyers",
  "customer": "...",
  "car": "...",
  "owner": "...",
  "source": "...",
  "statuses": [true, false, false, true],
  "followUps": 2,
  "version": 3,
  "createdBy": { "id": 1, "displayName": "علی" },
  "updatedBy": { "id": 2, "displayName": "رضا" },
  "createdAt": "2026-11-23T10:00:00Z",
  "updatedAt": "2026-11-23T11:30:00Z"
}
```

فیلدهای `id`، `version`، `createdBy`، `updatedBy`، `createdAt`، `updatedAt` فقط توسط سرور تعیین می‌شوند و اگر در بدنه ورودی آمدند نادیده گرفته شوند. هر فیلد ناشناخته دیگر داخل `data` ذخیره شود (بدون دستکاری)، تا افزودن فیلد جدید در فرانت نیاز به تغییر سرور نداشته باشد.

#### قواعد

- `POST`: `kind` باید یکی از `buyers|sellers|vip` باشد و `customer` نباید خالی باشد، وگرنه `400 validation_error`. سرور `version=1` می‌گذارد.
- `PUT`: بدنه باید `version` فعلی که کلاینت دیده را شامل شود. اگر با نسخه دیتابیس برابر نبود: `409 version_conflict` و پاسخ شامل نسخه فعلی پرونده است (`{ "error": {...}, "current": File }`). در موفقیت، `version` یک واحد زیاد شود و `updatedBy` و `updatedAt` به‌روز شود. `kind` قابل تغییر نیست.
- `PUT` یا `DELETE` روی id ناموجود: `404 not_found`.
- حداکثر اندازه بدنه ۱۲۸ کیلوبایت (`http.MaxBytesReader`).
- حذف **حذف سخت** است (مطابق نیاز). برای کم‌کردن ریسک حذف اشتباه، پشتیبان‌گیری روزانه لازم است (بخش ۹).

### سلامت سرور

`GET /api/health` ← `200 { "ok": true }` بدون نیاز به احراز هویت.

---

## ۶. دستورات CLI برای کاربران

با همان باینری سرور:

```text
server user add <username> [--name "نام نمایشی"]    رمز با prompt (بدون echo) خوانده شود
server user passwd <username>
server user list
server user delete <username>
```

رمز نباید در آرگومان خط فرمان یا لاگ ظاهر شود. حداقل طول رمز ۸ کاراکتر. با حذف کاربر، نشست‌هایش هم پاک می‌شود.

---

## ۷. امنیت (حداقل‌های الزامی)

- رمزها فقط با bcrypt (cost حداقل ۱۰) ذخیره شوند.
- توکن نشست ۳۲ بایت تصادفی از `crypto/rand` و در دیتابیس فقط هش آن.
- پاسخ ورود با نام کاربری اشتباه و رمز اشتباه یکسان باشد (بدون افشای وجود کاربر).
- محدودیت تلاش ورود: حداکثر ۵ تلاش ناموفق در دقیقه به ازای هر ترکیب IP و نام کاربری (حافظه داخلی کافی است).
- نشست‌های منقضی هنگام راه‌اندازی و دوره‌ای پاک شوند.
- هدرهای `X-Content-Type-Options: nosniff` و `Cache-Control: no-store` روی `/api/*`.
- سرور رمز، توکن و بدنه درخواست را لاگ نکند.
- اپ حتماً پشت HTTPS اجرا شود (Caddy).

---

## ۸. تغییرات فرانت‌اند

فایل‌های جدید (طبق ساختار پیشنهادی `document.md`، می‌شود در `src/` به‌صورت ساده هم گذاشت):

- `src/api.ts`: تابع‌های `login`, `logout`, `me`, `listFiles`, `createFile`, `updateFile`, `deleteFile`. همه با `fetch` و `credentials: "same-origin"`؛ در `401` یک رویداد یا callback برای برگشت به ورود فراخوانی شود.
- `src/LoginScreen.tsx`: فرم فارسی و RTL، دو input (حداقل فونت ۱۶px، target لمسی ۴۴px)، نمایش خطا، حالت loading.
- `src/useFiles.ts`: hook که پرونده‌ها را از سرور می‌خواند، هر ۱۵ ثانیه (و هنگام برگشت فوکوس به تب) دوباره می‌خواند و عملیات افزودن/ویرایش/حذف را انجام می‌دهد.

تغییر در `App.tsx`:

1. هنگام شروع `GET /api/me`؛ اگر `401` بود `LoginScreen` نمایش داده شود، وگرنه برنامه.
2. `localStorage` و `useEffect` ذخیره‌سازی حذف شوند. `records` از `useFiles` بیاید.
3. `id` از سرور می‌آید؛ `Date.now()` حذف شود.
4. `saveRecord` و `removeRecord` و `onFollowUp` به API وصل شوند. بهتر است بعد از موفقیت، پاسخ سرور در state جایگزین شود (نه حدس محلی).
5. در `409`: toast فارسی «این پرونده توسط کارشناس دیگری تغییر کرده؛ نسخه جدید بارگذاری شد» نمایش داده و پرونده تازه خوانده شود.
6. در خطای شبکه: toast خطا، و داده نمایش‌داده‌شده قبلی حفظ شود. حالت‌های loading و empty و error بررسی شوند.
7. دکمه «خروج» در `SettingsScreen` ← `POST /api/logout`.
8. نمایش اختیاری «ثبت‌شده توسط ...» در کارت یا فرم از `createdBy.displayName`.
9. **انتقال داده قدیمی:** اگر بعد از ورود، کلید `car-files` در `localStorage` داده داشت، یک دیالوگ «ورود داده‌های ذخیره‌شده روی این مرورگر به سرور» نمایش داده شود. پس از تأیید، رکوردها یکی‌یکی `POST` شوند و فقط پس از موفقیت کامل، کلید پاک شود.

توسعه محلی: در `vite.config.ts` برای `/api` یک `server.proxy` به `http://localhost:8080` اضافه شود.

> نکته: پیش‌نمایش Figma Make به سرور Go روی سیستم شما دسترسی ندارد. بک‌اند و اتصال به API را در مخزن محلی (با Claude Code یا Codex) انجام دهید و فرانت را با `pnpm build` و سرو توسط Go تست کنید.

---

## ۹. استقرار روی VPS

1. کامپایل: `GOOS=linux GOARCH=amd64 go build -o file-app ./cmd/server` (بدون CGO).
2. آپلود `file-app` و پوشه `dist/` روی سرور (مثلاً `/opt/file-app/`).
3. ساخت کاربر: `./file-app user add <username>`.
4. واحد systemd (`deploy/file-app.service`): اجرا با یک کاربر غیر root، `Restart=always`، `EnvironmentFile` برای متغیرها، و `WorkingDirectory` مناسب.
5. Caddy (`deploy/Caddyfile`) به‌عنوان reverse proxy روی `localhost:8080` با HTTPS خودکار (نیاز به دامنه).
6. پشتیبان روزانه با cron: `sqlite3 /opt/file-app/data/app.db ".backup '/opt/file-app/backups/app-$(date +%F).db'"` و نگهداری حداقل ۱۴ نسخه آخر. یک نسخه هم خارج از سرور نگه دارید.
7. فایروال: فقط پورت‌های ۸۰، ۴۴۳ و SSH باز باشد.

---

## ۱۰. مراحل اجرا برای agent

### مرحله ۱: بک‌اند

**کار:** پوشه `server/` طبق بخش ۳ بسازد؛ دیتابیس و migration، احراز هویت و نشست، endpointهای بخش ۵، دستورات CLI بخش ۶ و سرو فایل استاتیک (با fallback به `index.html` برای مسیرهای غیر `/api`) را پیاده کند.

**معیار پذیرش:**
- `go vet ./...` و `go test ./...` بدون خطا.
- تست‌های `httptest` برای: ورود موفق و ناموفق، `401` بدون نشست، ساخت/خواندن/ویرایش/حذف پرونده، `409` در نسخه قدیمی، اعتبارسنجی `kind` و `customer`، محدودیت تلاش ورود، و دیده‌شدن پرونده کاربر A توسط کاربر B.
- دو کاربر با `curl` وارد شوند و پرونده ساخته‌شده توسط یکی در `GET /api/files` دیگری دیده شود.

### مرحله ۲: فرانت‌اند

**کار:** بخش ۸ را اجرا کند.

**معیار پذیرش:**
- `pnpm format` و `pnpm build` موفق.
- بدون ورود، فقط صفحه ورود دیده شود؛ بعد از ورود پرونده‌ها نمایش داده شوند.
- با دو مرورگر و دو کاربر: افزودن، ویرایش و حذف در یکی ظرف ۱۵ ثانیه در دیگری دیده شود.
- ویرایش هم‌زمان یک پرونده ← پیام `409` درست نمایش داده شود.
- چک‌لیست بخش ۱۱ `document.md` (RTL، target لمسی، فونت ۱۶px، عرض‌های ۳۶۰ و ۴۳۰ و دسکتاپ).

### مرحله ۳: استقرار و مستندات

**کار:** فایل‌های `deploy/` را بنویسد، دستور بیلد و استقرار را در `README.md` بیاورد و `document.md` و `AGENTS.md` را به‌روزرسانی کند (جمله «پروژه backend ندارد» دیگر درست نیست؛ جریان داده، محدودیت‌های شناخته‌شده و نقشه فایل‌ها اصلاح شوند).

**معیار پذیرش:** طبق مراحل بخش ۹ از صفر روی یک سرور تمیز قابل اجرا باشد.

---

## ۱۱. پرامپت‌های آماده

**مرحله ۱:**
> فایل `backend-spec.md` را کامل بخوان. فقط «مرحله ۱: بک‌اند» را اجرا کن: پوشه `server/` با Go و SQLite طبق بخش‌های ۲ تا ۷. بعد از هر بخش اصلی تست بنویس. در پایان `go vet ./...` و `go test ./...` را اجرا کن و نتیجه را گزارش بده. به فرانت‌اند دست نزن.

**مرحله ۲:**
> فایل‌های `backend-spec.md`، `document.md` و `AGENTS.md` را بخوان. فقط «مرحله ۲: فرانت‌اند» را اجرا کن (بخش ۸). قراردادهای API دقیقاً طبق بخش ۵ باشد. همه متن‌های جدید فارسی و RTL باشند. در پایان `pnpm format` و `pnpm build` را اجرا کن. به سرور تغییری نده مگر ناسازگاری واضحی با سند ببینی؛ در آن صورت اول گزارش بده.

**مرحله ۳:**
> «مرحله ۳: استقرار و مستندات» از `backend-spec.md` را اجرا کن. فایل‌های `deploy/` را بساز، `README.md` را با دستور بیلد و استقرار کامل کن و `document.md` و `AGENTS.md` را با معماری جدید هماهنگ کن.

---

## ۱۲. تصمیم‌های باز (قبل از شروع روشن کنید)

1. **نوع هاست:** این سند فرض می‌کند VPS با دسترسی SSH دارید. اگر فقط هاست اشتراکی Node.js دارید، باید سرور با Node نوشته شود و بخش ۲ و ۱۰ تغییر کند.
2. **دامنه:** برای HTTPS خودکار با Caddy لازم است.
3. **تعداد کارشناس‌ها و حجم پرونده‌ها:** اگر از چند هزار پرونده بیشتر شود، `GET /api/files` باید صفحه‌بندی یا `ETag` بگیرد.
4. **حذف سخت:** اگر بعداً حذف اشتباه مشکل شد، ستون `deleted_at` و سطل بازیافت اضافه شود.
