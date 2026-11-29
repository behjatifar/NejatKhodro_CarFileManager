# Car Files Tracker 

A mobile-first, RTL Persian web app for a few car experts to track buyer, seller and VIP files **in one shared list**.
Frontend: React 19 + Vite + TypeScript + Tailwind v4 (reset only). Backend: one Go binary (REST API + static file server) with SQLite.
The project started as a Figma Make prototype; the UI is approved, so **do not change the look**.

Read this file first. `TASK.md` and `CONTINUE.md` are history: where they disagree with this file (they mention IndexedDB as the data store and GitHub Pages as the host), this file wins.

## 1. Architecture

```
Browser (React SPA) --/api, session cookie--> Go server --> SQLite file
                    <---- dist/ (built SPA) ---- same Go server
```

- One origin: the Go server serves `/api/*` and the built frontend (`dist/`, SPA fallback to `index.html`). No CORS.
- Login with username + password (users are created on the server with a CLI, no self-signup). All experts have equal rights and see all files.
- Writes use **optimistic locking**: every file has `version`; `PUT` must send the version the user saw, otherwise `409 version_conflict` with the current file.
- The list refreshes every 15 s (visible tab only) and on tab focus. There is no websocket and no offline write queue.
- Legacy: older versions kept data in IndexedDB (`car-files-db`). `lib/storage.ts` is now only used to read that data for the one-time migration to the server (`lib/migration.ts`).

## 2. Commands and environment

Package manager is **pnpm** (Node 22 LTS, see `.mise.toml`). Go 1.22+ for the server.

```bash
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit          # strict typecheck
pnpm build                      # output: dist/
pnpm dev                        # Vite on $PORT (default 8443); proxies /api to http://127.0.0.1:8080

cd server
go mod tidy                     # first time / after changing imports (commit go.sum)
go vet ./... && go test -race ./...
COOKIE_SECURE=false DB_PATH=./data/app.db STATIC_DIR=../dist go run ./cmd/server
go run ./cmd/server user add <username> --name "..."     # also: passwd, list, delete
go run ./cmd/server backup <dest.db>
```

A Vite dev server may already be running in the Figma Make environment; do not start a second one. In development use `COOKIE_SECURE=false` (plain http). Server settings come from environment variables only (`ADDR`, `DB_PATH`, `STATIC_DIR`, `COOKIE_SECURE`, `SESSION_TTL_HOURS`, `TRUST_PROXY`), documented in `README.md`.

## 3. Project structure

```
index.html, vite.config.ts, tsconfig.json, package.json, .mise.toml
.figma/make/*          Figma Make tooling: do not edit
src/
  main.tsx             entry
  App.tsx              auth gate + Workspace (all screens, still ONE file; splitting is pending)
  LoginScreen.tsx      login, boot and "server unreachable" screens
  index.css, auth.css  global styles / login + account styles
  types/file.ts        FileRecord, FormState, Kind, ... (single source of truth for the model)
  config/fields.ts     labels, per-kind toggles, CSV column schema
  data/cars.json       [{ brand, brandEn, models[] }] imported statically
  hooks/useAuth.ts     session state (checking | anonymous | unreachable | authenticated)
  hooks/useFiles.ts    shared list: load, poll, add/update/remove/import
  lib/api.ts           the ONLY module that calls fetch; ApiError; errorText
  lib/sync.ts          bulk push (CSV import, migration)
  lib/migration.ts     one-time IndexedDB -> server move
  lib/storage.ts       IndexedDB reader (legacy data only)
  lib/money.ts normalize.ts phone.ts records.ts filters.ts shareText.ts   pure helpers
  lib/csv.ts backup.ts download.ts                                         CSV export/import
server/
  cmd/server/          main.go, router.go, cli.go (user, backup), server_test.go
  internal/config      env settings
  internal/db          schema, queries (users, sessions, files), driver_modernc.go
  internal/auth        bcrypt, sessions, rate limit, middleware
  internal/files       /api/files handlers and validation
  internal/httpx       JSON and error helpers
deploy/                deploy.sh, backup.sh, file-app.service, Caddyfile, file-app.env.example
```

## 4. API contract (server and `lib/api.ts` must stay in sync)

| Route | Notes |
|---|---|
| `GET /api/health` | no login |
| `POST /api/login` `{username,password}` | sets HttpOnly `session` cookie; `401 invalid_credentials` (same answer for unknown user), `429 too_many_attempts` after 5 failures/min per IP+username |
| `POST /api/logout`, `GET /api/me` | need a session |
| `GET /api/files[?kind=]` | `{ files: [...] }` newest first |
| `POST /api/files` | `kind` + `customer` required; client may send `id` (UUID) and `createdAt` (kept); existing id -> `409 already_exists` with `current` |
| `PUT /api/files/:id` | full replace; needs `version`; stale -> `409 version_conflict` + `current`; `kind` cannot change |
| `DELETE /api/files/:id` | hard delete, `204`; missing -> `404` |

Errors are always `{ "error": { "code", "message" } }` (message in Persian). Bodies must be `application/json`, max 128 KB (`413 body_too_large`).

**Which fields the server knows:** only `id`, `kind`, `customer`, and the server-owned `version`, `createdBy`, `updatedBy`, `updatedAt` (client values for these are ignored). Everything else is stored untouched in the `data` JSON column. So **adding a normal field never needs a server or database change**: edit `types/file.ts`, `config/fields.ts` (CSV column) and the form. Old rows get defaults through `normalizeRecord`. Change the server only for new columns, server-side validation or server-side search, and then add a safe schema migration (not just `IF NOT EXISTS`).

## 5. Domain rules

**Kinds and toggles.** Kinds: `buyers`, `sellers`, `vip`. Toggles per kind are defined once in `config/fields.ts` (`STATUS_FIELDS`) and used for forms, card badges, CSV and counts: buyers = story, channel, consultation; sellers = story, channel, divar; vip = all four. Fields that do not apply to a kind keep their empty defaults. Never store the text «ثبت نشده» in data (show a muted placeholder when rendering).

**Money.** Stored as an integer in **million toman**. Inputs for budget/sale price are in **billions** with decimals (`2.2` -> `2200`); commission is entered in million. Accept `. , / ٫ ،` as the decimal separator (`2,2` and `2/2` mean 2.2, never 22). Use `lib/money.ts` only; no other money unit anywhere.

**Text normalization** (`lib/normalize.ts`, used by every search): Arabic ي/ى -> ی, ك -> ک, Persian/Arabic digits -> latin, ZWNJ -> space, collapse whitespace, lowercase. Phone: latin digits, must match `^09\d{9}$` when non-empty (`lib/phone.ts` handles `+98`, spaces, dropped leading zero).

**Search and filters** (`lib/filters.ts`, pure). Search by customer, car (both `saleCar` and `requestCar`), price (billions, any budget/sale range containing it; years are never prices) or Jalali date prefix. Chips apply to the current tab only: «همه»; «تولید محتوا نشده» (active and no story); «انتقال نیافته به کانال» (active and not transferred); «در حال پیگیری» (= still active); «خاتمه یافته». Newest first by `createdAt`.

**Closing.** `fileStatus: active | closed`. The close sheet opens only when the user picks «خاتمه یافته». Reasons: contract (commission required), cancelled (optional free-text `cancelReason`), unresponsive. Re-opening clears `closeReason`, `commission` and `cancelReason`.

**Share text** (`lib/shareText.ts`): includes customer name, phone and city; never the internal note or status; omits empty lines; Persian digits for display.

**CSV** (`lib/csv.ts`, columns from `CSV_COLUMNS`): one file per kind, UTF-8 with BOM, Persian headers, booleans «بله/خیر», money in million as latin numbers, formula-injection guard on text cells, lossless round trip. Import validates every row, shows a real preview (new / updated / unchanged / invalid) and merges by `id` where the **newer `updatedAt` wins**; the writes then go to the server through `useFiles.importRecords`. CSV is now a personal backup / data-exchange tool; the server keeps its own nightly backups (so the weekly reminder banner is switched off in `App.tsx`).

**Car list.** `data/cars.json` (do not hard-code its counts anywhere). The stored value is always `${brand} ${model}`; the picker also allows manual entry.

## 6. Coding rules

- No dependency upgrades or additions (TypeScript, React, Vite, Tailwind, Go modules) unless the task says so; never use pre-release builds. No UI libraries, no `idb`. Do not create upgrade plans or progress files in the repo.
- TypeScript strict. Functional style: pure helpers in `lib/`, hooks in `hooks/`, no classes except `ApiError`. Comments in English; JSDoc on every exported function, type and hook.
- All network calls go through `lib/api.ts`. A 401 on a protected call sends the user back to the login screen (handled globally); show failures as a Persian toast through `errorText`. State changes only after the server confirmed the write.
- Keep the existing visual design. Global element styles go inside `@layer base`; `@import 'tailwindcss'` stays (it supplies the Preflight reset). Colors come from the CSS variables in `:root`.
- UI text is Persian, RTL (`lang="fa" dir="rtl"`). Touch targets >= 44 px, inputs >= 16 px font. Cover empty, loading and error states. Credentials inputs are `dir="ltr"`.
- Never use `localStorage`/`sessionStorage` for records. Its only allowed use is the last-export timestamps in `lib/backup.ts` (wrapped in try/catch).
- Go: standard library first (the only third-party modules are `modernc.org/sqlite`, `golang.org/x/crypto`, `golang.org/x/term`), `gofmt`, errors wrapped with context, handlers return the standard JSON error. Handlers never log bodies, cookies or passwords.

## 7. Security and privacy

- Session token: 32 random bytes in an HttpOnly, `SameSite=Lax`, `Secure` cookie; only its SHA-256 hash is stored. Passwords: bcrypt (cost 12), min 8 characters. Changing a password signs that user out everywhere.
- The database file and backups hold password hashes and customers' phone numbers: keep them mode 0600/0700, never commit them (`server/data/`, `*.db`, `*.db.gz`), never paste them into logs or issues.
- Zero external network requests from the page (self-hosted fonts, no CDN, no analytics). Never add third-party scripts.
- Production must run behind HTTPS (Caddy). `TRUST_PROXY=true` only when a trusted proxy sets `X-Forwarded-For`.

## 8. Definition of done

A task is done only when all of these hold:

1. `pnpm exec tsc --noEmit` and `pnpm build` pass; for server changes also `gofmt`, `go vet ./...`, `go test -race ./...`.
2. The app runs after the change (unfinished work is not left half-wired), on a 360 px phone viewport at least; also check 430 px and desktop for UI changes.
3. All three kinds can be created, edited, closed (each reason), shared, exported to CSV and re-imported, and a second logged-in browser sees the changes.
4. Typing `2.2` in a price shows «۲ میلیارد و ۲۰۰ میلیون تومان» and stores `2200`; the car picker finds «سمند LX» via «سمند», «lx», «Samand» and «۲۰۶»; each chip returns exactly the records defined in section 5.
5. Old stored rows (extra or missing keys) still load without errors.
6. First launch with an empty database shows an empty list (no mock data); no request leaves the site except `/api`.
7. New behavior of pure helpers or API routes is verified (Go tests for the server; behavior scripts for `lib/`). Say honestly what you could not run (for example "not tested in a real browser").
8. Docs updated: this file when architecture or rules change, `README.md` for setup and deploy, `PROJECT.md` for the overview.

## 9. Status and remaining work

Done: logic layer in `lib/` and hooks; CSV export/import with preview and round trip; cancel reason; Go backend with login, shared files, optimistic locking, backup CLI and tests; frontend login, polling and one-time migration; deploy files.

Remaining, in order (commit after each step; the app must run after each):

1. Run everything in a real browser: login, create/edit/close/delete each kind, two users at once, conflict toast, offline banner, migration dialog.
2. Split `App.tsx` into `components/` with NO visual or behavior change (screenshots must match); move pure helpers (`validateForm`, `parseIntegerInput`, `copyText`, `recordToForm`, car options) into `lib/`.
3. Optional cleanup: key the filter chips by ids instead of Persian labels.
4. Fonts and `index.html`: remove the Google Fonts `@import`, self-host Vazirmatn (`@fontsource-variable/vazirmatn` imported in `main.tsx`, family `"Vazirmatn Variable"`, keep the Tahoma/sans-serif fallback); replace the `<!-- figma:... -->` placeholders with `lang="fa" dir="rtl"`, a title, and a viewport meta with `viewport-fit=cover`.
5. `PROJECT.md` (overview, architecture, data model, API, run and deploy, decisions) and delete `TASK_1.md` if it only duplicates `TASK.md`.

Hosting is the Go server on a Linux VPS behind Caddy (see `README.md`), not GitHub Pages; ignore the Pages and PWA steps in older notes.
