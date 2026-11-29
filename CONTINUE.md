# CONTINUE — prompt for the next coding agent

Read AGENTS.md and TASK.md first. A previous agent (Copilot) ran out of quota midway. The logic layer in `src/lib`, `src/hooks/useFiles.ts` and `src/types/file.ts` has been reviewed, fixed and tested (strict `tsc` passes; money, normalization, filters, share text and records helpers pass behavior tests). Treat those files as the source of truth: do not rewrite them, only extend. `App.tsx` has now been rewritten and wired to them (see «App.tsx status» below); it is still a single file and has not yet been run in a real browser.

## Already done (do not redo)
- `types/file.ts`: FileRecord, FormState (derived with Omit), Kind, Calendar, etc.
- `lib/normalize.ts`: toLatinDigits (Persian + Arabic-Indic), toPersianDigits, normalizeText, formatNumericLabel.
- `lib/money.ts`: parseBillionInput ("2,2", "2/2", "۲٫۲" = 2.2 billion = 2200 million; rejects "2.2."), isBillionInputValid, formatBillionInput, formatMoney, formatRange.
- `lib/filters.ts`: matchesFilter (exact chip semantics), matchesSearch, matchPriceContains (billions in, million stored, years excluded), sortByNewest, filterRecords, getStatusSummary.
- `lib/shareText.ts`: buildShareText / buildShareTextFromRecord (omits empty lines, VIP blocks, includes name, phone and city, never the note).
- `lib/records.ts`: DEFAULT_FORM, createEmptyForm, createRecord (UUID + createdAt/updatedAt), applyForm, normalizeRecord.
- `lib/storage.ts`: single shared IndexedDB connection, store `files`, writes resolve after commit, requestPersistentStorage (best effort; false does NOT mean blocked).
- `hooks/useFiles.ts`: records, loading, storageBlocked (only when IndexedDB itself fails), addRecord, updateRecord, removeRecord. Writes reject on failure: show an error toast.

## Latest change
The follow-up counter (`followUps`), the «پرشدن فرم» toggle (`formFilled`) and the «بدون پیگیری» filter chip were removed from types, config, filters, records and App.tsx. «در حال پیگیری» now means an open file. The close reason is asked only when the status is set to «خاتمه یافته». `tsc` and behavior tests pass.

## App.tsx status
`src/App.tsx` has been rewritten and is wired to `useFiles`, `filterRecords`, `getStatusSummary`, `normalizeRecordDate`, `createRecord`/`applyForm`, `buildShareText`, `parseBillionInput`/`formatBillionInput`/`formatRange`, and `src/data/cars.json`. It is still ONE file (by design; splitting is step 1 below). Already done inside it: named status booleans, ISO dates (Jalali display), two independent calendars, billion-toman price inputs with raw-text state and inline errors, the 706-car picker with normalized multi-word search and manual entry, inline validation (customer, mobile phone with normalization, range ordering), clipboard copy with fallback and error toast, new fields (city, wantedColor, wantedInspection), error toasts when IndexedDB writes fail, no mock data, no localStorage, no fake loading, no follow-up counter. `tsc` passes against stubbed React types; it has NOT been run in a real browser, so the first job is to run it.

Known leftovers inside App.tsx marked `TODO(csv)`: the Settings export/import buttons are honest stubs that show an error toast; the last-backup text is static.

## Remaining work, in order (commit after each step; the app must run after each)
0. **Run it:** `pnpm exec tsc --noEmit`, `pnpm build`, `pnpm dev`; make sure `resolveJsonModule` is on in tsconfig (for `cars.json`). Fix any real type errors. Test on a phone-sized viewport: create a file of each kind, reload, edit, close, delete, search, copy text (try typing `2,2` / `2/2` in a price field: it must mean 2 billion 200 million).
1. **Split App.tsx into components/** with NO visual or behavior change (screenshots must match). Move the pure helpers (`validateForm`, `normalizePhone`, `parseIntegerInput`, `copyText`, `recordToForm`, car options) into `lib/`.
2. **Move filter ids off Persian labels** (optional cleanup): use ids in `filters.ts` and keep labels in config.
3. **CSV (`lib/csv.ts` + Settings screen)** per TASK.md: extend `config/fields.ts` into a real column schema (including `city`, `wantedColor`, `wantedInspection`); import merges by `id` with newer `updatedAt` winning; real preview counts; round-trip; last-export time + 7-day reminder banner. Wire `exportCsv`/`importCsv` in App.tsx.
4. **Fonts and index.html** per TASK.md step 0 (no Google Fonts request; lang/dir/viewport-fit).
5. **GitHub Pages:** Vite `base`, relative assets, Actions workflow with pnpm and Node 22 (a `.github` folder already exists: check it, do not duplicate), simple PWA only if it does not break the build.
6. `PROJECT.md` (sections in AGENTS.md) and a short `README.md`. Delete `TASK_1.md` if it only duplicates TASK.md.

Rules: no dependency upgrades, no new libraries, no changes outside scope, English comments with JSDoc for exports, functional style. Verify with `pnpm exec tsc --noEmit` and `pnpm build` after each step.
