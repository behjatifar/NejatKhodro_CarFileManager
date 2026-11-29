# TASK — Turn the Figma Make prototype into the working Car Files Tracker

The project (React + Vite + TypeScript) came from Figma Make. The UI is approved and nearly complete, but `App.tsx` (~1800 lines) is a visual prototype: persistence is `localStorage` with mock data, CSV is fake, filters/search/share have bugs. Keep the UI and styling exactly as is. Read AGENTS.md first and follow it.

## Constraints on tooling
- Package manager is **pnpm** (the project already uses it). The GitHub Actions workflow must use pnpm (`pnpm/action-setup`, `pnpm install --frozen-lockfile`, `pnpm build`) and Node 22 LTS.
- **Do not upgrade, add or remove dependency versions** as part of this task, except the font package named in step 0. No TypeScript, React, Vite or Tailwind upgrades, and never a pre-release/dev build. Do not create upgrade plans or progress files in the repo.

## Field additions (latest)
- **City** (`city`, «شهر مشتری»): text field in the customer section of all three forms; shown on the card when set; included in the share text.
- **Desired color** (`wantedColor`, «رنگ مورد نظر») in the buyer form and in the VIP «خودروی درخواستی» section.
- **Inspection status** (`وضعیت کارشناسی`) now exists on all three forms: `inspection` for the car being sold (sellers, VIP «خودروی فروشی») and `wantedInspection` for the car being requested (buyers, VIP «خودروی درخواستی»). Both are short free text.
- These fields must also appear as CSV columns (`city`, `wantedColor`, `wantedInspection`).

## Removed fields (latest)
- **Follow-up count** (`followUps`, the +/− stepper on the card and in the form) is removed everywhere, and so is the «بدون پیگیری» filter chip.
- **«پرشدن فرم»** (`formFilled`) toggle is removed everywhere (form, card badges, filters, CSV).
- The chips are now: «همه», «تولید محتوا نشده», «انتقال نیافته به کانال», «در حال پیگیری», «خاتمه یافته».
- Old stored rows that still contain these keys must keep loading without errors (extra keys are ignored).

## Product summary
Temporary (1-2 months) mobile-first RTL Persian app for a few car experts. Three file kinds: Buyer (`buyers`), Seller (`sellers`), VIP (`vip`). Data lives in the browser (IndexedDB). Hosted on GitHub Pages. No login, no photos. Each expert has their own separate data (no sync); experts exchange files with each other through the copy-text and CSV features.

## Decisions (final)
- **Money:** inputs for budget and sale price are in **billions** with decimals allowed. `2` = 2 billion, `2.2` = 2 billion and 200 million. Stored as an **integer in million toman** (`2.2` → `2200`). Commission input is in million toman (integer). No toman-based unit anywhere else.
- **Share text** includes customer name and phone (experts trim it if needed). It does NOT include the internal note, follow-up count or status.
- **Single IndexedDB store** `files` with a `kind` field (matches the existing flat record), instead of one store per kind.
- No data migration from `localStorage` (no real data exists yet). Remove the `localStorage` persistence and all mock data.

## Data model
Keep the existing field names where they are, with these changes: `statuses[]` becomes named booleans, `date` becomes ISO timestamps, `id` becomes a UUID string, the single `calendar` becomes two independent calendars.

```ts
type Kind = 'buyers' | 'sellers' | 'vip';
type Calendar = 'jalali' | 'gregorian';
type FileStatus = 'active' | 'closed';
type CloseReason = 'contract' | 'cancelled' | 'unresponsive';

interface FileRecord {
  id: string;                  // crypto.randomUUID()
  kind: Kind;
  createdAt: string;           // ISO; shown as Jalali date
  updatedAt: string;           // ISO; set on every save
  customer: string;            // required
  phone: string;               // latin digits; if non-empty must match ^09\d{9}$
  city: string;                // شهر مشتری (all three kinds)
  requestCar: string;          // "brand model" from the car list (buyers, vip)
  wantedYearCalendar: Calendar;
  yearFrom: number | null;
  yearTo: number | null;       // >= yearFrom
  budgetFrom: number | null;   // million toman, integer
  budgetTo: number | null;     // >= budgetFrom
  wantedColor: string;          // رنگ مورد نظر (buyers, vip)
  wantedInspection: string;      // وضعیت کارشناسی مورد نظر (buyers, vip)
  saleCar: string;             // "brand model" (sellers, vip)
  saleYearCalendar: Calendar;
  saleYear: number | null;
  mileage: number | null;      // km
  color: string;
  salePriceFrom: number | null;   // floor, million toman
  salePriceTo: number | null;     // ceiling, >= floor
  inspection: string;          // وضعیت کارشناسی, short free text
  owner: string;               // مسئول فایل (keep '' when empty; never store "ثبت نشده")
  source: string;              // مبدا فایل (same rule)
  storyContentCreated: boolean;
  transferredToFilesChannel: boolean;
  purchaseConsultation: boolean;   // buyers, vip
  divarAd: boolean;                // sellers, vip
  notes: string;
  fileStatus: FileStatus;
  closeReason?: CloseReason;       // required when closed
  commission?: number | null;      // million toman; required when closeReason === 'contract'
}
```
Fields that do not apply to a kind stay at their empty defaults. Which toggles show per kind: buyers → story, channel, consultation; sellers → story, channel, divar; vip → story, channel, consultation, divar. Define this once in `config/fields.ts` and use it for forms, card badges, CSV and share text.

IndexedDB: database `car-files-db`, version 1, store `files` (keyPath `id`, index `kind`). Schema changes later require a version bump and a safe migration.

## Money (`lib/money.ts`, pure functions)
- `parseBillionInput(text): number | null` → million toman. Accept Persian/latin digits and `.`, `٫`, `/` or `,` as the decimal separator; round to million precision (3 decimals); reject negatives.
- Keep the raw text in local component state while typing (so "2." and "2.0" work), commit the parsed value on change.
- `formatMoney(million)`: `2000` → «۲ میلیارد تومان»; `2200` → «۲ میلیارد و ۲۰۰ میلیون تومان»; `2050` → «۲ میلیارد و ۵۰ میلیون تومان»; `480` → «۴۸۰ میلیون تومان».
- `formatRange(from, to)`: both whole billions → «۲ تا ۳ میلیارد تومان»; both under 1 billion → «۴۸۰ تا ۵۲۰ میلیون تومان»; otherwise `${long(from)} تا ${long(to)}` with «تومان» once at the end; one side only → the single value.
- Price search input is in billions too (placeholder «قیمت به میلیارد تومان»).

## Car list
- `src/data/cars.json` (provided): `[{ brand, brandEn, models: string[] }]`, 136 brands, 706 models. Import statically. Not stored in IndexedDB.
- For Iranian cars the "brand" is really the car name and the "model" is the trim («سمند» + «LX»). The stored/displayed value is always `${brand} ${model}`.
- Replace the mock `cars` array. The picker searches brand, brandEn, model and the combined string with the normalization from AGENTS.md (ي/ك, Persian digits, ZWNJ, case). Keep the existing picker UI; add a «خودرو در لیست نیست؟ ثبت دستی» option for free-text entry.

## Forms and validation
- Keep the existing form layout. Add validation with inline errors: customer required; phone format (convert Persian digits to latin on save); `yearFrom <= yearTo`; `budgetFrom <= budgetTo`; `salePriceFrom <= salePriceTo`; commission required for «قرارداد بسته شد».
- Changing the calendar of one year control must not clear the other (VIP has two independent calendars).
- Saving sets `updatedAt`; creating sets `createdAt` to now. Remove the hard-coded date and the `"ثبت نشده"` fallbacks (show a muted placeholder at render time instead).
- The VIP card should also show the requested budget (not only the sale price).
- Remove the fake 260 ms loading skeleton; show a skeleton only while IndexedDB is really loading.

## Search and filters (pure functions in `lib/filters.ts`)
Search-by selector: customer, car, price, date. All text matching uses the normalization helper.
- Car: matches `saleCar` and `requestCar`.
- Price (billions): matches records where any range (budget, sale price) contains the value.
- Date: matches the Jalali `createdAt` string by prefix, e.g. «۱۴۰۵/۰۸» or «۱۴۰۵/۰۸/۲۳».

Chips (apply to the current tab only):
- «همه»: everything
- «تولید محتوا نشده»: `fileStatus === 'active'` and `!storyContentCreated`
- «انتقال نیافته به کانال»: active and `!transferredToFilesChannel`
- «در حال پیگیری»: `fileStatus === 'active'` (the follow-up counter was removed, so this simply means the file is still open)
- «خاتمه یافته»: `fileStatus === 'closed'`

Newest first (`createdAt` descending).

## Share text (`lib/shareText.ts`, pure)
Built from the **saved or current form values**, copied with `navigator.clipboard` and a textarea + `execCommand('copy')` fallback. Show «متن کپی شد» only on success; otherwise an error toast. Omit lines whose value is empty. Persian digits for display.
```
Buyer:
درخواست خرید
مشتری: {customer}
تماس: {phone}
شهر: {city}
خودرو: {requestCar}
مدل: از {yearFrom} تا {yearTo} ({شمسی|میلادی})
بودجه: {formatRange}
رنگ مورد نظر: {wantedColor}
وضعیت کارشناسی: {wantedInspection}
مسئول فایل: {owner}

Seller:
فروش خودرو
مشتری: {customer}
تماس: {phone}
شهر: {city}
خودرو: {saleCar}
مدل: {saleYear} ({شمسی|میلادی})
کارکرد: {mileage} کیلومتر
رنگ: {color}
قیمت: {formatRange}
وضعیت کارشناسی: {inspection}
مسئول فایل: {owner}

VIP: customer, phone and city once at the top, then the seller block's car lines, a blank line, then the buyer block's car lines, then owner.
```

## Closing
Keep the existing close sheet. Re-opening («در جریان») clears `closeReason` and `commission`. The close reason is asked ONLY when the user picks «خاتمه یافته» (the sheet opens at that moment); it is never shown for open files.

## CSV (Settings screen)
- One CSV per kind, columns from the field config: `id`, `kind`, `createdAt`, `updatedAt` plus the fields of that kind. UTF-8 with BOM, Persian headers, booleans «بله»/«خیر», close reason as Persian label, money columns in million toman as latin numbers, escaping for commas/quotes/newlines.
- Import: read the chosen file, validate headers and types, show a real preview (new / updated / invalid counts), then merge by `id`. **If the same `id` exists, the record with the newer `updatedAt` wins**, because experts exchange files and edit independently. Report invalid rows.
- Must round-trip its own export without loss.
- Track the last export time (stored in IndexedDB or localStorage) and show the real «آخرین پشتیبان‌گیری» value; show a dismissible reminder banner on list screens when it is older than 7 days or never done.

## Work order (commit after each step; the app runs after each)
0. Remove mock data and `localStorage` persistence, and fix the external font request:
   - `index.css` line 1 loads Vazirmatn from `fonts.googleapis.com` via `@import url(...)`. Remove it (it blocks rendering and is unreliable in Iran) and self-host the font: install `@fontsource-variable/vazirmatn` and import it once in `main.tsx` (font-family becomes `"Vazirmatn Variable"`), OR place Vazirmatn woff2 files (weights 400-800) in `public/fonts/` with `@font-face` rules using relative URLs. Keep the Tahoma/sans-serif fallback. Verify in the browser Network tab that no request leaves the site.
   - Keep Tailwind as is: its utilities are unused, but `@import "tailwindcss"` also provides the Preflight reset the CSS relies on, and it costs nothing at runtime. Do not remove it unless a small replacement reset is added and screenshots still match.
   - `package.json` is already minimal (react, react-dom only). Do not add UI libraries. No `idb` either; write a small IndexedDB wrapper.
   - Check `index.html` for any external `<link>`/`<script>`, and make sure it has `lang="fa" dir="rtl"` and a viewport meta tag with `viewport-fit=cover`.
1. Split `App.tsx` into files (`components/`, `lib/`, `hooks/`, `config/`, `types/`, `icons`) with NO visual or behavior change. Screenshots must match.
2. Data model changes above + `lib/storage.ts` (IndexedDB, `navigator.storage.persist()`, unavailable-storage banner) + `useFiles` hook.
3. `lib/money.ts` and the price inputs/helpers.
4. `cars.json` and the car picker.
5. Validation, phone normalization, independent calendars.
6. Filters and search.
7. Share text.
8. CSV export/import, real Settings screen, backup reminder.
9. GitHub Pages: Vite `base`, relative assets, GitHub Actions workflow deploying `dist`; simple PWA only if it does not break the build.
10. `PROJECT.md` and a short `README.md`.

## Definition of done
See AGENTS.md section 8. Also verify: all three kinds can be created, edited, closed, shared, exported and re-imported; typing `2.2` in a price shows «۲ میلیارد و ۲۰۰ میلیون تومان» and stores `2200`; the car picker finds «سمند LX» via «سمند», «lx», «Samand» and «۲۰۶»; each chip returns exactly the records defined above; zero external network requests; first launch shows an empty list (no mock data).
