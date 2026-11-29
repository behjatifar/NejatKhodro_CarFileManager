# مستند فنی پروژه

این سند معماری، مسیر فایل‌ها، جریان داده و روش توسعه‌ی سامانه‌ی پرونده‌های خودرو را توضیح می‌دهد. قوانین کار برای عامل‌های کدنویسی در `AGENTS.md` و راه‌اندازی و استقرار در `README.md` است.

## ۱. فناوری‌ها

| فناوری | کاربرد |
| --- | --- |
| React 19 | ساخت رابط و مدیریت state |
| TypeScript 5.7 (strict) | تعریف نوع داده و جلوگیری از خطاهای رایج |
| Vite 8 | سرور توسعه و build |
| Tailwind CSS 4 | فقط reset (Preflight)؛ بخش عمده‌ی ظاهر CSS اختصاصی است |
| oxfmt | قالب‌بندی خودکار فایل‌ها |
| Go 1.22+ | سرور: API و سرو فایل‌های build |
| SQLite (`modernc.org/sqlite`، بدون CGO) | پایگاه داده‌ی مشترک؛ یک فایل |
| bcrypt (`golang.org/x/crypto`) | هش رمز عبور |
| Caddy و systemd | HTTPS و اجرای دائمی روی VPS |

داده‌ها روی سرور ذخیره می‌شوند و همه‌ی کارشناس‌ها یک مجموعه را می‌بینند. IndexedDB مرورگر دیگر محل ذخیره‌ی داده نیست و فقط برای انتقال یک‌باره‌ی داده‌های نسخه‌های قدیمی خوانده می‌شود.

## ۲. نقشه‌ی فایل‌ها

### فرانت (`src/`)

| مسیر | مسئولیت |
| --- | --- |
| `index.html` | پوسته‌ی HTML که Vite پردازش می‌کند. |
| `src/main.tsx` | entry point؛ CSS عمومی را import و `App` را در `#root` render می‌کند. |
| `src/App.tsx` | دروازه‌ی ورود (`App`) و فضای کار (`Workspace`) با تمام کامپوننت‌های صفحه‌ها. هنوز یک فایل است. |
| `src/LoginScreen.tsx` | صفحه‌ی ورود، صفحه‌ی «در حال بارگذاری» و صفحه‌ی «ارتباط با سرور برقرار نیست». |
| `src/index.css` | فونت، design tokenها، استایل کامپوننت‌ها، animation و breakpointها. |
| `src/auth.css` | استایل ورود، خطای اتصال، دکمه‌ی «تلاش دوباره» و کارت حساب کاربری. |
| `src/types/file.ts` | مدل داده (`FileRecord`، `FormState`، `Kind` ...)؛ منبع حقیقت. |
| `src/config/fields.ts` | برچسب‌ها، toggleهای هر نوع و schema ستون‌های CSV. |
| `src/data/cars.json` | فهرست برند و مدل خودرو؛ static import. |
| `src/hooks/useAuth.ts` | وضعیت نشست: `checking`، `anonymous`، `unreachable`، `authenticated`. |
| `src/hooks/useFiles.ts` | لیست مشترک: بارگذاری، polling و نوشتن. |
| `src/lib/api.ts` | تنها ماژولی که `fetch` دارد؛ `ApiError` و `errorText`. |
| `src/lib/sync.ts` | ارسال دسته‌ای رکوردها (ایمپورت CSV و انتقال داده‌ی قدیمی). |
| `src/lib/migration.ts` | برنامه‌ریزی و پاک‌کردن داده‌ی قدیمی IndexedDB پس از انتقال. |
| `src/lib/storage.ts` | خواندن IndexedDB (فقط داده‌ی قدیمی). |
| `src/lib/money.ts`، `normalize.ts`، `phone.ts` | تابع‌های خالص پول، نرمال‌سازی متن/رقم و شماره تلفن. |
| `src/lib/records.ts`، `filters.ts`، `shareText.ts` | ساخت رکورد، جستجو/فیلتر/مرتب‌سازی، متن اشتراک‌گذاری. |
| `src/lib/csv.ts`، `backup.ts`، `download.ts` | خروجی/ورودی CSV، زمان آخرین خروجی، دانلود فایل. |

### بک‌اند (`server/`)

| مسیر | مسئولیت |
| --- | --- |
| `cmd/server/main.go` | شروع سرور، خاموش‌شدن تمیز، پاک‌سازی دوره‌ای نشست‌ها. |
| `cmd/server/router.go` | مسیرها، headerهای امنیتی، لاگ ساده، سرو فرانت با SPA fallback. |
| `cmd/server/cli.go` | دستورهای `user add/passwd/list/delete` و `backup`. |
| `cmd/server/server_test.go` | تست‌های یکپارچه‌ی HTTP. |
| `internal/config` | خواندن تنظیمات از متغیرهای محیطی. |
| `internal/db` | schema، migration و همه‌ی کوئری‌ها (`users`، `sessions`، `files`). |
| `internal/auth` | bcrypt، نشست، محدودیت تلاش ورود، middleware. |
| `internal/files` | handlerها و اعتبارسنجی `/api/files`. |
| `internal/httpx` | کمک‌های JSON و خطای استاندارد. |

### تنظیمات و ابزار

| مسیر | مسئولیت |
| --- | --- |
| `package.json`، `pnpm-lock.yaml` | وابستگی‌ها و scriptهای `dev`، `build`، `preview`، `format`؛ lock دستی ویرایش نشود. |
| `vite.config.ts` | React، Tailwind، alias `@`، pluginهای Figma Make و پروکسی `/api` به سرور Go. |
| `tsconfig.json`، `.mise.toml` | تنظیمات TypeScript و نسخه‌ی ابزارها. |
| `.figma/make/*` | ابزار محیط Figma Make؛ تغییر ندهید. |
| `deploy/` | `deploy.sh`، `backup.sh`، `file-app.service`، `Caddyfile`، `file-app.env.example`. |
| `AGENTS.md`، `README.md`، `document.md` | قوانین عامل‌ها، راه‌اندازی و استقرار، همین سند. |

## ۳. معماری

```text
مرورگر (React SPA) --/api + کوکی نشست--> سرور Go --> SQLite
                   <---- dist/ ---------- همان سرور
```

یک سرویس و یک origin است: فرانت و API هم‌دامنه‌اند، پس CORS لازم نیست. routing کتابخانه‌ای وجود ندارد؛ متغیر `screen` تعیین می‌کند کدام صفحه نمایش داده شود.

### درخت کامپوننت‌ها

```text
App (دروازه)
├── BootScreen / ServerUnreachable / LoginScreen
└── Workspace (مالک state؛ فقط با نشست معتبر mount می‌شود)
    ├── Nav                    تغییر tab
    ├── ListScreen             جستجو، فیلتر و فهرست
    │   └── FileCard           نمایش پرونده
    ├── FileSheet              فرم افزودن یا ویرایش
    │   ├── CarPicker          انتخاب خودرو
    │   ├── YearPicker / CalendarControl   سال شمسی/میلادی
    │   ├── PriceRange / TextField / Toggle
    │   └── CloseStatusSheet   ثبت نتیجه‌ی نهایی
    ├── SettingsScreen         حساب کاربری، خروجی و ورودی CSV
    ├── AddMenu                انتخاب نوع پرونده‌ی جدید
    └── ConfirmDialog          تأیید حذف، پیش‌نمایش ایمپورت، پیشنهاد انتقال داده
```

### چرا `Workspace` فقط بعد از ورود mount می‌شود؟
`useFiles` داده‌ی مشترک را می‌گیرد و با polling تازه نگه می‌دارد. اگر `Workspace` فقط وقتی نشست معتبر است mount شود، با خروج از حساب state آن کامل پاک می‌شود و داده‌ی کارشناس قبلی روی همان دستگاه باقی نمی‌ماند.

### جریان داده

1. `useAuth` با `GET /api/me` نشست را می‌پرسد. `401` یعنی صفحه‌ی ورود؛ خطای شبکه یعنی صفحه‌ی «ارتباط با سرور برقرار نیست».
2. پس از ورود، `Workspace` mount می‌شود و `useFiles` لیست را با `GET /api/files` می‌گیرد.
3. لیست هر ۱۵ ثانیه (فقط وقتی تب دیده می‌شود) و با بازگشت تمرکز به تب دوباره خوانده می‌شود.
4. ذخیره، حذف و ایمپورت به سرور می‌روند و فقط بعد از تأیید سرور state عوض می‌شود؛ پاسخ سرور جایگزین نسخه‌ی محلی می‌شود.
5. `401` در هر درخواست محافظت‌شده (handler سراسری در `lib/api.ts`) برنامه را به صفحه‌ی ورود برمی‌گرداند.
6. اگر لیستی که قبل از یک نوشتن شروع شده بعد از آن برسد، `useFiles` آن را کنار می‌گذارد و دوباره می‌خواند تا نسخه‌ی جدیدتر رونویسی نشود.

## ۴. مدل داده

### `FileRecord` (`src/types/file.ts`)

| فیلد | نوع | توضیح |
| --- | --- | --- |
| `id` | `string` | UUID که کلاینت می‌سازد؛ تکرار ارسال همان id بی‌خطر است. |
| `kind` | `Kind` | `buyers`، `sellers` یا `vip`؛ بعد از ساخت تغییر نمی‌کند. |
| `createdAt`، `updatedAt` | `string` (ISO) | `createdAt` فقط هنگام ساخت از کلاینت پذیرفته می‌شود؛ `updatedAt` همیشه با سرور. |
| `customer` | `string` | نام مشتری؛ تنها فیلدی که سرور اعتبارسنجی می‌کند. |
| `phone`، `city` | `string` | تلفن با ارقام لاتین و الگوی `^09\d{9}$`؛ شهر مشتری. |
| `requestCar`، `yearFrom`، `yearTo`، `wantedYearCalendar` | | خودرو و بازه‌ی سال درخواستی (خریدار، VIP). |
| `budgetFrom`، `budgetTo` | `number \| null` | به میلیون تومان (عدد صحیح)؛ `to >= from`. |
| `wantedColor`، `wantedInspection` | `string` | رنگ و وضعیت کارشناسی مورد نظر. |
| `saleCar`، `saleYear`، `saleYearCalendar`، `mileage`، `color` | | مشخصات خودروی فروشی (فروشنده، VIP). |
| `salePriceFrom`، `salePriceTo` | `number \| null` | کف و سقف قیمت، میلیون تومان. |
| `inspection` | `string` | وضعیت کارشناسی خودروی فروشی. |
| `owner`، `source` | `string` | مسئول و مبدا فایل؛ اگر خالی است `''` بماند (هیچ‌وقت «ثبت نشده» ذخیره نشود). |
| `storyContentCreated`، `transferredToFilesChannel`، `purchaseConsultation`، `divarAd` | `boolean` | وضعیت‌های نام‌دار؛ فهرست هر نوع در `STATUS_FIELDS`. |
| `notes` | `string` | یادداشت داخلی؛ در متن اشتراک‌گذاری نمی‌آید. |
| `fileStatus` | `active \| closed` | وضعیت پرونده. |
| `closeReason` | `contract \| cancelled \| unresponsive` | فقط برای پرونده‌ی خاتمه‌یافته. |
| `commission` | `number \| null` | میلیون تومان؛ برای «قرارداد بسته شد» الزامی. |
| `cancelReason` | `string` | متن آزاد؛ فقط وقتی دلیل «کنسل کرد» است. |
| `version` | `number` | فقط سرور؛ با هر ذخیره زیاد می‌شود و در `PUT` برگردانده می‌شود. |
| `createdBy`، `updatedBy` | `{ id, displayName } \| null` | فقط سرور. |

فیلدهای مربوط به نوع دیگر مقدار خالی پیش‌فرض دارند (`DEFAULT_FORM` در `lib/records.ts`). فیلدهای حذف‌شده‌ی قدیمی (`followUps`، `formFilled`، `statuses[]`) اگر در داده‌ی قدیمی باشند نادیده گرفته می‌شوند.

### `FormState`
مدل موقت فرم؛ همان `FileRecord` بدون `id`، `kind` و زمان‌ها (`Omit`). در حالت ویرایش از رکورد پر می‌شود (`recordToForm`) و در حالت افزودن از `createEmptyForm`.

### پایگاه داده (SQLite)

| جدول | ستون‌ها |
| --- | --- |
| `users` | `id`، `username` (یکتا، بدون حساسیت به حروف)، `password_hash`، `display_name`، `created_at` |
| `sessions` | `token_hash` (SHA-256 توکن)، `user_id`، `created_at`، `expires_at` |
| `files` | `id` (TEXT)، `kind`، `data` (JSON همه‌ی فیلدهای ویرایشی)، `version`، `created_by`، `updated_by`، `created_at`، `updated_at` |

فیلدهای پرونده ستون جدا ندارند و داخل `data` هستند؛ برای همین افزودن فیلد جدید به تغییر دیتابیس نیاز ندارد. `created_by` و `updated_by` با `ON DELETE SET NULL` تعریف شده‌اند تا حذف یک کاربر پرونده‌هایش را خراب نکند. زمان‌ها با قالب ثابت UTC (`2026-11-23T10:00:00.000Z`) ذخیره می‌شوند.

## ۵. بک‌اند

### API

| مسیر | توضیح |
| --- | --- |
| `GET /api/health` | بدون ورود |
| `POST /api/login` | `{username, password}`؛ کوکی `session`. `401 invalid_credentials` (پاسخ یکسان برای کاربر ناموجود)، `429` پس از ۵ تلاش ناموفق در دقیقه برای هر آی‌پی و نام کاربری |
| `POST /api/logout`، `GET /api/me` | نیاز به نشست |
| `GET /api/files[?kind=]` | `{ files: [...] }` جدیدترین اول |
| `POST /api/files` | `kind` و `customer` لازم؛ id تکراری → `409 already_exists` |
| `PUT /api/files/:id` | جایگزینی کامل؛ `version` لازم؛ نسخه‌ی کهنه → `409 version_conflict` به‌همراه `current` |
| `DELETE /api/files/:id` | حذف قطعی؛ `204` یا `404` |

خطاها همیشه `{ "error": { "code", "message" } }` با پیام فارسی هستند. بدنه باید `application/json` و حداکثر ۱۲۸ کیلوبایت باشد (`413 body_too_large`).

### آنچه سرور می‌شناسد
فقط `id`، `kind`، `customer` و فیلدهای مختص سرور (`version`، `createdBy`، `updatedBy`، `updatedAt`؛ مقدار ارسالی کلاینت برای آن‌ها نادیده گرفته می‌شود). بقیه‌ی فیلدها بدون دستکاری در `data` ذخیره و برگردانده می‌شوند.

### قفل خوش‌بینانه
هر ذخیره‌ی موفق `version` را یک واحد زیاد می‌کند. `UPDATE ... WHERE id=? AND version=?` فقط وقتی نسخه هنوز همان است اعمال می‌شود. اگر کارشناس دیگری زودتر ذخیره کرده باشد، سرور `409` و نسخه‌ی فعلی را برمی‌گرداند؛ ویرایش هیچ‌کس بی‌صدا رونویسی نمی‌شود.

### نشست و امنیت
توکن ۳۲ بایت تصادفی در کوکی HttpOnly، `SameSite=Lax` و `Secure`؛ فقط هش SHA-256 آن در دیتابیس است. رمزها با bcrypt (cost 12) و حداقل ۸ کاراکتر. تغییر رمز همه‌ی نشست‌های آن کاربر را می‌بندد. SQLite با یک اتصال (`MaxOpenConns(1)`) و WAL اجرا می‌شود.

### مدیریت
کاربرها فقط با CLI روی سرور ساخته می‌شوند (ثبت‌نام عمومی وجود ندارد) و رمز از prompt مخفی خوانده می‌شود. `server backup <dest.db>` نسخه‌ی سازگار دیتابیس را حین کار سرور می‌سازد (`VACUUM INTO`، دسترسی ۰۶۰۰). `deploy/backup.sh` هر شب آن را فشرده می‌کند.

## ۶. توضیح کامپوننت‌ها (`src/App.tsx`)

### `Icon`
آیکن‌های خطی SVG بدون وابستگی خارجی. برای افزودن آیکن: نام را به union نوع `IconName` اضافه کنید، path را در object داخل `Icon` بگذارید و با `<Icon name="..." />` استفاده کنید.

### `Nav`
نوار ثابت پایین صفحه؛ routing واقعی ندارد و فقط `onChange` را با tab انتخابی صدا می‌زند.

### `FileCard`
خلاصه‌ی پرونده، badgeهای وضعیت (با `getStatusSummary`) و منوی ویرایش/حذف. بدنه‌ی کارت `onEdit` را اجرا می‌کند. state محلی `menuOpen` فقط باز یا بسته بودن منوست.

### `ListScreen`
برای هر سه نوع استفاده می‌شود (prop `kind`). جستجو بر اساس مشتری، خودرو، قیمت (میلیارد) یا تاریخ شمسی؛ فیلتر با chipهای `FILTERS`. منطق در `lib/filters.ts` (`filterRecords`) است نه در کامپوننت. همچنین می‌تواند بنر یادآوری پشتیبان‌گیری را نشان دهد (فعلاً خاموش است چون سرور خودش پشتیبان می‌گیرد).

### `CarPicker`
جستجو در برند، نام انگلیسی، مدل و رشته‌ی ترکیبی با نرمال‌سازی (ی/ک، ارقام، نیم‌فاصله، حروف کوچک) و گزینه‌ی «خودرو در لیست نیست؟ ثبت دستی». مقدار ذخیره‌شده همیشه `${brand} ${model}` است.

### `YearPicker`، `CalendarControl`
انتخاب سال شمسی یا میلادی. هر کنترل تقویم مستقل دارد؛ تغییر یکی دیگری را پاک نمی‌کند (برای VIP).

### `PriceRange`، `TextField`، `Toggle`
`PriceRange` ورودی را به میلیارد می‌گیرد و متن خام را در state محلی نگه می‌دارد تا «۲.» و «۲.۰» کار کند؛ مقدار پارس‌شده را به میلیون تومان ثبت می‌کند. `Toggle` کنترل‌شده است و مقدار را خودش نگه نمی‌دارد.

### `CloseStatusSheet`
فقط وقتی کاربر «خاتمه یافته» را انتخاب می‌کند باز می‌شود. دلیل: قرارداد (کمیسیون الزامی)، کنسل کرد (فیلد اختیاری «علت کنسل شدن») یا پاسخگو نبود. برگشت به «در جریان» `closeReason`، `commission` و `cancelReason` را پاک می‌کند.

### `FileSheet`
فرم تمام‌صفحه‌ی افزودن/ویرایش با اعتبارسنجی درجا (`validateForm`): نام مشتری الزامی، فرمت تلفن، ترتیب بازه‌ی سال/بودجه/قیمت، کمیسیون برای قرارداد. دکمه‌ی کپی متن با `navigator.clipboard` و جایگزین `execCommand`. دکمه‌ی ذخیره `FormState` را به `Workspace` می‌دهد.

### `SettingsScreen`
نام کاربر و «خروج از حساب»، آخرین زمان خروجی CSV، و خروجی/ورودی CSV برای هر سه نوع.

### `ConfirmDialog`، `ImportSummary`
دیالوگ عمومی تأیید (`body` می‌تواند JSX باشد؛ `danger` دکمه را قرمز می‌کند؛ بدون `onConfirm` فقط دکمه‌ی «بستن» دارد). `ImportSummary` شمار واقعی «جدید / به‌روزرسانی / بدون تغییر / نامعتبر» را با دلیل ردیف‌های نامعتبر نشان می‌دهد. همین دیالوگ برای پیشنهاد انتقال داده‌ی قدیمی هم استفاده می‌شود.

### `Workspace`
ریشه‌ی فضای کار و محل orchestration: tab فعال، وضعیت sheet، هدف حذف، toast، پیش‌نمایش ایمپورت، پیشنهاد انتقال. توابع `saveRecord` و `confirmDelete` نقاط اصلی نوشتن‌اند و خطاها را به toast فارسی تبدیل می‌کنند (تداخل نسخه، حذف‌شده توسط دیگری، قطع شبکه).

### `App`
فقط تصمیم می‌گیرد کدام صفحه نمایش داده شود: بارگذاری، خطای اتصال، ورود یا `Workspace`.

## ۷. معماری CSS

فایل `src/index.css` به بخش‌های مفهومی تقسیم شده است:

1. import فونت و Tailwind
2. توکن‌های طراحی در `:root`
3. base styleها
4. shell و header
5. search و filter
6. کارت پرونده و skeleton
7. navigation و FAB
8. فرم و sheet
9. backup و import
10. dialog، toast و warning
11. breakpointها و reduced motion

`src/auth.css` استایل ورود و خطای اتصال را جدا نگه می‌دارد و از همان توکن‌ها استفاده می‌کند.

### توکن‌های اصلی

| متغیر | کاربرد |
| --- | --- |
| `--primary` | رنگ اصلی دکمه‌ها و حالت فعال |
| `--primary-dark` | حالت فشرده‌ی دکمه‌ی اصلی |
| `--primary-soft` | پس‌زمینه‌ی ملایم عناصر اصلی |
| `--success` | وضعیت انجام‌شده |
| `--warning` | هشدار (پشتیبان‌گیری، قطع ارتباط) |
| `--danger` | حذف و خطای فرم |
| `--ink`، `--muted` | متن اصلی و ثانویه |
| `--line` | borderها |
| `--surface`، `--background` | سطح کارت و پس‌زمینه‌ی برنامه |
| `--radius` | شعاع استاندارد کارت |

برای تغییر تم ابتدا همین متغیرها را تغییر دهید و از رنگ‌های پراکنده‌ی جدید در selectorها خودداری کنید.

### responsive
- طراحی پایه برای عرض ۳۶۰ پیکسل است.
- زیر ۳۷۰ پیکسل padding و اندازه‌ی برخی اجزا کمتر می‌شود.
- از ۶۰۰ پیکسل به بالا برنامه در ستون ۴۸۰ پیکسلی با گوشه‌ی گرد نمایش داده می‌شود.
- `prefers-reduced-motion` انیمیشن‌ها را تقریباً غیرفعال می‌کند.

## ۸. عملیات اصلی

### ورود

```text
باز کردن برنامه → GET /api/me
→ 401: LoginScreen → POST /api/login → کوکی نشست → Workspace
→ خطای شبکه: «ارتباط با سرور برقرار نیست» + تلاش دوباره
```

### افزودن پرونده

```text
FAB → AddMenu → FileSheet → validateForm
→ createRecord (UUID، createdAt) → POST /api/files
→ پاسخ سرور (version=1، createdBy) در state → toast
```

### ویرایش و تداخل

```text
کلیک کارت → FileSheet با record
→ applyForm → PUT /api/files/:id با version دیده‌شده
→ 200: نسخه‌ی جدید در state
→ 409 version_conflict: نسخه‌ی فعلی جایگزین می‌شود، فرم بسته می‌شود، toast
→ 404: پرونده توسط دیگری حذف شده؛ از لیست برداشته می‌شود
```

### حذف
منو یا فرم → `ConfirmDialog` → `DELETE /api/files/:id` برای همه. اگر پرونده قبلاً حذف شده باشد (`404`) همان موفق حساب می‌شود.

### خاتمه‌ی پرونده
انتخاب «خاتمه یافته» → `CloseStatusSheet` → دلیل (و کمیسیون یا علت کنسل) → ذخیره مثل ویرایش.

### خروجی CSV
رکوردهای همان نوع → `buildCsv` → BOM + دانلود با `Blob` → ثبت زمان آخرین خروجی. اگر پرونده‌ای نباشد خروجی ساخته نمی‌شود.

### ورودی CSV

```text
انتخاب فایل → File.text() → planCsvImport (اعتبارسنجی هر ردیف)
→ پیش‌نمایش واقعی → تأیید
→ importRecords: id جدید POST، id موجود PUT با version فعلی (updatedAt جدیدتر برنده)
→ گزارش تعداد موفق و ناموفق
```

### انتقال داده‌ی قدیمی مرورگر
بعد از اولین بارگذاری موفق لیست، اگر IndexedDB همان مرورگر رکوردی داشته باشد، پیشنهاد انتقال می‌آید: رکوردهای تازه اضافه، نسخه‌ی محلیِ جدیدتر جایگزین و بقیه رد می‌شوند. فقط بعد از انتقال بدون خطا، نسخه‌ی مرورگر پاک می‌شود؛ در غیر این صورت دفعه‌ی بعد دوباره پیشنهاد می‌شود.

## ۹. محدودیت‌های شناخته‌شده

1. همگام‌سازی با polling هر ۱۵ ثانیه است (بدون websocket)؛ دیدن تغییر دیگران تا ۱۵ ثانیه تأخیر دارد.
2. نوشتن آفلاین پشتیبانی نمی‌شود؛ بدون اتصال فقط داده‌ی آخرین دریافت دیده می‌شود.
3. همه‌ی کارشناس‌ها دسترسی برابر دارند و هر کس می‌تواند هر پرونده را برای همه حذف کند.
4. نقش، مدیر و ثبت‌نام عمومی وجود ندارد؛ کاربرها فقط با CLI ساخته می‌شوند.
5. فقط یک نمونه‌ی سرور و یک فایل SQLite (برای چند کارشناس کافی است).
6. تاریخچه‌ی تغییرات هر پرونده ثبت نمی‌شود (فقط آخرین ویرایش‌کننده).
7. همه‌ی کامپوننت‌ها هنوز در یک فایل (`App.tsx`) هستند.
8. فرانت تست خودکار ندارد؛ بک‌اند تست یکپارچه دارد.
9. فونت هنوز از Google Fonts بارگذاری می‌شود و باید خودمیزبان شود.
10. تأیید نهایی در مرورگر واقعی (ورود، تداخل، آفلاین، انتقال داده) باید انجام شود.

## ۱۰. ساختار پیشنهادی برای بزرگ‌شدن پروژه

منطق و hookها از قبل جدا شده‌اند؛ باقی‌مانده تقسیم `App.tsx` است (بدون تغییر ظاهر یا رفتار):

```text
src/
├── components/
│   ├── Icon.tsx  Nav.tsx  ConfirmDialog.tsx  Toast.tsx
│   ├── FileCard.tsx  ListScreen.tsx  FileSheet.tsx
│   ├── CarPicker.tsx  YearPicker.tsx  PriceRange.tsx  CloseStatusSheet.tsx
│   └── SettingsScreen.tsx  ImportSummary.tsx
├── hooks/        useAuth.ts  useFiles.ts
├── lib/          (بدون تغییر؛ validateForm، copyText، recordToForm هم به اینجا بروند)
├── Workspace.tsx  App.tsx  LoginScreen.tsx
└── main.tsx
```

این refactor را با مقایسه‌ی screenshot قبل و بعد انجام دهید.

## ۱۱. افزودن قابلیت‌های رایج

### افزودن فیلد پرونده (مثل `cancelReason`)
فقط فرانت لازم است؛ سرور و دیتابیس تغییر نمی‌کنند چون فیلدهای ناشناخته را نگه می‌دارد:

1. فیلد را به `FileRecord` در `types/file.ts` اضافه کنید (فیلدهای جدید را `optional` یا با مقدار پیش‌فرض در `DEFAULT_FORM` تعریف کنید).
2. در `recordToForm` و فرم (`FileSheet`) input را اضافه کنید.
3. ستون CSV را در `config/fields.ts` اضافه کنید و اگر لازم است در `lib/csv.ts` اعتبارسنجی بگذارید.
4. نمایش در کارت یا متن اشتراک‌گذاری (`lib/shareText.ts`) را در صورت نیاز اضافه کنید.
5. رکوردهای قدیمی بدون فیلد با `normalizeRecord` مقدار پیش‌فرض می‌گیرند؛ سازگاری را بررسی کنید.

### افزودن فیلتر
1. برچسب را به `FILTERS` اضافه کنید.
2. شرط را در `matchesFilter` (`lib/filters.ts`) بنویسید.
3. reset شدن آن هنگام تغییر tab را بررسی کنید.

### افزودن وضعیت (toggle)
1. فیلد boolean را به `FileRecord` و `DEFAULT_FORM` اضافه کنید.
2. نام آن را در `STATUS_FIELDS` برای نوع‌های مربوط و در `STATUS_LABELS` و `TOGGLE_HEADERS` (ستون CSV) اضافه کنید؛ شمارش badge خودکار است.

### چه زمانی سرور باید عوض شود؟
ستون یا جدول جدید، اعتبارسنجی سمت سرور، یا جستجو/فیلتر سمت سرور. در این حالت `schema` را با migration امن (نه فقط `IF NOT EXISTS`) به‌روز کنید و نسخه‌ی schema را ثبت کنید.

### افزودن مسیر API
مسیر را در `internal/files` (یا بسته‌ی جدید) و `router.go` بنویسید، تابع متناظر را در `lib/api.ts` اضافه کنید، تست یکپارچه در `server_test.go` بنویسید و جدول API این سند و `AGENTS.md` را به‌روز کنید.

## ۱۲. چک‌لیست قبل از تحویل

- [ ] متن‌های جدید فارسی و RTL هستند.
- [ ] targetهای لمسی حداقل ۴۴ پیکسل‌اند.
- [ ] inputها حداقل فونت ۱۶ پیکسل دارند.
- [ ] حالت empty، error، loading و قطع ارتباط بررسی شده است.
- [ ] رکوردهای قدیمی (کلید اضافه یا کم) بدون خطا بارگذاری می‌شوند.
- [ ] `pnpm exec tsc --noEmit`، `pnpm format` و `pnpm build` موفق است.
- [ ] برای تغییر سرور: `gofmt`، `go vet ./...` و `go test -race ./...` موفق است.
- [ ] هر سه نوع پرونده ساخته، ویرایش، بسته، به اشتراک گذاشته، از CSV خارج و دوباره وارد می‌شود.
- [ ] با دو مرورگر هم‌زمان تست شده است: تغییر یکی در دیگری دیده می‌شود و تداخل نسخه پیام می‌دهد.
- [ ] هیچ درخواستی جز `/api` از صفحه خارج نمی‌شود.
- [ ] تغییر در عرض‌های ۳۶۰، ۴۳۰ و دسکتاپ بررسی شده است.
