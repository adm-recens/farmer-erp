# Requirements Baseline — Farmer App v1

Status: Approved pre-build baseline (2026-12-22). Normative execution index.
Precedence: Spec (`docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md`) > Plans > Task packets. This file indexes requirements, mappings, and gates; it does not override contracts. Changes follow change control (§7).

Verification artifacts are recorded in `docs/execution/journal/<ID>.md`, `reviews/<ID>.md`, and commit history. Every task packet/review must reference applicable requirement IDs.

## 1. Confirmed Assumptions (user-confirmed 2026-12-22)

| ID | Assumption |
|---|---|
| AC-01 | Single owner; optional PIN; no multi-user/RBAC in v1. |
| AC-02 | Local/LAN deployment only; off-LAN access not required v1 (TLS external proxy/mesh out of scope). |
| AC-03 | No CSV/Excel export, payment tracking, or voucher-template UI in v1. |
| AC-04 | English UI; INR currency; timezone Asia/Kolkata default; receipts DD/MM/YYYY. |
| AC-05 | Network required for save; no offline write/sync queue in v1. |
| AC-06 | Gemini external processing of receipt images accepted when AI enabled; manual mode works with `AI_PROVIDER=disabled`. |
| AC-07 | Single-owner daily volume scale; no external queue/worker/multi-tenant scaling in v1. |

## 2. Open-Item Resolutions (pre-build)

| ID | Decision |
|---|---|
| R-01 | Add read-only `GET /api/v1/vouchers/agents` and `GET /api/v1/vouchers/suppliers` (id/name; agent address/phone optional) to populate Plan 4 list filter selects. Backend `agentId`/`supplierId` list filters retained. Amend Plan 2 Task 4, Plan 4 Task 6, contracts, tests. |
| R-02 | Before P3-T02: verify Gemini SDK types/official docs, choose current model via `GEMINI_MODEL`, obtain key. P3 signoff requires human-run env-gated `LIVE_AI_TEST=1` smoke against real fixtures, recorded in journal. Fake/disabled always work. |
| R-03 | Before P4 start: packetizer expands behavioral P4 tasks into concrete file-level component/test packets and splits oversized tasks; validate interfaces against P2/P3 journals/context-map first. |
| R-04 | Plan 1 Task 2 must verify dev compose publishes only intended host ports (web 5173, api 3000, db 5432 optional); base prod `APP_PORT=8080` must not collide. Use Compose override/split if merged. |
| R-05 | Dependency/API specifics (Express 5, multer 2, image-size, `@google/genai`, esbuild workspace bundling, Playwright image tag) verified by typecheck/build/live smoke in owning task; record version/decision in journal if adjusted. |
| R-06 | Requirement traceability is mandatory: packet/review reference requirement IDs; no untraceable behavior change. |
| R-07 | Unlabeled deduction rows are normal receipt data (D-058): stored as `label: ""`, displayed as `Unlabeled`; `UNLABELED_DEDUCTION` removed from the warning vocabulary and from `calculateVoucher`/review form. Voucher-only UX refresh (FR-15/FR-16) keeps the green palette; no schema/security change. Addendum `2026-12-26-unlabeled-deductions-ui-addendum.md`. |
| R-08 | Duplicate identity is supplier-scoped (D-059): active voucher unique `(supplier_id,voucher_no,voucher_date)`; agent-scoped key removed; `POSSIBLE_DUPLICATE_VOUCHER` removed (no cross-date correlation). Ledger layout for Items/Deductions/Totals. Addendum `2026-12-26-supplier-uniqueness-ledger-addendum.md`. |
| R-09 | Reviewer workspace + layout correctness (D-060): `Field`/grids never overflow (`min-width:0`, `minmax(0,1fr)`); original receipt always visible in Review/Edit (persistent aside on wide, prominent top card on phones); Dashboard/Settings/Capture use flat sections/segmented controls. UI-only. Addendum `2026-12-26-reviewer-workspace-addendum.md`. |

## 3. Requirements Registry

Format: **ID — requirement; acceptance.** Sources use spec `§`. Tasks are primary owners.

### 3.1 Business Rules (BR)

- **BR-01 — Receipt model:** photo vouchers from commission agents with header, voucher no/date, supplier, item rows (qty/price/amount), totals, flexible deductions, grand total; support multiple agents/similar layouts; never hardcode per-agent deduction formulas. **Accept:** all 7 fixtures parse/compute; arbitrary deduction labels/amounts preserved. (§1.2–1.4, §5, §6) Tasks P2-T02/T04, P3-T01, P5-T01.
- **BR-02 — Money precision:** monetary values as decimal strings in API, Postgres `numeric(12,2)`/`numeric(10,2)`, decimal.js half-up 2dp arithmetic; no JS float math; server recomputes derived totals on every write. **Accept:** shared money tests + fixture totals exact strings; client/AI amounts never trusted. (§5.3–5.4) P1-T03, P2-T02/T04.
- **BR-03 — Totals invariants/warnings:** item `amount=qty×price`; `totalQty`, `grossTotal`, `deductionsTotal`, `computedGrandTotal=gross-deductions`, `roundingDelta=grandTotal-computed`; mismatches produce warnings (`ITEM_AMOUNT_ADJUSTED`, `TOTAL_QTY_MISMATCH`, `GROSS_TOTAL_MISMATCH`). Warnings non-blocking; blocking validation for missing header/no items on confirm/invalid values. **Accept:** domain + fixture contract tests. (§5.4) P2-T02/T04, P5-T01.
- **BR-04 — Printed grand total authority:** `grand_total` is printed/receipt net payable supplied by AI/user; never silently overwritten. Missing/invalid → default computed net + `UNCERTAIN_FIELD` warning. Delta beyond tolerance (`rounding_tolerance_paise`, default 100) → `GRAND_TOTAL_MISMATCH`. **Accept:** fixture deltas −0.40..+0.80 preserved; tolerance setting honored. (§5.4, §1.3) P2-T02/T04, P3-T01, P5-T01.
- **BR-05 — Flexible deductions:** deductions list `{label, ratePercent?, amount}`; empty label stored and warns `UNLABELED_DEDUCTION`; rate informational only. **Accept:** fixture 214/181/etc incl. unlabeled row round-trip. (§5.2, §5.4, §1.3) P2-T02/T04, P3-T01.
- **BR-06 — Dates/timezone:** receipt DD/MM/YYYY, normalize to ISO `YYYY-MM-DD`; invalid/missing date blocks; display DD/MM/YYYY; date columns no TZ shift; settings timezone default Asia/Kolkata. **Accept:** `26/04/2024→2024-04-26`; 31/02 invalid; pg DATE type parser returns string. (§5.7) P1-T03/T04, P2-T01/T02, P3-T01, P4-T05.
- **BR-07 — Duplicates:** image sha256 dedupe; same sha linked to active voucher → 409 `DUPLICATE_IMAGE` with existing id; unlinked image reused; active voucher unique `(supplier_id,voucher_no,voucher_date)` → 409 `DUPLICATE_VOUCHER`; the same number may be issued to other suppliers or other dates; soft delete frees unique key. **Accept:** API tests cover 409s, reuse, supplier-scoped uniqueness, delete/recreate. (§5.5) P2-T04, P11-T01.
- **BR-08 — Draft/confirmed lifecycle:** scan/manual create draft persisted with image/source; edits allowed on draft/confirmed with before/after audit; confirm requires ≥1 item and is idempotent (repeat returns current, emits event once); confirmed edits emit `vouchers.voucher.updated`; delete soft + emits deleted if confirmed; no reopen in v1. **Accept:** API/outbox tests. (§5.2, §6.6–6.7, §7) P2-T04, P3-T03.
- **BR-09 — Data provenance:** voucher `source` = ai|manual; notes stored; voucher numbers not assumed chronological; agents/suppliers normalized by identity (agent name+phone, supplier name). **Accept:** schema/API tests. (§1.4, §5.2) P2-T01/T04.

### 3.2 Functional Requirements (FR)

| ID | Requirement / Acceptance | Tasks |
|---|---|---|
| FR-01 | AI scan: upload photo → validate/store → extract → draft voucher linked image + extraction_runs; 201 draft with warnings; errors map per §7 with `details.imageId` for manual fallback. | P3-T01/T02/T03 |
| FR-02 | Manual entry: always available; create draft with/without optional already-uploaded image; works with AI disabled; same validation/recompute. | P2-T03/T04, P4-T05 |
| FR-03 | Voucher list: status tabs all/draft/confirmed (default all), from/to dates, agentId, supplierId, q/search (voucher no, notes, agent/supplier names), pagination; lookup endpoints agents/suppliers (R-01); sorted date desc. | P2-T04, P4-T06 |
| FR-04 | Voucher detail/update/delete/confirm endpoints; atomic child replacement; audit; idempotency keys on create/confirm/scan; soft delete. | P2-T04, P3-T03 |
| FR-05 | Summary: confirmed-only default, optional includeDrafts; voucherCount, totalQty, gross, deductions, grand total, computed net, rounding delta, deductions by label, daily/monthly series within filters. | P2-T04, P4-T04 |
| FR-06 | Settings GET/PATCH for timezone, currency, roundingTolerancePaise; validated; audit (where implemented per plan). | P1-T05/T09, P2-T02, P4-T06 |
| FR-07 | Auth: optional single-owner PIN; constant-time verify, HMAC HttpOnly SameSite=Lax cookie 30d, `SESSION_SECRET` required ≥32 when PIN set; login/logout/me; API guard; rate limit login. | P1-T06/T09, P4-T03 |
| FR-08 | Core HTTP: health/ready, modules discovery with enabled metadata, settings, error envelope, request id; mounted module routers; disabled module routes unmounted → 404 NOT_FOUND + hidden nav. | P1-T08/T09, P2-T04, P4-T02 |
| FR-09 | Images: multipart upload validate magic bytes/type/dimensions/max size; sha dedupe; metadata; content served through authorized API route with caching header; upload size limit. | P2-T03/T04, P4-T05 |
| FR-10 | Extraction pipeline: Gemini provider behind `ReceiptExtractor`; fake/disabled modes; prompt/schema version `vouchers-extract-v1`; normalizer; retries on transient (max API attempts, timeout, backoff); concurrency semaphore; every attempt recorded in extraction_runs; scan rate limit; error mapping. | P3-T01/T02/T03 |
| FR-11 | Frontend shell: mobile-first 360–430px, bottom nav from enabled modules, Dashboard/Capture/Settings routes, error boundary, toasts, PWA manifest + static-shell SW (no API cache), offline banner disables mutations. | P4-T01/T02/T03 |
| FR-12 | Auth gate renders PIN screen when required; 401 triggers gate; logout; no auth mode skips gate. | P4-T03/T06 |
| FR-13 | Dashboard: range Today/This month/Custom dates; KPIs vouchers/qty/gross/deductions/grand; deductions breakdown; daily/monthly; draft count notice/link; loading/error/empty states. | P4-T04 |
| FR-14 | Capture: Scan with AI / Manual toggle; camera/gallery pick; preview; client resize ≤2048 JPEG 0.85; upload+extract progress/errors; scan failure offers Retry and manual-with-photo; AI disabled defaults manual. | P4-T05 |
| FR-15 | Review/edit: header/items/deductions/grand total; add/remove rows; live totals/delta vs tolerance; warnings banner; image viewer; Save draft / Confirm & Save; duplicate inline errors; unsaved guard; offline/pending disable. | P4-T05 |
| FR-16 | List/detail UI: tabs/search/date + agent/supplier filters (R-01 lookups)/load more; detail items/deductions/totals/warnings/image/edit/delete confirm; timestamps/status. | P4-T06 |
| FR-17 | Settings UI: load/update settings with validation/toast; module info; logout when PIN active. | P4-T06 |
| FR-18 | Supplier module v0.1.0.0 (internal): suppliers list (All/Active/No receipts, letter groups, monograms, net income), supplier dashboard (income-first net income, avg per voucher, income-per-voucher chart), editable profile/details, insights (monthly income + income per voucher with year/month labels, hover/tap values, brush/zoom, auto daily/monthly), voucher-detail supplier link when enabled. | P16-T01 |
| FR-19 | Supplier overview/insights APIs: overview confirmed/draft counts, net income, last receipt; insights KPIs, monthly/daily, deductions, agents, confidence, first/last; 404 unknown supplier, 400 invalid range, includeDrafts-consistent average. | P16-T01 |

### 3.3 Interfaces & API (IR)

- **IR-01 — Envelopes:** success `{data, meta?}`; list meta page/limit/total/totalPages; error `{error{code,message,details?,requestId}}`; `x-request-id` header; decimal strings; dates ISO. (§4.7) P1-T09, P2-T04.
- **IR-02 — Endpoints:** core health/ready/modules/auth/settings + vouchers scan/create/list/summary/get/patch/confirm/delete + lookup agents/suppliers (R-01) + images upload/content. Route ordering static before `/:id`. (§7) P1-T09, P2-T04, P3-T03.
- **IR-03 — Input validation:** zod strict schemas on writes/queries; unknown body fields rejected; malformed JSON mapped 400; multipart missing/invalid mapped 400 INVALID_IMAGE. (§4.3, §4.7) P1-T09, P2-T04, P3-T03.
- **IR-04 — Idempotency:** optional `Idempotency-Key` on create/confirm/scan; scope+request hash stored; replay returns stored response; mismatched hash 409 IDEMPOTENCY_CONFLICT. (§4.3, §7) P1-T05, P2-T04, P3-T03.
- **IR-05 — Events/outbox:** emit voucher confirmed/updated/deleted; transactional outbox, idempotent handler deliveries, retry/backoff/failed state; module registers handlers by `moduleId:handlerId`. (§4.3) P1-T07, P2-T04.
- **IR-06 — Module contracts:** manifest id/name/version/kernelVersion/dependsOn/ui/events; runtime mounts non-empty unique prefixes; kernel validates semver + deps + module_state; frontend consumes enabled module metadata + static registry. (§4.4–4.6) P1-T08/T09, P2-T04, P4-T02.
- **IR-07 — Supplier module endpoints:** `GET /vouchers/suppliers/overview`, `GET /vouchers/suppliers/:id/insights`, `GET/PATCH /suppliers/profiles[/:supplierId]`; manifest id `suppliers`, version `0.1.0`, `dependsOn: ['vouchers']`, mount prefix `suppliers`; static routes before `/:id`. P16-T01.

### 3.4 Data (DR)

- **DR-01 — Core data:** tables `core.schema_migrations/settings/module_state/domain_events/event_deliveries/audit_log/idempotency_keys` with indexes/constraints per §5.1. **Accept:** migration test verifies tables; service tests. P1-T04/T05/T07.
- **DR-02 — Vouchers data:** schema `mod_vouchers`, tables agents/suppliers/images/vouchers/voucher_items/voucher_deductions/extraction_runs with enums, checks, partial unique active voucher, indexes, soft delete fields per §5.2. **Accept:** migration + API tests. P2-T01/T04, P3-T03.
- **DR-03 — Migrations:** raw SQL per module (`packages/core/migrations/0001_core.sql`, `modules/<id>/migrations/m_<id>_NNNN_*.sql`), lexicographic, single tx per run advisory lock, checksum guard fails boot on changed applied file. **Accept:** migration checksum test. (§5.6) P1-T04.
- **DR-04 — Settings/module state/idempotency/outbox/audit:** persisted semantics as §5.1, defaults from config, JSONB values, request ids recorded where applicable. **Accept:** kernel service tests. P1-T05/T07.
- **DR-05 — File storage:** storage interface local volume `UPLOAD_DIR`; UUID keys; extension allowlist; traversal blocked; image bytes only via authorized API route; temp probe for readyz. **Accept:** storage tests + API tests. (§4.3, §9) P1-T05, P2-T03/T04.
- **DR-06 — Supplier profile data:** `mod_suppliers.supplier_profiles` (`supplier_id` uuid PK, phone/address/notes, tags text[], timestamps); no cross-schema FK; supplier backend owns only this schema. **Accept:** migration + profile API tests. P16-T01.

### 3.5 Reliability & Operations (NR)

- **NR-01 — Boot/shutdown:** config fail-fast → DB retry (10×2s) → migrations fail-fast → module validation → listen; graceful SIGTERM/SIGINT stops accepting, outbox stop, onShutdown hooks, pool close; unhandled errors logged + restart policy. P1-T04/T10, P2? (core).
- **NR-02 — Health/readiness:** `/healthz` liveness; `/readyz` DB + storage writable + migrations applied; compose healthchecks (`db`, `api`), nginx root health proxies. P1-T02/T09/T10.
- **NR-03 — Outbox reliability:** pending due polling `FOR UPDATE SKIP LOCKED`, delivery-id dedup, exponential backoff max attempts → failed + error logged, handlers idempotent. P1-T07.
- **NR-04 — Observability:** pino JSON logs, request id propagation, redaction of auth/cookies/keys; audit log for mutations; extraction_runs raw responses; no external APM v1. P1-T04/T05/T09, P3-T03.
- **NR-05 — Backup/restore:** documented portable compose commands for DB dump/restore + uploads archive/restore, tested on Docker host; no in-app scheduler v1. P5-T03.
- **NR-06 — Production packaging:** multi-stage images, API non-root, nginx static/proxy, only `APP_PORT` published, `restart: unless-stopped`, uploads/pgdata volumes; graceful data preservation across rebuilds. P1-T02/T10, P5-T04.

### 3.6 Security & Privacy (SR)

- **SR-01 — Network posture:** LAN-first; only web port published; no public exposure without external TLS + PIN documented; rate limits on scan and auth; CORS unnecessary same-origin. P1-T02/T09, P5-T03.
- **SR-02 — Auth hardening:** PIN scrypt constant-time compare, HMAC-signed HttpOnly cookie, `SESSION_SECRET` enforcement, logout clears cookie, optional auth disabled mode logged. P1-T06/T09, P4-T03.
- **SR-03 — Secrets:** all secrets env-only; `.env` gitignored; `.env.example` blank secrets; never in logs/reports/state/commits/prompts. P1-T01/T02, all.
- **SR-04 — Input/transport surface:** helmet, JSON 1MB limit, upload max default 10MB, magic-byte + dimension validation, parameterized SQL, path-safe storage keys, route-level rate limiting, trust proxy=1 behind nginx. P1-T02/T09, P2-T03/T04, P3-T03.
- **SR-05 — Container/runtime:** non-root API, no Docker socket mount, pinned major base images, healthchecks; audit trail for create/update/confirm/delete/settings. P1-T02/T05, P5-T04.
- **SR-06 — Privacy:** Gemini image processing disclosed/accepted (AC-06); manual fallback; fixture images internal; no destructive volume ops without human approval. P3-T02/T03, P5-T03.
- **SR-07 — Supplier module isolation:** internal-only in v0.1.0.0 (no supplier portal/login); supplier backend never reads vouchers tables; supplier frontend consumes vouchers HTTP contracts; insights queries are supplier-scoped; no cross-supplier leakage. P16-T01.

### 3.7 Portability & Configuration (PR)

- **PR-01 — Host contract:** Docker Engine/Desktop + Compose v2.24+ + git only; no host Node/npm/Postgres/browsers/Make. All core commands via `docker compose` from repo root. P1-T01/T02.
- **PR-02 — Multi-arch images:** official `node:20-alpine`, `postgres:16-alpine`, `nginx:alpine`, Playwright image documented caveat on ARM64; no `platform:` pin; no host bind mounts in prod. P1-T02, P5-T02.
- **PR-03 — Env-only config:** `.env.example` contract covering ports/DB/PIN/AI/modules/tolerance/timezone/upload limits; defaults safe; env validation messages. P1-T02/T04, P5-T03.
- **PR-04 — Cross-OS hygiene:** LF via `.gitattributes`, UTF-8, `.editorconfig`, repo-relative paths, no PowerShell/Make requirement in core workflow, helper scripts run in Node container and write files via fs (no shell redirection). P1-T01, Phase 0 tools.
- **PR-05 — Optional editor integration:** `.devcontainer/devcontainer.json`; not required for execution. P1-T02.
- **PR-06 — Reproducible builds:** committed lockfile, `npm ci`, base major tags, migration checksums. P1-T01/T02/T11.
- **PR-07 — Deployment matrix:** laptop Docker Desktop (WSL2), Linux VPS/mini-PC behind external TLS proxy, ARM64 caveat, hosted DB via `DATABASE_URL` interface; K8s out of scope v1. P5-T03/T04.
- **PR-08 — Supplier module enablement:** deployment docs use `ENABLED_MODULES=vouchers,suppliers`; disabling `suppliers` hides its nav/routes and preserves `mod_suppliers` data. P16-T01.

### 3.8 Quality & Testing (QR)

- **QR-01 — Unit tests:** shared money/dates, config, pure domain calculations/warnings, prompt/normalizer/error mapping, auth, image sniff, UI components. P1-T03/T04/T06/T09, P2-T02/T03, P3-T01/T02, P4-T01..T06.
- **QR-02 — Integration tests:** real Postgres test-db profile; kernel migrations/services/outbox/idempotency/auth/http; vouchers APIs, images, duplicates, summary, extraction with fake provider; module enable/disable. P1-T04..T10, P2-T04, P3-T03.
- **QR-03 — Fixture contracts:** 7 real receipts expected JSON + domain totals/deltas/warnings; automated contract test green. P5-T01.
- **QR-04 — Frontend tests:** API error mapping, module nav, auth gate, dashboard, form add/remove/recompute/warnings/offline, list/detail/settings. P4-T01..T06.
- **QR-05 — E2E:** Playwright container mobile 390×844, fake AI compose profile: dashboard→scan→review→confirm→list→detail→manual→duplicate; CI runs. P5-T02/T04.
- **QR-06 — CI/static:** ESLint (incl. module import boundary), Prettier check, TypeScript strict typecheck, builds, tests, E2E, docker builds; thin workflow using container commands only. P1-T10/T11, P4-T07, P5-T04.
- **QR-07 — Review gate:** every task TDD, packet verification commands exit 0, no skipped tests, fresh implementer + fresh reviewer verdicts (spec + quality), fixes re-reviewed, final whole-branch review. P1-T11, all via PROTOCOL.md.
- **QR-08 — Supplier module tests:** backend profile/overview/insights (404/400, includeDrafts average, two-supplier isolation); web list/dashboard/details/insights/charts; 44px chart targets; accessible hidden data tables; invalid-range recovery. P16-T01.

### 3.9 Extensibility (ER)

- **ER-01 — Kernel/module contract:** module registry validation (duplicate ids/prefixes, unknown, kernel semver, dependsOn, DB state disable), versioned kernel API, UI metadata; adding module = folder + registry + rebuild; disabled preserves data. P1-T08/T09, P5-T03.
- **ER-02 — Event-driven integration:** transactional outbox + declared events allow future modules (ledger/expenses/etc.) without cross-module imports; no cross-module table access; module isolation enforced by package deps + ESLint. P1-T07/T08, P5-T03.
- **ER-03 — Deferred features documented (not built v1):** voucher_templates, export, payments, ledger, multi-user RBAC, offline queue, other ERP modules; extension points recorded. P5-T03/T04.
- **ER-04 — Thin supplier module example:** supplier module demonstrates a thin module consuming another module's HTTP contracts without cross-module table access; supplier portal/read-model deferred. P16-T01.

## 4. Traceability Summary (Task → Requirements)

| Tasks | Requirements |
|---|---|
| P1-T01 | PR-01, PR-03/04/06, SR-03 |
| P1-T02 | NR-02/06, SR-01/03/04/05, PR-01/02/03/04/05/06, BR-? |
| P1-T03 | BR-02/06, IR-01, QR-01 |
| P1-T04 | NR-01/02/04, DR-01/03, PR-03/06, QR-01/02, BR-06 |
| P1-T05 | FR-06, DR-04/05, SR-05, NR-04, QR-02 |
| P1-T06 | FR-07, SR-02, QR-01/02 |
| P1-T07 | IR-05, NR-03/04, DR-04, ER-02, QR-01/02 |
| P1-T08 | FR-08, IR-06, ER-01/02, QR-01/02 |
| P1-T09 | FR-06/07/08, IR-01/02/03/04, NR-02/04, SR-01/02/04, QR-01/02 |
| P1-T10 | NR-01/06, FR-08, QR-02/06, PR-01 |
| P1-T11 | QR-06/07, PR-06, NR-06 |
| P2-T01 | BR-06/09, DR-02, QR-02 |
| P2-T02 | BR-01..06, IR-01/03, QR-01, FR-06 |
| P2-T03 | FR-09, SR-04, DR-05, QR-01 |
| P2-T04 | BR-03/04/05/07/08/09, FR-02/03/04/05, IR-01..05, DR-02/05, NR-04, QR-02, R-01 |
| P3-T01 | BR-01/04/05, FR-01/10, IR-05, QR-01 |
| P3-T02 | FR-10, SR-06, R-02, QR-01/07 |
| P3-T03 | FR-01/10, BR-08, DR-02, IR-02/04, NR-04, SR-04/06, QR-02, R-02 |
| P4-T01 | FR-11, QR-01/04 |
| P4-T02 | FR-08/11, IR-06, QR-01/04 |
| P4-T03 | FR-07/11/12, SR-02, QR-04 |
| P4-T04 | FR-05/13, QR-04 |
| P4-T05 | BR-06, FR-02/09/14/15, QR-04, R-03 |
| P4-T06 | FR-03/06/12/16/17, QR-04, R-01 |
| P4-T07 | QR-06, PR-06 |
| P5-T01 | BR-01..05, QR-03 |
| P5-T02 | QR-05, PR-02 |
| P5-T03 | NR-05, PR-02/07, SR-01/06, ER-01/02/03, AC-02 |
| P5-T04 | NR-06, QR-05/06/07, PR-07, ER-03, release acceptance |
| P16-T01 | FR-18/19, IR-07, DR-06, QR-08, SR-07, PR-08, ER-04 |

## 5. Pre-Build Gates

- **G1 — Baseline docs:** this file + spec §16 + decisions D-005..D-010 + plan errata + regenerated P1-T02 packet committed on `main`, fast-forwarded to `build/v1`.
- **G2 — Execution host preflight:** Docker Compose v2.24+ (`docker compose version`), git, outbound registry access; before P3: Gemini API key + outbound Google API access; writable volumes/disk; no requirement for host Node/Python/Postgres/browsers.
- **G3 — Tooling validation on host:** container tools run `validate-state.mjs` (OK 29 pending) and review helper availability; regenerated P1-T02 packet line count ≤400.
- **G4 — Dispatch ready:** fresh implementer receives only `AGENTS.md` + `docs/execution/tasks/P1-T01.md` + report path + `build/v1`; controller records base commit before dispatch.

## 6. Task Acceptance / Evidence Rules

- Task done only per PROTOCOL.md: report + review pass + journal + state update + execution-doc commit.
- Evidence = commands run via Docker Compose, exit code 0, concise test counts, commit hashes.
- Any requirement change: D-entry + spec addendum + plan/packet erratum before implementation; user confirmation for normative changes.

## 7. Change Control

1. New/changed requirement → `decisions.md` entry with rationale + impact.
2. If normative: update spec addendum and this registry; update affected plan tasks and regenerate affected packets.
3. Implement per updated packet; review verifies requirement IDs.
4. Requirement IDs are stable; never reuse/renumber. Deprecation marks requirement `Superseded by <ID>`.
