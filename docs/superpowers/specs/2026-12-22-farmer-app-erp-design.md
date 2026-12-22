# Farmer App — Voucher Digitization + Extensible Farmer ERP

**Date:** 2026-12-22
**Status:** Draft for user review — no implementation until approved
**Working dir:** `C:\Users\ramst\Documents\apps\farmerApp`

---

## 1. Context

### 1.1 Current state
- Folder contains **7 unique receipt photos** (all WhatsApp-style JPEG filenames) + 5 prefixed duplicate/derived copies:
  - `IMG-20240426-WA0033.jpg` — voucher 214 (unique)
  - `IMG-20240615-WA0016.jpg` — voucher 181 (duplicate: `1758897852_cb30d5e6_...`)
  - `IMG-20240909-WA0140.jpg` — voucher 154 (duplicate: `1758898208_bc4a12ac_...`)
  - `IMG-20241126-WA0117.jpg` — voucher 240 (duplicate: `1758897695_a4b977b7_...`)
  - `IMG-20241207-WA0019.jpg` — voucher 202 (unique)
  - `1758898088_3bf98d47_IMG-20241210-WA0047.jpg` — voucher 164 (unique, prefixed name only)
  - `1758898270_89382474_IMG-20240402-WA0015.jpg` — voucher 340 (unique, prefixed name only)
- No code, no `docs/`, git not initialized.
- Owner currently enters these manually into a notebook each day during season.

### 1.2 What receipts are
Photos of a monitor showing old DOS-style print preview of purchase vouchers from commission agents. Sample set: **AS Ahmed Sharif & Bros, Lemon Purchaser & Comm Agent, Darushafa X Road, Hyderabad 500024, Ph 040-24412139 / 9949333786**, supplier `TK`. Other agents expected later with similar (not identical) layouts.

Receipt shape:
- Header: agent name/address/phone, voucher number, voucher date (DD/MM/YYYY), supplier name
- Line items: `Qty | Price | Amount` (1..N rows)
- `Total` row: total qty + gross amount
- Deduction rows (each optionally prefixed `(-)`): `Comm @ 4.00 %`, `Less For Damages`, `UnLoading`, an unlabeled row, `L/F And Cash`
- `Grand Total` (net payable)

### 1.3 Sample fixtures (verified from images)

| Voucher | Date (DD/MM/YYYY) | Supplier | Items (qty × price = amount) | Total Qty | Gross | Comm 4% | Damages | UnLoading | Unlabeled | L/F And Cash | Computed net | Printed Grand Total | Delta |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 340 | 01/04/2024 | TK | 8×1800=14400 | 8 | 14400.00 | 576.00 | 720.00 | 55.60 | 144.00 | 605.00 | 12299.40 | 12299.00 | -0.40 |
| 214 | 26/04/2024 | TK | 3×2100=6300, 2×2100=4200, 3×1360=4080 | 8 | 14580.00 | 583.20 | 729.00 | 58.40 | 146.00 | 440.00 | 12623.40 | 12624.00 | +0.60 |
| 181 | 15/06/2024 | TK | 4×1400=5600, 1×1200=1200 | 5 | 6800.00 | 272.00 | 340.00 | 36.50 | 68.00 | 275.00 | 5808.50 | 5809.00 | +0.50 |
| 154 | 06/09/2024 | TK | 1×1230=1230, 1×1100=1100, 1×840=840, 1×660=660 | 4 | 3830.00 | 153.20 | 191.50 | 29.20 | 38.00 | 220.00 | 3198.10 | 3198.00 | -0.10 |
| 240 | 26/11/2024 | TK | 6×550=3300, 2×150=300 | 8 | 3600.00 | 144.00 | 180.00 | 58.40 | 36.00 | 440.00 | 2741.60 | 2742.00 | +0.40 |
| 202 | 07/12/2024 | TK | 13×920=11960, 4×500=2000, 6×280=1680 | 23 | 15640.00 | 625.60 | 782.00 | 167.90 | 156.00 | 1715.00 | 12193.50 | 12193.00 | -0.50 |
| 164 | 10/12/2024 | TK | 12×680=8160, 2×600=1200, 4×500=2000 | 18 | 11360.00 | 454.40 | 568.00 | 131.40 | 114.00 | 1440.00 | 8652.20 | 8653.00 | +0.80 |

### 1.4 Observations that drive design
- Agent's software rounds; **printed Grand Total != arithmetic net by up to ₹0.80**. Never silently overwrite a printed total. Store printed net as accounting value, compute expected net separately, warn if delta > tolerance (default ₹1.00).
- UnLoading is NOT a fixed percent of gross (values match `7.30 × qty` in 6/7 samples, 6.95 × qty in voucher 340). L/F amount also varies. **Do not hardcode deduction formulas.** Treat all deduction lines as flexible `{label, ratePercent?, amount}` rows; AI extracts, human verifies.
- Voucher numbers are not chronological by date (340 Apr, 214 Apr, 181 Jun, 154 Sep, 240 Nov, 202, 164 Dec) → duplicate checks must consider agent + voucher number + date, not sequence assumptions.
- Dates are DD/MM/YYYY (26/04 proves day-first). AI may be ambiguous on e.g. 07/12; review UI must show ISO-normalized date clearly for correction.
- Receipt photos are photos of a screen: glare/low contrast possible; some images may be cropped. Extraction must flag uncertainty instead of inventing values.
- All sample vouchers same agent; system must support multiple agents with similar layouts.

---

## 2. Goals, Non-Goals, Users

### 2.1 Goals
1. Replace notebook: daily capture of voucher photo → structured confirmed voucher in < 60 seconds.
2. Correct accounting data: every item and deduction stored; totals validated with explicit warnings.
3. Mobile-first phone-browser PWA, installable, LAN-served by containerized backend.
4. Dashboard + summaries for season totals (gross, deductions, net, counts, daily/monthly).
5. Manual entry fallback always available (AI down, key missing, bad photo).
6. Enterprise-structured modular monolith kernel ("Farmer ERP") where future modules plug in without modifying core.
7. Zero-hallucination workflow: decisions and contracts live in this repo; later sessions read spec + plan, never guess.

### 2.2 Non-Goals (v1)
- No CSV/Excel export, no payment/paid tracking, no party ledger, no inventory, crops, reminders, market prices.
- No multi-user accounts/roles (optional single-owner PIN only).
- No offline write sync queue.
- No public-internet exposure guidance beyond security notes (LAN or private network only).
- No automated backup scheduler inside app (documented commands only).
- No Hebrew/regional language UI (English only v1; design strings externalizable later).

### 2.3 Users
- **Owner/operator**: one person; Android phone browser; daily in season. Reads/confirms vouchers, checks totals.
- **Server host**: any always-on machine running Docker (Windows/Mac/Linux/VPS) on same network as phone.

### 2.4 Success criteria (v1 acceptance)
- Photo → scan → review → confirmed saved with image linked; duplicate photo/voucher rejected or clearly flagged.
- Manual voucher save works with AI disabled (`AI_PROVIDER=disabled`).
- Server-side totals correct on all 7 fixture receipts; deltas surfaced as warnings and printed Grand Total preserved.
- Dashboard totals equal sum of confirmed vouchers for any date range.
- Module disabled via env/state → routes 404 + hidden nav; re-enabled → works, data intact.
- Fresh machine: copy repo + `.env`, `docker compose up -d --build` → working app at `http://<host>:8080`; migrations + healthchecks pass.
- Automated tests green: unit, API integration (real Postgres, fake AI), frontend components, E2E critical flow.
- Lint + typecheck + build pass in CI.

---

## 3. Locked Decisions Log

| # | Topic | Decision | Source |
|---|---|---|---|
| D1 | Client platform | Web app in phone browser, installable PWA | user |
| D2 | Extraction | AI vision auto-extract + manual fallback toggle | user |
| D3 | AI provider | Google Gemini (free tier), provider-agnostic interface | user |
| D4 | Deployment | Containerized, system-agnostic; Docker Compose; no PC-specific assumptions | user |
| D5 | Stack | Node 20 + Express + TypeScript + PostgreSQL 16 + React (Vite) + TypeScript; nginx static/proxy | user |
| D6 | Storage/backend | Local/self-hosted via containers (not cloud SaaS dependency) | user |
| D7 | V1 features | Capture+verify, list+detail, dashboard+summary, manual entry | user |
| D8 | Future modules | Undecided; architecture must be modular/plug-and-play ERP kernel | user |
| D9 | Receipt variety | Multiple agents, similar format → flexible deductions + later templates | user |
| D10 | Architecture | Modular monolith, kernel + module contracts, per-module Postgres schema, outbox events | agreed |
| D11 | Money | Postgres `numeric`, decimal arithmetic, server-authoritative recompute | agreed |
| D12 | Quality bar | Enterprise-grade: error-free structure, consider failure modes, no rushed decisions | user |

---

## 4. Architecture

### 4.1 Container topology (Docker Compose)
Services:
- `db`: `postgres:16-alpine`; volume `pgdata:/var/lib/postgresql/data`; healthcheck `pg_isready`; not exposed to host by default.
- `api`: Node 20 alpine multi-stage build; runs as non-root; env from `.env`; volume `uploads:/data/uploads`; depends_on `db` healthy; healthcheck `GET /readyz`; restart `unless-stopped`; migrations run at boot before listen (fail-fast).
- `web`: multi-stage build React/Vite → `nginx:alpine`; serves static PWA + SPA fallback; proxies `/api/*` to `api:3000`; exposed `8080:80`; depends_on `api` healthy.

Only `web` publishes a host port. Phone browses `http://<host-lan-ip>:8080`. Outbound HTTPS from `api` needed for Gemini when enabled.

### 4.2 Monorepo layout
```
apps/api/                 Express bootstrap, config, module loading, server entry
apps/web/                 React bootstrap, router, shell, module registry consumer
packages/core/            Kernel services (server)
packages/shared/          Types, zod schemas, error codes, money/date utils, contracts
packages/ui/              Mobile-first design system
modules/vouchers/
  manifest.ts             Backend+frontend module contract metadata
  backend/                router, service, repository, validation, ai client, prompt
  frontend/               pages, components, queries
  migrations/             m_vouchers_0001.sql ...
modules/<future>/         same shape
fixtures/receipts/        Sample receipt images + expected JSON fixtures
docs/superpowers/specs/   This spec and future specs
docs/superpowers/plans/   Implementation plans
docker-compose.yml
.env.example
```

Dependency rules (enforced by ESLint import-boundary rules + CI):
- `packages/shared` imports nothing app/module-specific.
- `packages/core` may import `packages/shared`; never `modules/*`.
- A module may import `packages/core`, `packages/shared`, `packages/ui`(frontend); **never another module**.
- Apps wire everything; apps may import modules + packages.
- Modules talk to each other only via kernel events/public service contracts.

### 4.3 Kernel services (`packages/core`)
- **Config**: zod-validated env at boot; typed config object; fail-fast with readable error; `.env.example` documented.
- **Logger**: pino JSON to stdout; request id (`x-request-id` accepted or generated UUID); redact auth headers, API keys, PIN, cookies.
- **Errors**: `AppError(code, httpStatus, userMessage, details?)` taxonomy; central Express error middleware; unknown errors logged and returned as `INTERNAL_ERROR` with requestId only.
- **DB**: `pg` Pool + typed parameterized SQL query helpers; transaction helper. (Drizzle ORM is not used in v1 — see §15 addendum.)
- **Migration runner**: scans enabled modules' `migrations/` sorted; applies unapplied SQL to that module's schema in a transaction; records in `core.schema_migrations`; advisory lock prevents concurrent runners; boot aborts on failure.
- **Module registry**: reads enabled module list; imports manifests; validates contract shape, version, dependency list, unique ids, unique API prefixes; constructs `ctx` per module; mounts routers; fails boot on contract violation.
- **Event bus + outbox**: transactional outbox table `core.domain_events`; modules call `emit(tx, event)`; in-process dispatcher polls at fixed interval (e.g. 2s) with `FOR UPDATE SKIP LOCKED`; handlers idempotent via `(event_id, handler_id)` table `core.event_deliveries`; bounded attempts + exponential backoff + `failed` terminal state logged. Events in v1: `vouchers.voucher.confirmed`, `vouchers.voucher.updated`, `vouchers.voucher.deleted`.
- **Settings**: JSON-schema validated per-module + core settings; DB table with defaults from code; read cached, writes validated; API exposes whitelisted settings.
- **Storage**: interface `put/get/delete/url`; local disk impl under `UPLOAD_DIR` (named volume); image bytes served only via authorized API route, never raw host static access; filenames are generated UUIDs + validated extension; no user-controlled paths.
- **Auth**: optional single-owner PIN (`APP_PIN`). If unset → auth disabled (LAN trust mode, logged at boot). If set → `POST /api/v1/auth/pin` validates constant-time hash compare, issues signed HttpOnly SameSite=Lax session cookie (30d, secret derived from `SESSION_SECRET` env; required when PIN set); middleware guards `/api/v1/*` except auth + root health endpoints; logout endpoint. Interface isolated so RBAC can replace later.
- **Request safeguards**: JSON body limit (1 MB), multipart limit (`UPLOAD_MAX_BYTES`, default 10 MB), `helmet`, simple rate limiter on `/api/v1/vouchers/scan` (e.g. 30 / 15 min / IP), CORS unnecessary (same-origin through nginx). nginx sets `X-Forwarded-For`; Express `trust proxy` set to `1` so rate limiting keys on real client IP (api is only reachable inside compose network).
- **Health**: `/healthz` liveness (process up), `/readyz` DB check + migrations applied + storage writable.
- **Audit**: middleware/helper writing `core.audit_log` for mutations (actor=`owner`/`system`, action, entity, before/after JSON, requestId).
- **Idempotency**: `core.idempotency_keys` keyed by `Idempotency-Key` + route scope; stores response for 24h; applied to create/confirm mutations; mismatched payload reuse → 409.
- **Money/date utils** (in shared): decimal.js wrappers; round half-up 2dp; parse/format DD/MM/YYYY ↔ ISO `date`; format display in configured timezone (default `Asia/Kolkata`, currency `INR`).

### 4.4 Backend module contract
Each module exports:
```ts
interface ModuleManifest {
  id: string;                 // lowercase slug, e.g. "vouchers"
  name: string;
  version: string;            // semver
  description?: string;
  dependsOn?: string[];       // module ids, checked at boot
  settingsSchema?: JSONSchema;
  eventsPublished?: string[];
  eventsConsumed?: string[];
  kernelVersion: string;      // semver range compatible with KERNEL_API_VERSION
  createModule(ctx: KernelContext): ModuleRuntime;
}
interface ModuleRuntime {
  mounts: { prefix: string; router: express.Router }[]; // each mounted at /api/v1/<prefix>
  onBoot?(ctx): Promise<void>;
  onShutdown?(): Promise<void>;
}
```
Kernel validates that all mount prefixes across enabled modules are unique and non-empty (e.g. vouchers module mounts `vouchers` and `images`).
```
Per-module DB schema `mod_<id>`; migration files `m_<id>_NNNN_description.sql`; never touch other schemas.

### 4.5 Frontend module contract
```ts
interface FrontendModule {
  id: string;
  routes: { path: string; element: ReactNode; title: string }[];
  navItem?: { label: string; icon: string; to: string; order: number };
  dashboardWidgets?: { id: string; title: string; component: ReactNode; order: number }[];
  settingsSection?: { id: string; title: string; component: ReactNode };
}
```
App shell fetches `/api/v1/modules` (enabled module metadata + frontend nav/widget descriptors), builds bottom navigation (mobile) and routes dynamically. Core shell owns: layout, error boundary, toasts, query client, 401→PIN screen, offline indicator.

### 4.6 Enable/disable & plug-and-play
- `ENABLED_MODULES` env (CSV; default `vouchers`). Each entry must exist and satisfy dependsOn; else boot fails.
- `core.module_state` stores per-module `enabled` override flag; effective = env listed AND db enabled. Disabled module's routes are not mounted → unknown path returns global `404 NOT_FOUND`; disabled module hidden from `/api/v1/modules` and frontend nav; migrations/data preserved.
- Enable/disable via editing `.env` + restart (DB flag toggled through admin API only if needed later; v1 env-only effective control).
- Add module procedure (documented): create `modules/<id>` with manifest + migrations + backend + frontend, add id to `ENABLED_MODULES`, rebuild compose. No runtime dynamic plugin loading (deterministic, secure builds).
- Version compatibility: kernel exposes `KERNEL_API_VERSION`; module manifest may declare `kernelVersion` range; boot rejects incompatible.
- Future module examples (not built): Ledger (subscribes voucher events), Expenses, Inventory, Crops/Plots, Reminders, Market Prices, Reports.

### 4.7 API conventions
- Base `/api/v1/<mountPrefix>/...` (prefixes declared by module manifest `mounts`); JSON UTF-8.
- Success: `{ "data": ..., "meta"?: {...} }`; list meta: `page, limit, total, totalPages`.
- Error: `{ "error": { "code": "STRING_CODE", "message": "human safe", "details"?: ..., "requestId": "..." } }`.
- All inputs zod-validated; unknown body fields rejected (strict) or stripped per schema — pick **reject** for writes.
- Mutations accept optional `Idempotency-Key` header.
- Pagination: `page` (1-based, default 1), `limit` (default 20, max 100). Lists default exclude soft-deleted and drafts unless `status` filter explicit.
- Dates in JSON: `YYYY-MM-DD`. Timestamps ISO-8601 UTC.
- Currency values in JSON: decimal strings (e.g. `"14580.00"`) to avoid float loss; frontend formats display.
- Request ID returned in header `x-request-id`.

---

## 5. Data Model

Schemas: `core` (kernel), `mod_vouchers` (module). All timestamps `timestamptz NOT NULL DEFAULT now()`. All monetary columns `numeric(12,2)`. All quantities `numeric(10,2)`.

### 5.1 Core tables
- `core.schema_migrations` (module_id text, version text, filename text, applied_at timestamptz, checksum text, PK(module_id, version))
- `core.settings` (key text PK, value jsonb NOT NULL, updated_at)
- `core.module_state` (module_id text PK, enabled boolean NOT NULL DEFAULT true, updated_at)
- `core.domain_events` (id uuid PK, aggregate_type text, aggregate_id text, event_type text, payload jsonb, status enum(`pending`,`processed`,`failed`) default pending, attempts int default 0, available_at timestamptz default now(), processed_at timestamptz, last_error text, created_at)
- `core.event_deliveries` (event_id uuid FK, handler_id text, processed_at timestamptz, PK(event_id, handler_id))
- `core.audit_log` (id uuid PK, actor text, action text, entity_type text, entity_id text, before jsonb, after jsonb, request_id text, created_at)
- `core.idempotency_keys` (key text, scope text, request_hash text, status_code int, response jsonb, created_at, PK(key, scope))
- No users/roles table v1 (PIN session cookie only). Auth interface isolated for later.

### 5.2 Vouchers module tables (schema `mod_vouchers`)
- `agents`: id uuid PK, name text NOT NULL, address text, phone text, created_at, updated_at. Unique normalized `(lower(name), coalesce(phone,''))` expression index.
- `suppliers`: id uuid PK, name text NOT NULL, phone text, created_at, updated_at. Unique lower(name).
- `images`: id uuid PK, storage_key text UNIQUE NOT NULL, original_filename text, mime text NOT NULL, size_bytes int NOT NULL, sha256 text UNIQUE NOT NULL, width int, height int, uploaded_at. (`storage_key` UUID filename under uploads volume; bytes served via API.)
- `vouchers`:
  - id uuid PK; voucher_no text NOT NULL; voucher_date date NOT NULL; agent_id uuid FK agents NOT NULL; supplier_id uuid FK suppliers NOT NULL;
  - status enum(`draft`,`confirmed`) NOT NULL DEFAULT draft;
  - source enum(`ai`,`manual`) NOT NULL;
  - image_id uuid FK images NULL; notes text NULL;
  - total_qty numeric(10,2) NOT NULL DEFAULT 0; gross_total numeric(12,2) NOT NULL DEFAULT 0; deductions_total numeric(12,2) NOT NULL DEFAULT 0; grand_total numeric(12,2) NOT NULL DEFAULT 0; computed_grand_total numeric(12,2) NOT NULL DEFAULT 0; rounding_delta numeric(12,2) NOT NULL DEFAULT 0;
  - created_at, updated_at, confirmed_at timestamptz NULL, deleted_at timestamptz NULL.
  - Partial unique index `(agent_id, voucher_no, voucher_date) WHERE deleted_at IS NULL`.
  - Indexes: `(voucher_date DESC) WHERE deleted_at IS NULL`; `(status)`; `(supplier_id)`; `(agent_id)`; `(image_id)`.
  - Field semantics: `gross_total`, `deductions_total`, `total_qty` derived from rows and server-recomputed on every write; `grand_total` = confirmed/printed net payable (user-editable; from AI/receipt); `computed_grand_total = gross_total - deductions_total`; `rounding_delta = grand_total - computed_grand_total`.
- `voucher_items`: id uuid PK, voucher_id FK ON DELETE CASCADE, position int NOT NULL, qty numeric(10,2) NOT NULL CHECK(qty > 0), price numeric(12,2) NOT NULL CHECK(price >= 0), amount numeric(12,2) NOT NULL; UNIQUE(voucher_id, position).
- `voucher_deductions`: id uuid PK, voucher_id FK ON DELETE CASCADE, position int NOT NULL, label text NOT NULL, rate_percent numeric(6,2) NULL, amount numeric(12,2) NOT NULL CHECK(amount >= 0); UNIQUE(voucher_id, position). Flexible labels (comm, damages, unloading, unlabeled row `""` displayed as `Unlabeled`?, L/F and Cash, etc.). `label` stores stripped printed text; empty label allowed to represent unlabeled line (UI shows "Unlabeled deduction", editable).
- `extraction_runs`: id uuid PK, image_id FK images, voucher_id FK vouchers NULL, status enum(`success`,`failed`), provider text, model text, prompt_version text, latency_ms int, request_hash text, raw_response jsonb, error_code text, error_message text, created_at.
- `voucher_number_sequence`? Not needed; numbers come from receipts.

### 5.3 Deferred schema (documented, NOT created in v1)
- `voucher_templates`: per-agent extraction hints (match hints, deduction label patterns/defaults, prompt notes). Extension point for extraction customization; module owns it when added.

### 5.4 Invariants & validation rules
Computation (server, decimal.js, round half-up 2dp):
1. Each item `amount = round(qty × price)`; if submitted amount differs > 0.01 → auto-correct and add warning `ITEM_AMOUNT_ADJUSTED` (never trust client/AI amounts).
2. `total_qty = sum(qty)`, `gross_total = sum(item.amount)`, `deductions_total = sum(deduction.amount)`.
3. `computed_grand_total = round(gross_total - deductions_total)`.
4. `rounding_delta = round(grand_total - computed_grand_total)`.
5. `grand_total` is the printed/receipt net payable supplied by AI or user. If it is missing or invalid when creating a draft (e.g. scan could not read it), default `grand_total = computed_grand_total` and add warning `UNCERTAIN_FIELD` for `grandTotal`. If `abs(rounding_delta) > tolerance` (setting `rounding_tolerance_paise`, default 100 = ₹1.00) → warning `GRAND_TOTAL_MISMATCH` (non-blocking).
6. If extracted/receipt gross or total qty differs from item sums → warnings `GROSS_TOTAL_MISMATCH`, `TOTAL_QTY_MISMATCH`; server values authoritative for those derived fields, discrepancy shown to user in review before confirm.
7. Warnings: array of `{code, message, field?}` in API responses (computed on read/write, not stored; deterministic).
8. Blocking errors (400/409/422): missing voucher_no/date/agent/supplier name, no items, qty ≤ 0, price < 0, amount < 0, invalid date, duplicate constraints.
9. Any percentage shown on deduction is informational only; amount is authoritative.
10. Deductions/labels preserved as printed (trim whitespace); empty label allowed.

### 5.5 Duplicates
- Same image uploaded again (sha256 exists): if linked to non-deleted voucher → 409 `DUPLICATE_IMAGE` with `details.existingVoucherId`; if previous attempt failed/no voucher → reuse image record.
- Same `(agent_id, voucher_no, voucher_date)` active voucher → DB unique violation mapped to 409 `DUPLICATE_VOUCHER` with existing id.
- Possible near-duplicate (same agent + same voucher_no, different date) → warning `POSSIBLE_DUPLICATE_VOUCHER` listing existing matches, non-blocking.

### 5.6 Migrations
- Raw SQL files per module, checksum recorded; runner applies in lexicographic order within module, in single transaction per file. Changing an applied file → boot fails checksum mismatch. New changes = new file. Drizzle is not used in v1 (see §15).

### 5.7 Timezone
- DB `date` for voucher_date (no TZ shift). Summary boundaries computed using setting `timezone` (default `Asia/Kolkata`). API returns date strings; frontend displays DD/MM/YYYY.

---

## 6. AI Extraction Pipeline

### 6.1 Provider abstraction
```ts
interface ReceiptExtractor {
  readonly provider: string;
  readonly model: string;
  extract(input: { image: { bytes: Buffer; mime: string }; promptVersion: string; templateHints?: unknown }): Promise<ExtractionResult>;
}
```
- Gemini implementation in `modules/vouchers/backend/ai/gemini.ts` using official `@google/genai` SDK.
- Selected by `AI_PROVIDER` (`gemini` default, `disabled` for manual-only, `fake` for automated tests/E2E only — boot rejects `fake` when `NODE_ENV=production`).
- `GEMINI_API_KEY` required when provider=gemini; `GEMINI_MODEL` env (implementation step verifies currently supported vision model from Google docs before setting default; do not assume model name in code without checking).
- `fake` provider returns scripted fixture JSON so tests/E2E exercise full flow without network.

### 6.2 Client-side image prep
- `<input type="file" accept="image/*" capture="environment">` (camera or gallery).
- Before upload: draw to canvas, downscale so longest edge ≤ 2048 px (skip if smaller), export JPEG quality 0.85; this also strips EXIF and keeps uploads small. HEIC: rely on browser decoding (Android Chrome camera yields JPEG); if browser cannot decode, show `UNSUPPORTED_IMAGE` message and allow manual entry.
- Preview original/processed before upload; allow retake.

### 6.3 Server validation & storage
- Multipart single file field `image`; validate declared mime against sniffed magic bytes (JPEG/PNG/WebP); enforce max bytes; decode dimensions server-side (sharp optional or `image-size`); reject corrupt.
- Compute sha256; dedupe as §5.5. Store under `UPLOAD_DIR/<uuid>.<ext>`.

### 6.4 Extraction request (prompt contract)
- Prompt version constant (e.g. `vouchers-extract-v1`), stored with run.
- System/task prompt (English): role = receipt parser; describe receipt layout (header, voucher no/date DD/MM/YYYY, supplier, item rows qty/price/amount, totals, deduction rows incl. optional `(-)` and sometimes unlabeled row, grand total); instructions:
  - Return ONLY JSON conforming schema.
  - Use decimal strings for all numbers, no currency symbols/commas.
  - Dates normalized to `YYYY-MM-DD`; if day/month ambiguous choose DD/MM/YYYY convention and add field path to `uncertainFields`.
  - Empty/unlabeled deduction label → `""`; preserve labels as printed.
  - Do not invent missing values; use `null` and add field path to `uncertainFields`.
  - If image is not a voucher → `isVoucher: false`.
- Gemini structured output: `responseMimeType: "application/json"`, response schema matching `ExtractionResult`; temperature 0.
- Response schema (draft DTO):
```json
{
  "isVoucher": true,
  "agent": { "name": "...", "address": "...", "phone": "..." },
  "voucherNo": "214",
  "voucherDate": "2024-04-26",
  "supplierName": "TK",
  "items": [{ "qty": "3", "price": "2100.00", "amount": "6300.00" }],
  "printed": { "totalQty": "8", "grossTotal": "14580.00", "grandTotal": "12624.00" },
  "deductions": [{ "label": "Comm @ 4.00 %", "ratePercent": "4.00", "amount": "583.20" }],
  "uncertainFields": ["voucherDate"]
}
```
- Normalizer validates with zod (string decimals → decimal.js), trims, defaults missing address/phone to "", missing ratePercent to null, allows empty deductions/items arrays at draft stage but blocking if no items on confirm.

### 6.5 Reliability & cost controls
- Timeout per attempt `AI_TIMEOUT_MS` default 45000; total max attempts `AI_MAX_ATTEMPTS` default 2; retry only on network error/timeout/429/5xx with short backoff (base 1s + jitter); no retry on 400/401/403/parse-not-a-voucher.
- Single in-process concurrency semaphore (default 2) to protect free-tier quotas.
- One `extraction_runs` row per attempt (provider, model, prompt_version, latency, raw response trimmed/sanitized, error); the successful attempt links `voucher_id`. No API key in logs.
- Endpoint rate limit scan route; upload size limited; failures never delete uploaded image until TTL cleanup (not needed v1).
- Daily quota exhaustion (429) maps to `AI_RATE_LIMITED` 503 with manual fallback hint.

### 6.6 Scan flow (happy path)
1. `POST /api/v1/vouchers/scan` multipart (optional `Idempotency-Key`).
2. Validate image → dedupe/store → create extraction_run(pending implicit; row inserted on completion or failure).
3. Call extractor. Failure → run failed; respond 502/503/422 `AI_*` error including `details.imageId`; UI offers "Enter manually with this image".
4. Success but `isVoucher=false` → run failed code `NOT_A_VOUCHER`, 422; image kept reference in details.
5. Normalize + recompute warnings; in one transaction upsert agent/supplier by name (normalized), create draft voucher + items + deductions + link image + extraction_run success → return 201 draft with warnings.
6. UI review form. Save edits via `PATCH`; confirm via `POST /confirm`. Confirm runs final validation; on success status=confirmed, confirmed_at set, enqueue `vouchers.voucher.confirmed` outbox event in same tx; audit log. If duplicate index conflict → 409. Confirm is idempotent with Idempotency-Key; repeated confirm on already-confirmed returns 200 current voucher (no duplicate events).
7. Drafts are visible in list under Draft tab and survive browser close.

### 6.7 Manual entry flow
- UI toggle "Manual entry" (always visible) or automatic fallback after scan failure with image attached.
- `POST /api/v1/vouchers` with JSON body `{ voucherNo, voucherDate, agentName, agentAddress?, agentPhone?, supplierName, items[], deductions[], grandTotal, notes?, imageId? }`, `source: manual`, creates draft (or confirm via subsequent call). Same validation/recompute/warnings. No AI call.
- Manual mode available when `AI_PROVIDER=disabled`; scan endpoint returns 503 `AI_DISABLED` and UI defaults to manual (if photo chosen, upload it via separate image attach? v1: manual form allows optional image upload using `POST /api/v1/vouchers/scan-image-only`? Simplify: manual create accepts `imageId` obtained from `POST /api/v1/images` multipart upload endpoint). Endpoints final:
  - `POST /api/v1/images` (multipart `image`) → 201 `{id, sha256, ...}` or reuse existing; validates/dedupes; this is generic upload used by manual fallback; scan endpoint handles its own upload internally.
  - Simpler consistency: scan endpoint uploads image then extracts; manual-with-photo UI calls `POST /api/v1/images` then `POST /api/v1/vouchers {imageId}`. Both paths share image service.

---

## 7. API Surface (v1)

All under `/api/v1`; auth guard unless PIN unset; errors per §4.7. JSON values decimals as strings.

### Core
| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/healthz` (root, no prefix) | liveness | exempt auth |
| GET | `/readyz` (root) | DB + migrations + storage | exempt auth |
| GET | `/modules` | enabled modules metadata for UI | nav/widgets/version |
| POST | `/auth/pin` | login with PIN | issued only if APP_PIN set; body `{pin}`; sets cookie |
| POST | `/auth/logout` | clear session | |
| GET | `/auth/me` | auth status | `{authenticated, pinRequired}` |
| GET | `/settings` | effective settings (timezone, currency, rounding tolerance, default hints) | |
| PATCH | `/settings` | update mutable settings (core) | zod validated; audit |

### Vouchers module (prefix `/vouchers`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/scan` | multipart `image`; AI extracts + creates draft; returns draft + warnings + image info; errors 400 `INVALID_IMAGE`, 409 `DUPLICATE_IMAGE`, 422 `NOT_A_VOUCHER`, 503 `AI_DISABLED`/`AI_UNAVAILABLE`/`AI_RATE_LIMITED` with `details.imageId` |
| POST | `/` | create manual draft (JSON, optional `imageId`); returns draft + warnings |
| GET | `/` | list; query `status` = `all` (default) \| `draft` \| `confirmed`, plus `from`, `to`, `agentId`, `supplierId`, `q`, `page`, `limit`; always excludes soft-deleted; sorted voucher_date DESC, created_at DESC; returns list summary fields only |
| GET | `/summary` | see summary table below; registered BEFORE `/:id` route |
| GET | `/:id` | full detail: voucher + items + deductions + image metadata + warnings + computed totals + audit timestamps |
| PATCH | `/:id` | update draft/confirmed fields; replaces items/deductions arrays atomically (positions by array order); recompute; audit before/after; allowed on confirmed too (corrections) with audit; emits `vouchers.voucher.updated` if confirmed |
| POST | `/:id/confirm` | draft→confirmed; validation; idempotent; emits outbox event |
| DELETE | `/:id` | soft delete (deleted_at); allowed drafts+confirmed; audit; emits deleted event if was confirmed |

Route registration order: static paths (`/scan`, `/summary`) before `/:id`. Confirmed→draft reopen is not part of v1; corrections use PATCH on confirmed vouchers (audited).

### Images module (owned by vouchers module)
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/images` | multipart upload for manual fallback; validates/dedupes; returns image metadata |
| GET | `/api/v1/images/:id/content` | streams image bytes (auth guard); `Cache-Control: private, max-age=3600` |

### Summary (vouchers module)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/vouchers/summary` | query `from`, `to`, optional `agentId`, `supplierId`; confirmed-only by default (`includeDrafts=true` optional). Returns: `voucherCount`, `totalQty`, `grossTotal`, `deductionsTotal`, `grandTotal`, `computedGrandTotal`, `roundingDeltaTotal`, `deductionsByLabel[]`, `daily[]` (date, count, gross, grand), `monthly[]` (month, count, gross, grand). All decimal strings. Boundaries in configured TZ. |

### Error codes (initial)
`VALIDATION_ERROR` 400, `INVALID_IMAGE` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `MODULE_DISABLED` 404, `METHOD_NOT_ALLOWED` 405, `DUPLICATE_IMAGE` 409, `DUPLICATE_VOUCHER` 409, `IDEMPOTENCY_CONFLICT` 409, `DUPLICATE_CONFLICT` 409, `NOT_A_VOUCHER` 422, `UNPROCESSABLE_VOUCHER` 422, `AI_DISABLED` 503, `AI_UNAVAILABLE` 502, `AI_RATE_LIMITED` 503, `INTERNAL_ERROR` 500, `RATE_LIMITED` 429.

Warnings codes: `ITEM_AMOUNT_ADJUSTED`, `GROSS_TOTAL_MISMATCH`, `TOTAL_QTY_MISMATCH`, `GRAND_TOTAL_MISMATCH`, `POSSIBLE_DUPLICATE_VOUCHER`, `DATE_AMBIGUOUS` (if AI flagged date uncertain), `UNCERTAIN_FIELD` (surfaced from uncertainFields), `UNLABELED_DEDUCTION`.

Validation warnings are returned inside `data.warnings` (or top-level `meta.warnings` — choose `data.warnings` for detail; list endpoints omit).

---

## 8. Frontend (PWA, mobile-first)

### 8.1 Shell
- Vite + React + TypeScript + React Router; TanStack Query for server state (retries off for mutations; simple caching keys); react-hook-form + zod resolver with shared schemas; small local UI state only. No global state lib.
- `packages/ui`: design tokens (spacing, colors, typography, safe-area insets), components: AppBar, BottomNav, Button, Field, NumericInput (decimal keyboard `inputMode="decimal"`), DateInput, Sheet/Modal, Toast, Skeleton, EmptyState, WarningBanner, ImagePreview(zoom), Table rows for items, ConfirmDialog.
- App shell: top header (screen title, offline chip), bottom nav built from enabled modules (`Dashboard`, `Capture`, `Vouchers` for v1; Settings accessible from header), error boundary per route, global toast, React Query provider, auth gate (PIN screen when `/auth/me` says required and 401 occurs).
- PWA manifest (name, icons, theme color, display standalone, start_url `/`), service worker precaches static shell only; **API responses never cached** (avoid stale accounting). Offline: show banner "No connection — actions disabled"; preserve unsaved form state in memory; disable submit; no background sync v1.
- Visual language: clean, high contrast, large touch targets (min 44px), numeric tabular columns; English labels; receipt photos always viewable beside/above form.
- Timezone display: date fields shown as DD/MM/YYYY with day-first helper; date picker native `<input type="date">` returning ISO.

### 8.2 Screens / flows
1. **Dashboard** (`/`, module widget): range selector (Today, This month, Season/custom from-to), KPI cards (vouchers count, total qty, gross, deductions, net payable), deductions breakdown list, daily/monthly mini table or bars; pulls `/vouchers/summary`; draft count notice with link; empty state with CTA "Scan voucher".
2. **Capture** (`/capture`): mode switch `Scan with AI` | `Manual entry` (manual also auto-offered when AI disabled/fails). Pick/camera → preview → Upload & Extract (progress states: uploading, extracting) → on success route to Review prefilled; on AI error show error card + "Retry" + "Enter manually with this photo" (keeps uploaded `imageId`).
3. **Review / Edit voucher** (`/vouchers/:id/edit`; used after scan draft creation, manual draft creation, and from detail Edit button): editable header (agent name/address/phone, voucher no, date, supplier), items table (qty/price/amount; amount auto-hint = qty×price; add/remove/reorder rows), deductions list (label, optional rate %, amount; add/remove), printed Grand Total editable field, computed summary card (gross, deductions total, computed net, printed net, delta), warnings banner (each warning with field focus link), image collapsible/fullscreen viewer, actions: `Save draft` and `Confirm & Save`; confirm shows duplicate error inline if 409; unsaved-changes guard.
4. **Vouchers list** (`/vouchers`): tabs All / Drafts / Confirmed; search (`q` matches voucher no, supplier, agent, notes); filters sheet: date from/to, agent, supplier; paginated infinite/“Load more” list cards showing date, voucher no, agent/supplier, grand total, status badge, warning marker; tap → detail.
5. **Voucher detail** (`/vouchers/:id`): read-only structured view + totals + warnings; image viewer; Edit button → review/edit; Delete with confirm dialog (soft delete → back to list); confirmed badge; created/updated/confirmed timestamps.
6. **Settings** (`/settings`): editable core/vouchers settings (timezone display read-only? allow timezone select, currency, rounding tolerance); info about server/AI status (`/auth/me`, `/modules`); logout if PIN.
7. **PIN screen** (conditional): numeric/text input, submit, error toast.

### 8.3 Frontend states & errors
- Every query: loading skeleton, error card with retry, empty state.
- Mutations: disable button while pending (prevent double submit), success toast + navigation, error mapped by `error.code` to human messages; unknown errors show requestId.
- Warnings styling: amber banner, never block confirm unless blocking error.
- Responsive: designed 360–430 px wide; max-width container on desktop ~720 px centered.

---

## 9. Security, Privacy, Operations

### 9.1 Security
- LAN-first: only `web:80` published. Document: do not expose port to public internet without TLS + auth. Recommend HTTPS reverse proxy (Caddy/Traefik) or private mesh (Tailscale/Cloudflare Tunnel) for off-LAN access (out of scope implementation).
- Optional PIN: constant-time compare (hash PIN with scrypt at boot), HttpOnly signed session cookie, `SESSION_SECRET` required if PIN set, logout; rate-limit auth attempts (10 / 15 min / IP). No PIN → UI shows "LAN trust mode".
- Secrets only in `.env` (gitignored); `.env.example` with placeholders; never logged; Gemini key server-side only.
- Input validation zod strict; SQL via Drizzle/parameterized queries; upload magic-byte checks, size limits, UUID storage keys; image serving via auth route; path traversal impossible.
- Headers via helmet; disable x-powered-by; JSON limit; rate limit scan + auth; trust proxy only through nginx compose network proper config.
- Container hardening: non-root `api`, read-only root FS where feasible (except volume/tmp), no Docker socket mount, pinned base image major versions, healthchecks.
- Audit log for create/update/confirm/delete/settings changes.
- Privacy note: Gemini receives voucher images when AI enabled. If unacceptable, set `AI_PROVIDER=disabled` (manual only) or swap provider later behind interface.

### 9.2 Reliability & error handling
- Boot order: config validate → logger → DB connect (retry 10× 2s then fail) → migrations (advisory lock, fail-fast) → module registry validate → start outbox worker → listen.
- Graceful shutdown SIGTERM/SIGINT: stop accepting, finish in-flight, close outbox worker/pool.
- HTTP request timeout middleware (e.g. 60s; scan route up to 120s allowed via route-level timeout), body parsing errors mapped cleanly.
- All async handlers wrapped; unhandled rejections logged + process exit (container restarts).
- Outbox worker: `FOR UPDATE SKIP LOCKED`, exponential backoff on failure, max 5 attempts, then status failed + error logged; admin inspect later.
- Idempotency prevents duplicate voucher creation from double taps/retries.
- Drafts persisted immediately after extraction so lost browser state doesn't lose scan.
- DB constraints backstop service validation.
- Migrations transactional; checksum guard.

### 9.3 Observability
- pino JSON logs with request id, method, path, status, duration; no receipt contents/secrets in logs.
- `/healthz`, `/readyz` wired to container healthchecks.
- Audit log + extraction_runs as built-in domain observability.
- No external APM/metrics v1; structured logs sufficient for single-host.

### 9.4 Backup & restore (documented in README/ops docs)
- Postgres: `docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > backup-YYYYMMDD.dump`.
- Uploads: archive `uploads` volume data dir.
- Restore commands documented; no automated scheduler in app v1.

### 9.5 Configuration (`.env.example`)
`COMPOSE_PROJECT_NAME=farmerapp`
`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`
`APP_PORT=8080`, `NODE_ENV=production`, `LOG_LEVEL=info`
`APP_PIN=` (optional), `SESSION_SECRET=` (required if PIN set)
`AI_PROVIDER=gemini|disabled|fake` (fake rejected in production), `GEMINI_API_KEY=`, `GEMINI_MODEL=`, `AI_TIMEOUT_MS=45000`, `AI_MAX_ATTEMPTS=2`, `AI_CONCURRENCY=2`
`ENABLED_MODULES=vouchers`
`UPLOAD_DIR=/data/uploads`, `UPLOAD_MAX_BYTES=10485760`
`APP_TIMEZONE=Asia/Kolkata` (seed setting), `ROUNDING_TOLERANCE_PAISE=100`
(Boot fails with clear message if provider=gemini and key/model missing.)

---

## 10. Testing Strategy

- **Unit (Vitest, shared/core/module services)**: money decimal/rounding, validation invariants, warning generation, date parsing (incl. ambiguous), deduction normalization, prompt building, zod schemas, migration checksum logic (pure parts).
- **Backend integration (Vitest + supertest + real Postgres via compose `test-db` profile, reset schema per suite)**: every route, transactions, duplicate constraints, idempotency, outbox emit on confirm, module enable/disable boot validation, auth PIN flow, image upload validation/dedupe, extraction flow with **fake extractor** covering success, not-a-voucher, timeout/retry, malformed JSON, quota errors.
- **Fixture contract tests**: copy 7 sample receipts into `fixtures/receipts/` with expected JSON (values from §1.3); fake extractor returns fixture parse; assert server computations, `rounding_delta`, warnings, stored values. Live Gemini test optional, env-gated (`LIVE_AI_TEST=1`), not in CI.
- **Frontend unit/component (Vitest + Testing Library)**: numeric input handling, review form add/remove rows/recompute hints, warnings display, error mapping, auth gate, nav building from modules.
- **E2E (Playwright, mobile viewport 390×844, compose stack with fake AI env)**: scan→review→confirm→list→detail→dashboard totals; manual entry with AI disabled; duplicate upload; PIN flow if enabled; disabled module hides nav.
- **Static quality**: ESLint (incl. import boundaries), Prettier, TypeScript strict `noUncheckedIndexedAccess`, typecheck both apps.
- **CI (GitHub Actions)**: install cache → lint → typecheck → unit → build → integration (postgres service) → frontend tests → E2E (compose) → docker build. PR required checks; no merge with failures.
- **Definition of done per PR**: tests added, no skipped tests without reason, no TODOs in code for in-scope behavior, docs updated if contracts change.

---

## 11. Development Workflow

- Dev compose override: hot reload (tsx watch api, vite dev for web) with db + fake/real AI; `npm` workspaces scripts at root: `dev`, `test`, `lint`, `typecheck`, `build`, `e2e`.
- Prod: `docker compose up -d --build`.
- Root README (created during implementation) documents: setup, env, LAN URL discovery, backup/restore, adding module, PIN, AI disable, troubleshooting.
- Git: initialize repo at implementation start; commit spec + plan before code; conventional commits.
- **Anti-assumption rule**: any ambiguity discovered during implementation is recorded in this spec's Decisions Log (or a follow-up spec) before choosing; do not silently invent behavior. Contracts in §5–§7 are normative; changing them requires spec update first.

---

## 12. Implementation Phases (high-level — detailed plan via writing-plans)

0. **Scaffold**: git init, workspaces, TS configs, lint (boundaries), Docker compose skeleton, env validation, health endpoints.
1. **Kernel**: DB pool, migration runner, core tables/migrations, module registry, error taxonomy, logger, settings, storage, auth, idempotency, outbox, audit.
2. **Vouchers domain**: schema migrations, repositories/services, validation/recompute/warnings, agents/suppliers upsert, duplicates, images service, CRUD + confirm + summary APIs, unit+integration tests.
3. **Extraction**: provider interface, Gemini impl, prompt+schema v1, scan flow, retries/timeouts/concurrency, extraction_runs, fake provider for tests, fallback wiring.
4. **Frontend**: UI kit essentials, app shell/PWA, auth gate, dashboard, capture/scan, review/edit form, manual entry, list, detail, settings, error/warning UX.
5. **Hardening**: E2E, compose prod build (nginx, non-root, healthchecks), backup docs, README, fixture contract tests, CI workflow.
6. **Release check**: full acceptance criteria §2.4 on fresh machine.

---

## 13. Open Items / Assumptions to Confirm

These are current assumptions; correct any before implementation plan is finalized:
1. Server host = any always-on Docker-capable machine on same LAN as phone; off-LAN access not required v1.
2. Single owner, optional PIN; multi-user/RBAC later.
3. Gemini external processing of receipt images acceptable when AI enabled; manual mode must fully work with `AI_PROVIDER=disabled`.
4. No export, payment tracking, or templates UI in v1 (extension points documented).
5. English UI; receipt dates DD/MM/YYYY; currency INR; timezone Asia/Kolkata defaults.
6. No offline write queue in v1; network required for save.
7. Sample images in folder become test fixtures; duplicates ignored (sha256 dedupe handles same photos).
8. `GEMINI_MODEL` default confirmed during implementation against current Google docs; not assumed here.

---

## 14. Glossary

- **Commission (`Comm @ x %`)**: agent commission deduction, e.g. 4% of gross in samples.
- **Damages (`Less For Damages`)**: deduction for damage; 5% of gross in samples.
- **UnLoading**: per-quantity deduction in samples (not fixed %).
- **L/F And Cash**: deduction line (label kept verbatim; meaning not assumed by system).
- **Unlabeled deduction**: deduction row with no printed label (stored with empty label; editable).
- **Gross total**: sum of item amounts.
- **Grand Total / net payable**: printed net after deductions; authoritative accounting value; compared to computed net with tolerance warning.
- **Rounding delta**: `grand_total - computed_grand_total`.
- **Modular monolith**: single deployable API process composed of kernel + isolated modules with strict contracts.

---

## 15. Environment Adaptability & Portability Addendum (2026-12-22)

Project is planned only; no build on the authoring host. Plans are normative execution documents in `docs/superpowers/plans/`.

### 15.1 Host contract
- Required on any build/run host: **Docker Engine/Desktop with Compose v2** + **git**. Nothing else: no host Node/npm/Postgres/browsers/Make.
- All commands run from repo root through `docker compose`; documented equally for Windows/macOS/Linux shells.
- Optional editor integration: `.devcontainer/devcontainer.json` (works via VS Code Dev Containers or devcontainer CLI; not required).

### 15.2 Portability rules
- Repo-relative paths only; LF line endings via `.gitattributes`; UTF-8; `.editorconfig`.
- No OS-specific scripts required for core workflows; logic lives in container images / npm scripts executed in containers.
- Official multi-arch base images: `node:20-alpine`, `postgres:16-alpine`, `nginx:alpine`; no `platform:` pin in compose. Named volumes for `pgdata`, `uploads`, `api_node_modules`, `web_node_modules`; bind mounts only in dev override.
- All config via `.env` (committed `.env.example`): ports configurable (`APP_PORT`, `DEV_WEB_PORT`, `DEV_API_PORT`, `DEV_DB_PORT`), DB creds/`DATABASE_URL`, `APP_TIMEZONE`, `APP_PIN`/`SESSION_SECRET`, `AI_PROVIDER`/`GEMINI_API_KEY`/`GEMINI_MODEL`, `ENABLED_MODULES`, upload limits, `ROUNDING_TOLERANCE_PAISE`.
- Compose workflows:
  - Dev: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up`
  - Tests: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test npm test` (ephemeral `test-db` profile; no network/AI needed)
  - E2E: `docker compose -f docker-compose.yml -f docker-compose.test.yml --profile e2e run --rm e2e npm run e2e -w @farmer/web` (Playwright container; fake AI)
  - Prod: `docker compose up -d --build` (only `APP_PORT` published)
- Reproducibility: `package-lock.json` committed; `npm ci` everywhere; base image major tags; migration checksum guard.
- CI runner-agnostic: canonical checks are container commands; GitHub Actions workflow is a thin template only.
- AI-free tests: `AI_PROVIDER=fake` or `disabled`; live Gemini test env-gated (`LIVE_AI_TEST=1`), never in CI.

### 15.3 Implementation choices locked by plans
- Backend runtime: Node 20 + Express 5 + TypeScript, compiled for production by esbuild bundling workspace sources; dev/test run via tsx/vitest.
- DB access: `pg` Pool with parameterized SQL helpers (no Drizzle in v1); migrations via kernel raw-SQL runner.
- Validation: zod v3; money: decimal.js; logging: pino; uploads: multer (memory) + magic-byte sniff; auth: scrypt PIN + HMAC-signed HttpOnly cookie.
- Frontend: Vite + React 18 + TypeScript + React Router + TanStack Query + react-hook-form + zod; hand-written PWA manifest/service worker (static shell only); no runtime Node.
- Build/prod images: multi-stage Dockerfiles; API prod runs non-root Node; web prod nginx serves static files and proxies `/api` to `api:3000`.

### 15.4 Deployment adaptation matrix
- Laptop Docker Desktop (Windows/macOS; WSL2 backend recommended on Windows): default compose.
- Linux mini-PC/VPS: default compose; publish port on `127.0.0.1` behind external TLS reverse proxy (Caddy/Traefik/nginx) for remote access.
- ARM64 host: core images multi-arch; E2E Playwright profile may require amd64 emulation or CI execution — documented caveat.
- Future hosted services: `DATABASE_URL` swap and storage interface replacement only; no code rewrite.
- Kubernetes/managed platforms out of scope v1.

### 15.5 Planning docs
- `docs/superpowers/plans/2026-12-22-01-foundation-kernel.md`
- `docs/superpowers/plans/2026-12-22-02-vouchers-domain-api.md`
- `docs/superpowers/plans/2026-12-22-03-ai-extraction.md`
- `docs/superpowers/plans/2026-12-22-04-frontend-pwa.md`
- `docs/superpowers/plans/2026-12-22-05-hardening-release.md`

Any discovered ambiguity or contract change must be recorded here (or in this spec) before implementation deviates.

---

## 16. Confirmed Assumptions & Requirements Baseline (2026-12-22)

User explicitly confirmed all §13 assumptions on 2026-12-22:

- **AC-01:** Single owner, optional PIN; no multi-user/RBAC v1.
- **AC-02:** Local/LAN deployment only; off-LAN access not required v1.
- **AC-03:** No CSV/Excel export, payment tracking, or voucher-template UI in v1.
- **AC-04:** English UI; INR; timezone Asia/Kolkata default; receipts DD/MM/YYYY.
- **AC-05:** Network required for save; no offline write/sync queue v1.
- **AC-06:** Gemini external processing of receipt images accepted when AI enabled; manual mode fully works with `AI_PROVIDER=disabled`.
- **AC-07:** Single-owner daily volume scale; no external queue/workers/multi-tenancy scaling v1.

Pre-build requirement resolutions (recorded in `docs/execution/decisions.md` D-005..D-010 and `docs/execution/REQUIREMENTS.md`):

- **R-01 / D-005:** Add read-only lookup endpoints `GET /api/v1/vouchers/agents` and `GET /api/v1/vouchers/suppliers` for list filter selects (Plan 2 Task 4 + Plan 4 Task 6; contracts + tests).
- **R-02 / D-006:** Gemini preflight gate before P3 signoff: verify installed SDK API + current official model docs; env-gated `LIVE_AI_TEST=1` real-fixture smoke recorded in journal; fake/disabled tests always run; unavailable key marks P3 `DONE_WITH_CONCERNS` and release blocker.
- **R-03 / D-007:** Before P4 execution, packetizer expands behavioral tasks into concrete file-level component/test packets and splits oversized tasks; validate interfaces against P2/P3 journals/context-map.
- **R-04 / D-008:** Dev compose must publish only intended dev ports (5173/3000/5432); base prod 8080 must not merge into dev (dev override uses Compose `!override`, verified in P1-T02 config acceptance).
- **R-05 / D-009:** Dependency/API version checks (Express 5, multer 2, image-size, `@google/genai`, esbuild workspace bundling, Playwright image) verified via typecheck/build/live smoke in owning tasks; record adjustments in journal/decisions.
- **R-06 / D-010:** Requirement traceability mandatory: packets/reviews reference requirement IDs; `docs/execution/REQUIREMENTS.md` is the execution index (spec remains normative for behavior).

Requirements registry, acceptance criteria, task traceability matrix, and pre-build gates G1–G4 live in `docs/execution/REQUIREMENTS.md`. Change control: `decisions.md` entry → spec/baseline/plan erratum → packet refresh before code.
