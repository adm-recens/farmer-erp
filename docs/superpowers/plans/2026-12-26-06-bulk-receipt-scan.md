# Plan 6 — Unified Single/Bulk Receipt Scan (v1.0.1.0)

- Date: 2026-12-26
- Branch: `build/v1`
- Iteration: **v1.0.1.0**
- Spec addendum: `docs/superpowers/specs/2026-12-26-bulk-receipt-scan-addendum.md`
- Requirements: FR-01, FR-09, FR-10, FR-14, BR-07, BR-08, IR-01, IR-04, SR-01, SR-04, PR-03, QR-04, QR-05, QR-06

## Global Constraints

- **No new endpoint/table/migration/worker.** Reuse `POST /api/v1/vouchers/scan`; client drives up to `BULK_CONCURRENCY = 2` concurrent scans.
- **Limits:** `BULK_MAX_ITEMS = 25`, `BULK_MAX_FILE_BYTES = 10 * 1024 * 1024`, accept JPEG/PNG/WebP.
- **Drafts only:** successful scans create drafts; no auto-confirm.
- **Adaptive single:** one receipt success navigates to `/vouchers/:id/edit?created=1`; 2+ stays on `/capture` with results.
- **Rate limit:** `SCAN_RATE_LIMIT_PER_MIN` env (default 120) on the scan route; `RATE_LIMITED` (429) error envelope.
- **Idempotency:** one stable key per queued item; retries reuse it.
- **Duplicate race:** concurrent identical images must never 500; return existing/`DUPLICATE_IMAGE` with `existingVoucherId`.
- **Security:** existing PIN/auth gate; server magic-byte/dimension/size validation authoritative; client resize is UX only; no filenames/image bytes in logs; no secrets in docs/prompts/commits.
- **D-011 devbox adapter:** run tools/tests with host Node/npm in the devbox; use `farmer_test` DB via `TEST_DATABASE_URL` derived from `$DATABASE_URL` (never print credentials); use `podman-remote` for container proofs; leave Compose/Dockerfile deliverables unchanged; record unexecuted Compose checks as concerns.
- **TDD:** failing test first, minimal implementation, then lint/typecheck/build per task.
- **Commits:** conventional, ending `[P6-Txx]`. Execution-doc commits `docs(exec): complete P6-Txx`. No push/merge until the human-approved final gate.
- **File ownership:** implementer edits only files named in the task + `docs/execution/tasks/P6-Txx.report.md`; controller updates `state.json`, `journal/`, `reviews/`, `decisions.md`, `context-map.md`, `backlog.md`.

### Interfaces (produced/changed)

- `@farmer/core`: `AppConfig.scanRateLimitPerMin: number`; env `SCAN_RATE_LIMIT_PER_MIN`.
- `@farmer/ui`: `Progress({ value, max, label? })`.
- `@farmer/web`:
  - `bulkConfig.ts`: `BULK_MAX_ITEMS`, `BULK_CONCURRENCY`, `BULK_MAX_FILE_BYTES`, `BULK_ACCEPT`.
  - `bulkQueue.ts`: `mapWithConcurrency`, `classifySelection`, `fileFingerprint`, status/item types.
  - `ScanQueue` component + `scanImage(blob, filename, key?, signal?)`.

---

### Task 1: Backend hardening for concurrent receipts

**Files**
- `packages/core/src/config.ts`
- `packages/core/test/config.test.ts`
- `modules/vouchers/package.json`
- `modules/vouchers/backend/routes.ts`
- `modules/vouchers/backend/service.ts`
- `modules/vouchers/test/bulk.test.ts` (new)
- `.env.example`
- `docker-compose.yml`
- `docs/operations/deployment-adaptation.md`

**Requirements**
1. Add `SCAN_RATE_LIMIT_PER_MIN` to the env schema (integer, min 1, default **120**) and `AppConfig.scanRateLimitPerMin`; return it from `loadConfig`. Add `.env.example` entry and compose passthrough `SCAN_RATE_LIMIT_PER_MIN: ${SCAN_RATE_LIMIT_PER_MIN:-120}`. Mention it in deployment docs.
2. Declare `express-rate-limit` (`^7.5.0`) in `modules/vouchers/package.json` dependencies.
3. In `createVouchersRouter`, create a scan limiter from `ctx.config.scanRateLimitPerMin` (`windowMs: 60_000`, standard headers) with a custom handler that calls `next(new AppError('RATE_LIMITED', 'Too many scan requests; retry shortly'))`. Apply it to `router.post('/scan', ...)` only; keep multer/behavior unchanged.
4. In `service.storeImage`, catch Postgres unique violation (`code === '23505'`) from `insertImage`: re-query `findImageBySha`; if found, delete the just-written storage file (best effort), check `findActiveVoucherByImage`, and either throw `DUPLICATE_IMAGE` with `{ existingVoucherId }` or return the existing image with `created: false`. Never surface a 500 for concurrent identical uploads.
5. In `service.createDraftFromScan`, capture `findActiveVoucherByImage` and include `{ existingVoucherId }` on the `DUPLICATE_IMAGE` error.

**Tests (test-first)**
- `config.test.ts`: default `scanRateLimitPerMin === 120`; override from env.
- `bulk.test.ts`:
  - Build the test app with `SCAN_RATE_LIMIT_PER_MIN: '2'`; two `POST /api/v1/vouchers/scan` requests without a file return 400; the third returns **429** `RATE_LIMITED`.
  - Concurrent identical `service.storeImage(buffer)` calls (5×) all settle; exactly one reports `created: true`; no rejection/500.
  - Scan the same image twice: first 201 draft; second 409 `DUPLICATE_IMAGE` with `details.existingVoucherId === first.id`.
- Existing suites remain green.

**Verification**
- `npm test -- packages/core/test/config.test.ts modules/vouchers/test/bulk.test.ts`
- `npm run lint`
- `npm run typecheck`

---

### Task 2: Progress component + bulk queue primitives

**Files**
- `packages/ui/src/components.tsx`
- `packages/ui/src/tokens.css`
- `packages/ui/test/components.test.tsx`
- `apps/web/src/features/vouchers/bulkConfig.ts` (new)
- `apps/web/src/features/vouchers/bulkQueue.ts` (new)
- `apps/web/src/features/vouchers/bulkQueue.test.ts` (new)

**Requirements**
1. `Progress({ value, max, label })`: clamp to `0..max`, render `role="progressbar"` with `aria-valuemin=0`, `aria-valuemax=max`, `aria-valuenow=clamped`, `aria-label={label}`; 8px track using tokens; fill class `progress-fill`.
2. `tokens.css`: `.progress-fill { transition: width 200ms ease; }` and a `prefers-reduced-motion: reduce` rule disabling the transition.
3. `bulkConfig.ts`: `BULK_MAX_ITEMS = 25`, `BULK_CONCURRENCY = 2`, `BULK_MAX_FILE_BYTES = 10 * 1024 * 1024`, `BULK_ACCEPT = 'image/jpeg,image/png,image/webp'`.
4. `bulkQueue.ts`:
   - `fileFingerprint(file)` → `name:size:lastModified`.
   - `classifySelection(files, existingFingerprints, max)` → `{ accepted, skippedType, skippedSize, skippedDuplicate, truncated }`; accept JPEG/PNG/WebP (or empty MIME with a known extension), reject >10 MB, skip duplicates, keep the first `max`.
   - `mapWithConcurrency(items, limit, worker)` → results in input order, never more than `limit` in flight, no unhandled rejections (worker is expected to catch; utility rejects only if worker rejects).
   - Item status union: `queued | preparing | extracting | succeeded | failed | duplicate`.

**Tests (test-first)**
- `Progress` renders a progressbar with correct aria values and clamps over/under.
- `classifySelection` rejects a text file, a 10 MB+ file, a duplicate fingerprint, and truncates 26→25.
- `mapWithConcurrency` with deferred workers asserts max concurrent === limit, input-order results, and all items processed.

**Verification**
- `npm run test -w @farmer/ui`
- `npm run test -w @farmer/web -- bulkQueue`
- `npm run typecheck`
- `npm run lint`

---

### Task 3: Unified single/bulk scan UI

**Files**
- `apps/web/src/features/vouchers/ScanQueue.tsx` (new)
- `apps/web/src/features/vouchers/CapturePage.tsx`
- `apps/web/src/features/vouchers/api.ts`
- `apps/web/src/features/vouchers/CapturePage.test.tsx`
- `apps/web/src/app/Layout.tsx`
- `apps/web/src/features/dashboard/DashboardPage.tsx`
- `apps/web/src/features/dashboard/DashboardPage.test.tsx` (only if copy asserted)

**Requirements**
1. `ScanQueue` props: `{ online: boolean; onManualFallback(payload: { imageId?: string; blob?: Blob; previewUrl?: string; filename: string }): void }`.
   - Selection: hidden multi-select `input aria-label="Choose receipts" accept={BULK_ACCEPT} multiple`; visible **Take photo** camera input (`capture="environment"`, single, label preserved); desktop drag/drop on the add card.
   - Add files via `classifySelection`; show a Banner for skipped/oversize/duplicate/truncated; keep object URLs and revoke on remove/unmount.
   - Queue rows: 56×72 thumbnail (lazy), filename, size, status text, per-state actions (`Remove`, `Review`, `Retry`, `Enter manually`, `Open voucher`).
   - CTA: `Extract receipt` / `Extract N receipts`; disabled when offline or nothing queued. Sticky bar above safe area.
   - Processing: `mapWithConcurrency(..., BULK_CONCURRENCY, ...)`; per item `prepareImage` → `scanImage(blob, name, idempotencyKey, signal)` with a 90 s `AbortController`; update status/progress.
   - AI disabled: first `AI_DISABLED` stops further dispatches (mark remaining failed with that code); for a single item, call `onManualFallback` with `details.imageId`.
   - Success: invalidate `['draft-count']`, `['vouchers']`, `['dashboard-vouchers']`, `['summary']`; single item → `navigate('/vouchers/:id/edit?created=1')`; multi → results summary.
   - Duplicate: status `duplicate`, message “Already added”, link to `/vouchers/${existingVoucherId}` when present; no retry.
   - Failure: status `failed`, mapped message, **Retry** (same idempotency key) and **Enter manually with this photo**.
   - Offline: pause dispatch with a remaining count and a **Resume** button; no auto-resume.
   - Results summary: counts, **Review N drafts** → `/vouchers?status=draft`, **Retry N**, **Scan more** (reset).
   - Guard: `beforeunload` while running; `useBlocker` (data router) confirm when leaving while running. Tests may use `createMemoryRouter`.
2. `CapturePage`: keep mode toggle; render `<ScanQueue>` in scan mode; manual mode receives `manualImageId`/preview/blob from `onManualFallback` and reuses the existing `VoucherForm` submit path. Disable mode switching while a batch is running/paused.
3. `api.ts`: `scanImage(file, filename = 'receipt.jpg', key = idempotencyKey(), signal?)` sends the key and signal; existing callers unchanged.
4. Copy: `/capture` AppBar title and page H1 **“Scan receipts”**; Dashboard button/empty-state link **“Scan receipts”**. Preserve the visible **“Take photo”** label.
5. Accessibility: progress `role="progressbar"`, `aria-live="polite"` summary, status text (not colour alone), 44px actions, labelled file inputs, results heading focus.

**Tests (test-first; jsdom, mocked `prepareImage`/fetch)**
- Existing single success → navigates to `/vouchers/v1/edit?created=1`.
- Existing single failure → alert text and **Enter manually with this photo**; clicking it opens the manual form.
- Existing AI disabled → manual form.
- Existing progress note includes `/extracting with AI/i`.
- Multi-select 3 files → 3 rows; process → 3 terminal statuses, summary counts.
- Over-limit 26 → 25 rows + truncation banner.
- Duplicate selection → one row + notice.
- `DUPLICATE_IMAGE` response → “Already added” + link to existing voucher.
- Retry re-sends the **same** `Idempotency-Key`.
- Offline → extract disabled and banner shown.

**Verification**
- `npm run test -w @farmer/web`
- `npm run typecheck`
- `npm run lint`
- `npm run build -w @farmer/web`

---

### Task 4: E2E, versioning, docs, full verification

**Files**
- `apps/web/e2e/helpers.ts`
- `apps/web/e2e/flow.spec.ts`
- `apps/web/e2e/bulk.spec.ts` (new)
- `VERSION` (new, `1.0.1.0`)
- `CHANGELOG.md` (new)
- `README.md`
- `docs/execution/*` (controller updates: state, journal, review, context-map, backlog)

**Requirements**
1. Update E2E helpers/flow copy to “Scan receipts” and the new CTA name; keep the single-receipt flow green.
2. Add `bulk.spec.ts`: select 3 fixture images, extract; under fake AI assert exactly **1 draft** + **2 “Already added”**, the results summary, and “Review 1 draft” → `/vouchers?status=draft`; delete the created draft via `page.request.delete` before the serial flow spec so fixture 214 remains creatable.
3. Add `VERSION` and `CHANGELOG.md` (`## [1.0.1.0] — 2026-12-26`) and a README “Versioning” note describing `MAJOR.MINOR.PATCH.BUILD` and the current iteration.
4. Run the full adaptated gate and record evidence: lint, typecheck, root tests, `@farmer/ui`, `@farmer/web`, api/web builds. Attempt E2E via the podman-remote adapter; if the container profile cannot run in the devbox, record the exact blocker without fabricating a pass.
5. Update execution docs and request human approval before deploy/push.

**Verification**
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run test -w @farmer/ui`
- `npm run test -w @farmer/web`
- `npm run build -w @farmer/api`
- `npm run build -w @farmer/web`
- E2E per adapter (record exact result/blocker)

---

## Plan 6 Acceptance Checklist

- [ ] Selecting 1 receipt preserves the v1.0.0.0 success flow (opens edit); 2–25 process as a batch.
- [ ] UI shows per-item status, `completed/total` progress, and a results summary with “Review N drafts”.
- [ ] Invalid type, >10 MB, duplicate selection, and >25 are handled with clear text; first 25 kept.
- [ ] Retries reuse the item idempotency key; duplicates link to the existing voucher when known.
- [ ] Concurrent identical images never 500; scan rate limiting returns `RATE_LIMITED` (429).
- [ ] `SCAN_RATE_LIMIT_PER_MIN` is env-configurable (default 120) and documented.
- [ ] No new endpoint/table/migration/worker; existing auth/validation/privacy posture unchanged.
- [ ] Mobile-first: 44px targets, safe-area sticky CTA, progressbar + live summary, reduced-motion respected.
- [ ] Existing single-scan E2E and all previous tests remain green.
- [ ] `VERSION`/`CHANGELOG`/README updated to v1.0.1.0.
- [ ] Full lint/typecheck/test/build gate green; E2E executed or blocker recorded.
