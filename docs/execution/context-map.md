# Context Map — Ownership & Interfaces

Reference index for controllers and implementers. Source plans/spec are normative for full details; update this map only when completed tasks produce/change interfaces (recorded by controller in completion commit).

- Requirements baseline: `docs/execution/REQUIREMENTS.md` (IDs BR/FR/IR/DR/NR/SR/PR/QR/ER, confirmed assumptions AC, resolutions R, gates G).
- Execution protocol: `docs/execution/PROTOCOL.md`; canonical state: `docs/execution/state.json`; decisions/errata: `docs/execution/decisions.md` (D-005..D-011 pre-build resolutions).
- Devbox runtime adapter (D-011): Plan 1 runs in the labpc devbox-agent sandbox (Node 24/npm/git baked in, `podman-remote` → host rootless podman, no `docker`/`docker compose`, shared `app-postgres:5432` on `labpc-net`, `$DATABASE_URL`→`app_dev`, project at `/projects/farmer-erp`). Docker deliverables are still authored exactly as plans require; verification commands are adapted per D-011 (npm/node directly; `farmer_test` DB for tests; `podman-remote build` for container proofs). Unexecuted Compose checks are recorded as explicit concerns.

## Plans
- P1 Foundation & Kernel: `docs/superpowers/plans/2026-12-22-01-foundation-kernel.md`
- P2 Vouchers Domain & API: `docs/superpowers/plans/2026-12-22-02-vouchers-domain-api.md`
- P3 AI Extraction: `docs/superpowers/plans/2026-12-22-03-ai-extraction.md`
- P4 Frontend PWA: `docs/superpowers/plans/2026-12-22-04-frontend-pwa.md`
- P5 Hardening & Release: `docs/superpowers/plans/2026-12-22-05-hardening-release.md`
- P6 Unified Single/Bulk Receipt Scan (v1.0.1.0): `docs/superpowers/plans/2026-12-26-06-bulk-receipt-scan.md`
- P7 Draft List Approve/Reject (v1.0.2.0): `docs/superpowers/plans/2026-12-26-07-draft-list-actions.md`
- P8 Review Supplier Emphasis + Receipt Hover (v1.0.2.2): `docs/superpowers/plans/2026-12-26-08-review-supplier-hover.md`
- P9 App-wide UI/UX Polish (v1.0.2.3): `docs/superpowers/plans/2026-12-26-09-ui-polish.md`
- P10 Vouchers UX Refresh: `docs/superpowers/plans/2026-12-26-10-vouchers-ux-refresh.md`
- P11 Supplier Uniqueness & Ledger: `docs/superpowers/plans/2026-12-26-11-supplier-uniqueness-ledger.md`
- P12 Reviewer Workspace: `docs/superpowers/plans/2026-12-26-12-reviewer-workspace.md`
- P13 Upload Visual Dedupe: `docs/superpowers/plans/2026-12-27-13-upload-visual-dedupe.md`
- P14 Voucher Upload Settings: `docs/superpowers/plans/2026-12-27-14-voucher-upload-settings.md`
- P15 Confidence + Bulk Review: `docs/superpowers/plans/2026-12-27-15-confidence-bulk-review.md`
- P16 Supplier Module v0.1.0.0: `docs/superpowers/plans/2026-12-28-supplier-module-v0.1.0.md`

## Ownership (target architecture)
- `packages/shared` — pure shared types/contracts, money/date utils, error codes (`@farmer/shared`); imports nothing app/module-specific.
- `packages/core` — kernel services: config, logger, errors middleware, DB pool, raw-SQL migration runner, settings, storage, auth, audit, idempotency, outbox events, module registry, HTTP app factory (`@farmer/core`). Never imports modules.
- `packages/ui` — mobile-first design system (`@farmer/ui`); imports shared only.
- `modules/vouchers` — owns Postgres schema `mod_vouchers`, backend routers mounted at `vouchers` and `images`, frontend pages/manifest. Integrates only through kernel ctx and outbox events; no other module imports.
- `modules/suppliers` — thin module (semver `0.1.0`, `dependsOn: ['vouchers']`) owning `mod_suppliers.supplier_profiles`, backend prefix `suppliers`, supplier pages/nav. Never reads vouchers tables; supplier frontend consumes vouchers HTTP contracts.
- `apps/api` — Express bootstrap, config wiring, static module manifest registry.
- `apps/web` — React/Vite PWA shell, API client, module frontend registry, feature pages.
- `fixtures/receipts` + `fixtures/expected` — 7 real receipt photos + expected normalized JSON/domain totals.
- `docs/execution` — execution state/protocol/packets/reports/reviews/journal; not application runtime.

## Dependency Rule
`packages/shared` ← `packages/core` / `packages/ui` ← modules ← apps. Modules never import other modules. Enforced by package deps + eslint no-restricted-imports.

## Interfaces Index (expected from plans; confirm/update at task completion)

### @farmer/shared (P1-T03)
`KERNEL_API_VERSION`, `ERROR_STATUS`, `ErrorCode`, `AppError(code,message?,details?)`, `roundMoney`, `multiplyMoney`, `subtractMoney`, `sumMoney`, `moneyDelta`, `withinTolerance`, `normalizeDecimalString`, `parseDdMmYyyy`, `formatIsoDate`, `isValidIsoDate`. Contracts for vouchers/ui/frontend module types added in P2/P4.

### @farmer/core (P1-T04..T09)
`loadConfig(env): AppConfig`, `createLogger(level)`, `createDb(url,logger): Promise<Db>`, `runMigrations(db,{root,moduleIds,logger})`, `createSettingsService(db,config)`, `createLocalStorage(dir)`, `createAuditService(db)`, `createIdempotencyService(db)` + `stableRequestHash`, `createAuthService({pin,sessionSecret})`, `createEventBusService({db,logger})`, `loadModules({manifests,enabledIds,ctx,stateLookup?})`, `createApp(deps)`, `requestMeta(res)`, types `KernelContext`, `Db`, `DbClient`, `AppConfig`, `ModuleManifest`, `ModuleRuntime`, `Logger`.

### modules/vouchers backend (P2, P3)
Contracts at `modules/vouchers/contracts.ts`; domain `calculateVoucher`; service `createVouchersService(ctx, opts)` (`storeImage`, `getImageContent`, `createManual`, `createDraftFromScan`, `getDetail`, `list`, `listAgents`, `listSuppliers`, `update`, `confirm`, `remove`, `summary`); routers `createVouchersRouter(ctx, service, scan?)`, `createImagesRouter(ctx, service)`; manifest `createVouchersModule(opts?: { extractor? })`; extraction provider interface `ReceiptExtractor` + `normalizeExtraction` + `PROMPT_VERSION='vouchers-extract-v1'`; events `vouchers.voucher.confirmed|updated|deleted`. Lookup endpoints `GET /api/v1/vouchers/agents|suppliers` (D-005) precede `/:id`.

### modules/vouchers frontend (P4)
`vouchersFrontend: FrontendModule` with routes/nav/widgets; API functions for vouchers/images/settings.

### modules/suppliers (P16)
`createSuppliersModule(): ModuleManifest` (id `suppliers`, version `0.1.0`, `dependsOn: ['vouchers']`, mount prefix `suppliers`); `GET/PATCH /api/v1/suppliers/profiles[/:supplierId]`; `SupplierProfileDto`, `SupplierOverviewDto`, `SupplierInsightsDto`; `suppliersFrontend` routes `/suppliers`, `/suppliers/:id`, `/suppliers/:id/details`, `/suppliers/:id/insights`, nav order 30. Vouchers adds `GET /vouchers/suppliers/overview` and `GET /vouchers/suppliers/:id/insights`.

### @farmer/ui supplier additions (P16)
`SearchInput`; `Sparkline`, `BarChart` (group role, hover/tap selection, 44px dense bars), `Donut`; feature-local `TimeSeriesChart` + `RangeBrush` (date brush, zoom in/out/reset, auto daily/monthly).

### Node/Package Names
Workspaces: `@farmer/shared`, `@farmer/core`, `@farmer/ui`, `@farmer/api`, `@farmer/web`, `@farmer/module-vouchers` (exports `./backend`, `./frontend`).

## Completed Interface Deltas
(Append here on task completion only when interfaces differ from plans; link journal/decision.)
- Pre-build (2026-12-22, D-005/R-01): vouchers module adds `GET /agents` and `GET /suppliers` lookup endpoints + `VoucherAgentOption`/`VoucherSupplierOption` contracts (Plan 2 Task 4 amended; Plan 4 Task 6 consumes).
- Pre-build (2026-12-22): requirements baseline added — `docs/execution/REQUIREMENTS.md`; P1-T02 dev ports use `!override` (D-008); P3 live smoke gate (D-006); P4 packet-depth gate (D-007).
- Plan 5 (2026-12-26): `fixtures/receipts/` + `fixtures/expected/` + `modules/vouchers/test/fixture-contracts.test.ts`; E2E compose profile (`e2e-api`/`e2e-web`/`e2e`) + `apps/web/e2e` + Playwright config; `docs/operations/{backup-restore,deployment-adaptation,module-authoring}.md`; `apps/web` `idempotencyKey` insecure-context fallback (D-041), voucher cache invalidation on edit/confirm (D-042), Vite `allowedHosts` for E2E (D-040). No runtime API contract change.
- Post-release (2026-12-26, D-043..D-048): testbox single-port packaging — `Dockerfile.testbox` + `apps/api/src/server-single-port.ts` (builds kernel ctx/migrations, serves web SPA from `WEB_DIST_DIR` + `/api/*`, `/healthz` = DB+storage readiness, listens `0.0.0.0:${PORT:-3000}`, non-root) with optional `BUILD_ENTRY`/`BUILD_OUTFILE` in `apps/api/build.mjs`; v1 prod compose/Dockerfiles/server.ts unchanged. Vouchers list DTO adds `deductionsTotal`. Dashboard: ranges `Today/This month/Custom/All time` (voucher-date filters, default Today), dedicated Scan button, high-level sortable/searchable table (replaces deductions/daily/monthly), no Voucher ID column. Testbox AI = real Gemini `gemini-3.5-flash-lite` (config in gitignored `testbox/app.env`). Ops workflow: `docs/operations/testbox-deploy.md`; evidence: `journal/post-release-sanity.md`.
- New-machine reproduction (2026-12-26): `docs/operations/new-machine-setup.md` — clone `labpc` (`setup-laptop.sh` → app-postgres/labpc-net/devbox-registry/devbox-agent) + `farmer-erp` into PROJECTS_DIR; copy gitignored `devbox/.env`, `testbox/.env`, `testbox/app.env` out-of-band; dev loop via host Node in devbox (D-011); testbox image per `testbox-deploy.md`; production uses Docker separately.
- v1.0.1.0 (2026-12-26, D-049..D-051): unified single/bulk scan on `/capture`; no new endpoint/table. Backend: `AppConfig.scanRateLimitPerMin` + `SCAN_RATE_LIMIT_PER_MIN` (default 120) on `POST /api/v1/vouchers/scan`; `storeImage` handles `23505` dedupe race; scan-path `DUPLICATE_IMAGE` carries `existingVoucherId`. Frontend: `@farmer/ui` `Progress`; `apps/web/src/features/vouchers/{bulkConfig.ts,bulkQueue.ts,ScanQueue.tsx}`; `scanImage(blob, filename, key?, signal?)`; `BULK_MAX_ITEMS=25`, `BULK_CONCURRENCY=2`; product version `VERSION`/`CHANGELOG.md` = 1.0.1.0. Spec addendum: `docs/superpowers/specs/2026-12-26-bulk-receipt-scan-addendum.md`.

- v1.0.2.0 (2026-12-26, D-053): Vouchers list draft cards add Approve (confirm), Reject (confirm + soft delete), and Review (edit); no API/DB change. Spec addendum: `docs/superpowers/specs/2026-12-26-draft-list-actions-addendum.md`.
- v1.0.2.5 (2026-12-26, D-058): removed `UNLABELED_DEDUCTION` from `WarningCode`/`calculateVoucher`/review form; empty labels render `Unlabeled`. `@farmer/ui` adds type-scale/elevation tokens and `PageHeader`, `Section`, `SegmentedControl`, `StatusChip`, `Money`, `StatRow`, `ListRow`, `ActionBar`; voucher list/detail/review redesigned. No schema/security change. Addendum: `docs/superpowers/specs/2026-12-26-unlabeled-deductions-ui-addendum.md`.
- v1.0.2.6 (2026-12-26, D-059): active voucher unique **`(supplier_id, voucher_no, voucher_date)`** (migration `m_vouchers_0002_supplier_unique.sql`); `POSSIBLE_DUPLICATE_VOUCHER` removed. `Section` gains `flat`; voucher detail/review use a flat ledger with a compact totals grid; deductions show `−amount`. Deployed testbox `v1.0.2.6-b0ab1d3`; existing vouchers show no stale warnings. Visual duplicate verification later upgraded to dHash256 + GIN bands (D-068, recorded under 1.0.2.6). Addendum: `docs/superpowers/specs/2026-12-26-supplier-uniqueness-ledger-addendum.md`.
- v1.0.2.7 (2026-12-26, D-060): `Field`/grids use `min-width:0` (no overlap); `ImagePreview` accepts thumb `width/height`; `SegmentedControl.disabled`. Review/Edit gets a persistent receipt aside (wide) or prominent top card (phones). Dashboard range is a segmented control with flat summary grid + flat draft row; Settings/Capture flat. Deployed testbox `v1.0.2.7-c82280f`. Addendum: `docs/superpowers/specs/2026-12-26-reviewer-workspace-addendum.md`.
- v1.0.2.8 (2026-12-27, D-061): Dashboard and Vouchers free-text search unified on supplier name, voucher number, and date (`DD/MM/YYYY` or `YYYY-MM-DD`), with a 2-character minimum and no-match guidance. Dashboard Summary derives from filtered rows; Vouchers `GET /vouchers?q` now matches date and no longer matches agent/notes text. `apps/web/src/lib/search.ts` adds `MIN_SEARCH_LENGTH`. Deployed testbox `v1.0.2.8-30197c0`; tagged `v1.0.2.8` and merged to `main` (`64192e0`, local pending human push). No schema/security change.
- v1.0.1.1 (retroactive, 2026-12-27, D-062): global `searchEnabled` setting default on; Settings → Preferences `Switch`; Dashboard/Vouchers hide search and `GET /vouchers?q=` ignores `q` when disabled. `VERSION` remains 1.0.2.8; no tag. Addendum: `docs/superpowers/specs/2026-12-27-search-toggle-addendum.md`.
- v1.0.3.0 (2026-12-27, D-063): server-computed `dhash64-v1` image hash + 16-bit bands (`m_vouchers_0003_image_phash`); exact SHA fast path, visual block ≤6 / possible 7–10 with `allowPossibleDuplicate` override / allow above 10; duplicate details include voucher summary; backfill `node dist/reindex-phash.js`; UI Open voucher / Scan anyway. `VERSION` 1.0.3.0. Addendum: `docs/superpowers/specs/2026-12-27-upload-visual-dedupe-addendum.md`.
- v1.0.1.2 (retroactive, 2026-12-27, D-064): core `voucherMaxUploadItems` (1–100, default 25) applied by Capture; ERP Application Settings with General/Vouchers/Modules/System, compact sidebar/segmented nav, per-section saves; `@farmer/ui` `SettingRow`. `VERSION` 1.0.3.0; no tag.
- v1.0.2.9 (retroactive, 2026-12-27, D-065/D-066): `vouchers.extraction_confidence` + `field_confidence` from calibrated `dhash`-independent AI scores (uncertain ≤0.4, derived total ≤0.6); detail `confidence`, list `extractionConfidence`, review/detail panel + list badge; `POST /vouchers/bulk-actions` for filtered drafts (approve/reject, 200 cap, partial failures, soft-delete reject) with Drafts-tab Approve all/Reject all. `VERSION` 1.0.3.0; no tag.
- v1.0.2.10 (retroactive, 2026-12-27, D-067): Dashboard confirmed list paginates server-side (default 25, page size 1–100, Prev/Next, page count); search is server-side; `GET /vouchers/summary?q=` supports range-wide filtered summary; deduction breakdown uses the same filter. `VERSION` 1.0.3.0; no tag.
- v0.1.0.0 supplier module (2026-12-28, D-076/D-077): `modules/suppliers` (profile schema + pages/nav), vouchers supplier overview/insights endpoints, `@farmer/ui` SearchInput/Sparkline/BarChart/Donut, feature-local TimeSeriesChart/RangeBrush; ledger-aligned list, income-first dashboard, interactive charts (year/month labels, hover/tap values, brush/zoom, auto daily/monthly); no vouchers schema change; product VERSION/tags unchanged. Reviewed P16-T01 (`8ef3174`).
