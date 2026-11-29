# Car Files Tracker

برنامه‌ی موبایل‌محور و فارسی (RTL) برای ثبت پرونده‌های خریدار، فروشنده و VIP. حالا همه‌ی کارشناس‌ها یک مجموعه‌ی مشترک را روی سرور می‌بینند.

```
مرورگر (React/Vite)  ──/api (کوکی نشست)──▶  سرور Go (یک باینری)  ──▶  SQLite (یک فایل)
        ▲                                         │
        └────────── فایل‌های build (dist) ◀───────┘   همان سرور فرانت را هم سرو می‌کند
```

یک سرویس و یک origin: فرانت و API هم‌دامنه‌اند، پس CORS ندارید و کوکی `SameSite=Lax` کافی است.

## ساختار مخزن

```
src/                      فرانت (React + Vite + TS)
  lib/api.ts              تنها جایی که fetch دارد؛ قرارداد با سرور
  lib/sync.ts             ارسال دسته‌ای (ایمپورت CSV و انتقال داده‌ی قدیمی)
  lib/migration.ts        انتقال یک‌باره‌ی داده‌ی IndexedDB قدیمی به سرور
  hooks/useAuth.ts        وضعیت ورود (checking / anonymous / authenticated / unreachable)
  hooks/useFiles.ts       لیست مشترک: بارگذاری، polling هر ۱۵ ثانیه، نوشتن با قفل نسخه
  LoginScreen.tsx, auth.css
  lib/storage.ts          IndexedDB؛ دیگر منبع داده نیست، فقط برای خواندن داده‌ی قدیمی
server/                   بک‌اند Go
  cmd/server/             main، مسیرها، دستورهای user و backup، تست‌ها
  internal/{config,db,auth,files,httpx}
deploy/                   service، Caddyfile، env نمونه، backup.sh، deploy.sh
```

## اجرای محلی (توسعه)

۱. یک بار، وابستگی‌های Go را بگیرید (`go.sum` ساخته می‌شود؛ آن را commit کنید):

```bash
cd server && go mod tidy
```

۲. سرور (ترمینال اول). در توسعه کوکی Secure خاموش است چون `http://localhost` است:

```bash
cd server
export COOKIE_SECURE=false DB_PATH=./data/app.db STATIC_DIR=../dist
go run ./cmd/server user add ali --name "علی"      # رمز را مخفی می‌پرسد (حداقل ۸ کاراکتر)
go run ./cmd/server                                 # روی :8080
```

۳. فرانت (ترمینال دوم). در `vite.config.ts`، داخل بلوک `server: { ... }` (کنار `strictPort`) این را اضافه کنید:

```ts
proxy: { "/api": { target: "http://127.0.0.1:8080" } },
```

سپس `pnpm dev` و آدرس را باز کنید؛ درخواست‌های `/api` به Go می‌روند.

`.gitignore` را با این خط‌ها کامل کنید: `server/data/`، `*.db`، `*.db.gz`، `file-app.bin`.

## تنظیمات سرور (متغیر محیطی)

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `ADDR` | `:8080` | آدرس گوش‌دادن (پشت Caddy: `127.0.0.1:8080`) |
| `DB_PATH` | `./data/app.db` | فایل SQLite |
| `STATIC_DIR` | `./dist` | خروجی `pnpm build` |
| `COOKIE_SECURE` | `true` | فقط در توسعه‌ی http برابر `false` |
| `SESSION_TTL_HOURS` | `720` | طول عمر نشست (۳۰ روز) |
| `TRUST_PROXY` | `false` | `true` فقط پشت Caddy/nginx؛ آی‌پی کلاینت از `X-Forwarded-For` |

## مدیریت کاربران (روی سرور)

```bash
sudo -u file-app /opt/file-app/cli.sh user add reza --name "رضا"
sudo -u file-app /opt/file-app/cli.sh user passwd reza   # رمز جدید؛ نشست‌های قبلی او بسته می‌شود
sudo -u file-app /opt/file-app/cli.sh user list
sudo -u file-app /opt/file-app/cli.sh user delete reza   # پرونده‌هایش می‌مانند (فقط «ثبت‌کننده» خالی می‌شود)
```

رمز هیچ‌وقت آرگومان نیست؛ از prompt مخفی (یا یک خط stdin در حالت pipe) خوانده می‌شود.

## راه‌اندازی اولیه‌ی سرور (VPS اوبونتو، یک بار)

نیاز: یک VPS لینوکس و یک دامنه یا زیردامنه که A record آن به سرور اشاره کند (برای HTTPS؛ بدون HTTPS کوکی Secure کار نمی‌کند و قابلیت‌های مرورگر محدود می‌شوند).

```bash
sudo useradd --system --home /var/lib/file-app --shell /usr/sbin/nologin file-app
sudo mkdir -p /opt/file-app /var/lib/file-app
sudo chown $USER /opt/file-app                 # تا deploy.sh بتواند آپلود کند
sudo chown file-app:file-app /var/lib/file-app && sudo chmod 750 /var/lib/file-app

sudo cp deploy/file-app.env.example /etc/file-app.env      # و در صورت نیاز ویرایش
sudo cp deploy/file-app.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable file-app

sudo apt install -y caddy                       # سپس دامنه را در deploy/Caddyfile بنویسید:
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

اولین دیپلوی از کامپیوتر خودتان (نیاز: pnpm، go، rsync، ssh):

```bash
bash deploy/deploy.sh user@your-server
```

بعد از اولین دیپلوی، کاربرها را بسازید (بخش بالا) و آدرس را روی گوشی باز کنید.
هر آپدیت بعدی فقط همین یک دستور است. (build ‏Go بدون CGO است، پس از ویندوز و مک هم برای لینوکس کامپایل می‌شود.)

## پشتیبان‌گیری

```bash
echo '15 3 * * * file-app /opt/file-app/backup.sh >> /var/lib/file-app/backup.log 2>&1' | sudo tee /etc/cron.d/file-app
```

هر شب نسخه‌ی سازگار دیتابیس (`VACUUM INTO`، ایمن حین کار سرور) در `/var/lib/file-app/backups` فشرده می‌شود و نسخه‌های بیش از ۱۴ روز پاک می‌شوند. **همان دیسک پشتیبان واقعی نیست:** هفته‌ای یک بار پوشه را روی کامپیوتر خودتان کپی کنید (`rsync -az user@server:/var/lib/file-app/backups/ ./backups/`).

بازیابی: `sudo systemctl stop file-app`، فایل `.db.gz` را باز کنید و به‌جای `/var/lib/file-app/app.db` بگذارید (مالک `file-app`)، سپس `start`.
خروجی CSV داخل برنامه هم هنوز هست (نسخه‌ی شخصی یا انتقال داده)، اما یادآور هفتگی خاموش شده چون سرور خودش پشتیبان می‌گیرد.

## سینک بودن فرانت و بک (قرارداد)

یک قاعده: **سرور فقط چهار چیز را می‌شناسد؛ بقیه‌ی فیلدها را بدون دستکاری نگه می‌دارد.**

| | چه کسی تعیین می‌کند |
|---|---|
| `id` | کلاینت (UUID)؛ اگر نفرستد سرور می‌سازد. ارسال دوباره‌ی همان id → `409 already_exists` |
| `kind` | کلاینت، فقط هنگام ساخت (بعداً تغییر نمی‌کند) |
| `customer` | کلاینت؛ تنها فیلد داده که سرور اعتبارسنجی می‌کند (غیرخالی) |
| `version`, `createdBy`, `updatedBy`, `updatedAt` | **فقط سرور** (ورودی‌شان نادیده گرفته می‌شود) |
| `createdAt` | سرور؛ فقط هنگام ساخت اگر کلاینت بفرستد حفظ می‌شود (برای تاریخ اصلی داده‌ی منتقل‌شده/CSV) |

چرخه‌ی ذخیره: `PUT /api/files/:id` با `version` همان نسخه‌ای که کاربر دیده. اگر دیگری زودتر ذخیره کرده باشد، سرور `409 version_conflict` به‌همراه نسخه‌ی فعلی می‌دهد؛ برنامه آن را جایگزین می‌کند، فرم را می‌بندد و پیام می‌دهد. هیچ ویرایشی بی‌صدا رونویسی نمی‌شود.

### فیلد جدید اضافه می‌کنید؟ (مثل `cancelReason`)
فقط فرانت: `types/file.ts` ← `config/fields.ts` (ستون CSV) ← فرم. **سرور و دیتابیس تغییر نمی‌کنند.** رکوردهای قدیمی که فیلد را ندارند با `normalizeRecord` مقدار پیش‌فرض می‌گیرند.

### چه چیزی سرور را عوض می‌کند؟
ستون/جدول جدید، قانون اعتبارسنجی سمت سرور، یا قابلیت جستجو/فیلتر سمت سرور. اگر دیتابیس تغییر کرد، `schema` در `server/internal/db/db.go` را با migration امن (نه فقط `IF NOT EXISTS`) به‌روز کنید.

### بقیه‌ی رفتارها
- لیست هر ۱۵ ثانیه (فقط وقتی تب دیده می‌شود) و با برگشتن به برنامه به‌روز می‌شود. قطع اینترنت: داده‌ی قبلی می‌ماند و نوار «ارتباط با سرور برقرار نیست» با دکمه‌ی «تلاش دوباره» می‌آید.
- `401` در هر درخواست = برگشت به صفحه‌ی ورود. حذف پرونده برای همه است (دسترسی همه برابر).
- **انتقال داده‌ی قدیمی:** بعد از اولین ورود، اگر روی همان مرورگر پرونده‌ای در IndexedDB مانده باشد، پیشنهاد انتقال می‌آید (جدیدها اضافه، نسخه‌ی محلیِ جدیدتر جایگزین، بقیه رد می‌شوند). فقط بعد از انتقال کاملاً موفق، نسخه‌ی مرورگر پاک می‌شود.
- ایمپورت CSV همان قانون قبلی را دارد (`updatedAt` جدیدتر برنده)، ولی حالا روی سرور اعمال می‌شود.

## تست‌ها

```bash
cd server && go test -race ./...     # ورود، نشست، CRUD، 409، rate limit، SPA، backup و ...
```

## تغییر نسبت به `backend-spec.md`
این‌ها آگاهانه فرق دارند چون فرانتِ فعلی از زمان نوشتن سند جلو رفته:

- `files.id` از نوع TEXT (UUID کلاینت) است نه عدد خودکار: ایمپورت CSV، انتقال داده و تلاش مجدد بدون تکرار فقط با id پایدار ممکن است.
- `createdAt` هنگام ساخت اگر بیاید حفظ می‌شود (فقط برای تاریخ اصلی). `updatedAt` همیشه سرور.
- `created_by`/`updated_by` با `ON DELETE SET NULL` تا حذف یک کاربر با پرونده‌هایش گیر نکند.
- داده‌ی قدیمی در IndexedDB است نه `localStorage`، و `followUps`/`statuses` دیگر وجود ندارند.
- افزوده‌ها: متغیر `TRUST_PROXY`، دستور `server backup`، و پاسخ `413 body_too_large` برای بدنه‌ی بزرگ‌تر از ۱۲۸KB.
- یک اتصال SQLite (`MaxOpenConns(1)`) عمداً؛ برای چند کارشناس کافی است و PRAGMAها روی همه‌ی کوئری‌ها اعمال می‌شوند.
