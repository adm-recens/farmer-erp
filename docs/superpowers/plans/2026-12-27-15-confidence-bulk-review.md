# Plan 15 — Extraction confidence + bulk draft review (v1.0.2.9 retroactive)

- Date: 2026-12-27
- Branch: `build/v1`
- Recorded as: **v1.0.2.9 (retroactive)**; `VERSION` remains `1.0.3.0`; no new tag
- Decisions: D-065 (confidence), D-066 (bulk actions)
- Spec addendum: `docs/superpowers/specs/2026-12-27-confidence-bulk-review-addendum.md`

**Goal:** Store and display calibrated AI extraction confidence on voucher metadata, and let reviewers approve or reject all drafts matching the current Vouchers filters with clear counts and partial-failure reporting.

**Architecture:** Prompt/schema v2 returns per-field confidence; a pure normalizer/confidence module clamps it and applies deterministic caps, producing an overall score and field map. Two nullable voucher columns store the snapshot; DTOs expose it. Bulk actions use one authenticated endpoint that resolves filtered draft ids, processes each voucher in its own transaction, and returns per-item results.

**Tech Stack:** Gemini structured JSON, Zod, PostgreSQL migration, Express, React/TanStack Query.

## Global Constraints

- **No version bump/tag:** changelog `1.0.2.9 (retroactive)`; `VERSION`/`APP_VERSION` stay `1.0.3.0`.
- **Confidence is advisory:** never blocks confirmation or changes voucher totals/warnings; manual and legacy vouchers have `null`.
- **Snapshot semantics:** confidence is stored at extraction; later edits do not recompute it.
- **Deterministic caps:** uncertain field ≤0.4, derived grand total ≤0.6, missing/zero score 0; fallback score 0.8 for present fields when the model omits a score.
- **Bulk scope:** drafts matching current search/date/agent/supplier filters; forced `status=draft`; respects the search-enabled setting; max 200 matches, else a 400 error asking to narrow filters.
- **Bulk isolation:** each voucher gets its own transaction/audit/event; partial success is returned, never rolled back globally. Reject is soft-delete.
- **D-011 adapter:** host npm tests against `farmer_test`; exact Compose checks remain a recorded concern.
- **Commits** end `[P15-Txx]`; version docs only in the final task; deploy once at the end by image SHA.

## Review Focus

1. Model scores cannot exceed their deterministic caps; malformed/missing scores fall back safely and never block extraction.
2. Legacy/manual vouchers show “No AI confidence”, and edits do not silently change the stored snapshot.
3. Bulk actions never touch confirmed/deleted vouchers, never silently process more than 200, and report per-item failures.
4. Reject-all is explicitly confirmed, soft-deletes drafts only, and invalidates list/dashboard queries.
5. Confidence and bulk actions remain truthful when filters/search are disabled or settings fail.

---

### Task 1: Confidence prompt, schema, normalizer

**Files**
- Modify: `modules/vouchers/backend/extraction/types.ts`, `prompt.ts`, `normalizer.ts`, `fake.ts`
- Create: `modules/vouchers/backend/extraction/confidence.ts`
- Tests: `modules/vouchers/test/confidence.test.ts`, `extraction-normalizer.test.ts`

**Interfaces**
- Produces: `ExtractionRawConfidence { field: string; score: number | string }`;
  `ExtractionConfidence { overall: number; fields: Record<string, number> }` on `NormalizedExtraction.confidence`.
- `buildConfidence(rawScores, uncertainFields, opts)` in `confidence.ts`.

**Requirements**
1. Prompt/JSON schema v2 adds `confidence` array `{field, score}` and instructions for exact paths (`voucherNo`, `voucherDate`, `supplierName`, `agent.name`, `agent.address`, `agent.phone`, `printed.grandTotal`, `printed.totalQty`, `printed.grossTotal`, item/deduction paths). Bump `PROMPT_VERSION` to `vouchers-extract-v2`.
2. Normalizer accepts optional scores, clamps 0–1 (reject NaN/out-of-range by clamping), dedupes last value per field.
3. Caps: fields in `uncertainFields` ≤0.4; derived `grandTotal` ≤0.6; missing required core fields 0; omitted scores use 0.8 for present fields.
4. Overall weighted: `voucherNo` 1, `voucherDate` 1, `supplierName` 1, `agent.name` 1, `printed.grandTotal` 2, aggregate item/deduction averages 1 each; missing weight counts as 0; round to 3 decimals.
5. Fake fixture returns plausible scores; tests cover caps, fallback, malformed values, overall weights.

**Verification**
- `npm test -- modules/vouchers/test/confidence.test.ts modules/vouchers/test/extraction-normalizer.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 2: Confidence persistence and API

**Files**
- Create: `modules/vouchers/migrations/m_vouchers_0004_extraction_confidence.sql`
- Modify: `modules/vouchers/backend/repository.ts`, `service.ts`, `contracts.ts`
- Tests: `modules/vouchers/test/api.test.ts`, `modules/vouchers/test/phash-repository.test.ts` only if schema checks are shared

**Interfaces**
- Voucher columns: `extraction_confidence numeric(4,3)`, `field_confidence jsonb` (nullable).
- `VoucherDetailDto.confidence: { overall: number; fields: Record<string, number> } | null`.
- `VoucherListItemDto.extractionConfidence: number | null`.

**Requirements**
1. Migration adds bounded nullable columns (`CHECK (extraction_confidence BETWEEN 0 AND 1)`).
2. `insertVoucher` accepts confidence; scan-created drafts persist it; manual creates leave null; updates preserve.
3. Detail/list queries/DTOs expose the stored snapshot; legacy rows null.
4. Tests: migration columns; scan draft has confidence; manual null; update preserves; list value; invalid direct DB value rejected.

**Verification**
- `npm test -- modules/vouchers/test/api.test.ts packages/core/test/migrations.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 3: Confidence UI

**Files**
- Create: `apps/web/src/features/vouchers/ConfidencePanel.tsx` (panel + badge)
- Modify: `VoucherDetailPage.tsx`, `VoucherEditPage.tsx`, `VoucherListPage.tsx`,
  `apps/web/src/api/types.ts`
- Tests: `VoucherDetailPage.test.tsx`, `VoucherEditPage.test.tsx`,
  `VoucherListPage.test.tsx`

**Interfaces**
- Detail/list types gain `confidence` / `extractionConfidence`.
- `ConfidencePanel({ confidence, source })` and `ConfidenceBadge({ value })`.

**Requirements**
1. Review/Edit and detail show “AI extraction confidence” with overall percent; ≥80 primary/green, 60–79 warning, <60 danger. List low-confidence field paths (<0.7) with readable text.
2. Draft/confirmed list cards show a compact confidence badge; manual or null shows nothing.
3. Manual voucher detail/review shows “Entered manually — no AI confidence”; legacy AI vouchers show “No AI confidence”.
4. Note “Captured at extraction; later edits do not change it.”
5. Preserve existing accessible names/tests; add tests for high/low, manual, legacy, list badge.

**Verification**
- `npm test -w @farmer/web -- src/features/vouchers/VoucherDetailPage.test.tsx src/features/vouchers/VoucherEditPage.test.tsx src/features/vouchers/VoucherListPage.test.tsx`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 4: Bulk actions API/service

**Files**
- Modify: `modules/vouchers/contracts.ts`, `backend/repository.ts`, `backend/service.ts`,
  `backend/routes.ts`, `packages/shared/src/errors.ts` only if a cap error code is added
- Tests: `modules/vouchers/test/api.test.ts`

**Interfaces**
- `POST /api/v1/vouchers/bulk-actions` body `{ action: 'approve' | 'reject', q?, from?, to?, agentId?, supplierId? }`.
- Response `{ data: { action, matched, succeeded, failed: [{id,voucherNo,code,message}] } }`.
- `VouchersService.bulkAction(action, filters, requestId)`.

**Requirements**
1. Zod strict body; filters use the same semantics as list (search setting respected, `status` forced draft, `deleted_at IS NULL`).
2. Resolve matching ids; if count >200 return `400 VALIDATION_ERROR` with `{matched, max:200}` and do nothing.
3. Process sequentially; each voucher in its own transaction via existing `confirm`/`remove`; idempotent confirm; reject soft-deletes; audit/events follow existing single behavior.
4. Return per-item failures without aborting; cap request with optional `Idempotency-Key` and replay.
5. Tests: filtered approve, reject, partial failure (items removed via PATCH), >200 cap error, confirmed/deleted exclusion, search-disabled q ignored, idempotency replay.

**Verification**
- `npm test -- modules/vouchers/test/api.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 5: Bulk actions UI

**Files**
- Modify: `apps/web/src/features/vouchers/api.ts`, `VoucherListPage.tsx`
- Tests: `apps/web/src/features/vouchers/VoucherListPage.test.tsx`

**Interfaces**
- `bulkAction({ action, filters })` API client.
- Drafts-tab toolbar with visible matched count and ConfirmDialogs.

**Requirements**
1. Show `Approve all N / Reject all N` only on Drafts tab when N > 0; labels say “filtered” when filters/search active.
2. Both actions confirm with exact count; reject dialog uses destructive wording and soft-delete explanation.
3. Send current q/from/to/agentId/supplierId (q only when search active); show pending states; on completion show toast `Approved X of N` / `Rejected X of N`; show failures in a Banner with voucher numbers.
4. Invalidate vouchers/detail/summary/draft-count/dashboard queries; keep per-card actions working.
5. Handle >200 error by displaying the message and leaving data untouched.
6. Tests: toolbar counts/labels, approve confirm, reject confirm, partial failures, API payload filters, 200+ error.

**Verification**
- `npm test -w @farmer/web -- src/features/vouchers/VoucherListPage.test.tsx`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 6: Release 1.0.2.9, verification, deploy

**Files**
- `CHANGELOG.md`, `docs/execution/context-map.md`, `docs/execution/decisions.md`,
  `docs/execution/journal/confidence-bulk-review.md`
- `apps/web/e2e/flow.spec.ts`, `apps/web/e2e/settings.spec.ts` (new if needed)
- `docs/execution/tasks/P15-T06.report.md`

**Requirements**
1. Changelog `## [1.0.2.9] — 2026-12-27 (retroactive)` describing calibrated confidence/meta and filtered bulk approve/reject; VERSION/tag unchanged.
2. Full gates: root/ui/web tests, typecheck, lint, api/web builds.
3. E2E: settings cap (e.g., 3) reflects in Capture; fake-AI draft shows confidence panel/badge; approve-all and reject-all filtered flows; 390×844.
4. Build/deploy testbox image by SHA with uploads volume; health/ready; settings show configured cap; one real scan shows confidence; bulk actions smoke with disposable drafts.
5. Retention cleanup (current + previous two tags) and journal evidence; no new tag.
6. Update state/reports and final review.

**Verification**
- `npm test`; `npm test -w @farmer/ui`; `npm test -w @farmer/web`
- `npm run typecheck`; `npm run lint`; `npm run build -w @farmer/api`; `npm run build -w @farmer/web`
- Playwright E2E; testbox `/healthz`/`/readyz`; settings/scan/bulk smoke

---

## Plan 15 Acceptance Checklist

- [ ] Scan-created vouchers store overall + per-field confidence; manual/legacy null; edits preserve.
- [ ] Review/detail/list show truthful confidence; low fields highlighted; no blocking behavior.
- [ ] Bulk approve/reject operates on current filtered drafts with count, confirmation, partial failures, 200 cap, and soft-delete reject.
- [ ] Settings upload cap and ERP page work at 390/1280; tests/builds/E2E green.
- [ ] Changelog 1.0.1.2 and 1.0.2.9 recorded; VERSION/tag unchanged; testbox deployed by SHA.
