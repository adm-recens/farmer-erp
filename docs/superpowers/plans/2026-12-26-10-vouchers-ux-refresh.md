# Plan 10 — Vouchers UX Refresh + Normal Unlabeled Deductions (v1.0.2.5)

- Date: 2026-12-26
- Branch: `build/v1`
- Iteration: **v1.0.2.5**
- Requirements: BR-03, FR-15, FR-16, QR-04, QR-05
- Decision: D-058
- Spec addendum: `docs/superpowers/specs/2026-12-26-unlabeled-deductions-ui-addendum.md`

## Global Constraints

- **Scope:** voucher screens only — list, detail, review/edit, warnings banner, and `@farmer/ui`
  primitives/tokens they consume. Dashboard/Capture/Settings/Auth unchanged.
- **Unlabeled deductions are normal** (D-058): remove `UNLABELED_DEDUCTION` from `WarningCode`
  and from `calculateVoucher`/the review form; render empty labels as `Unlabeled`. No other
  warning/behavior change. No schema/DB migration.
- **Visual language:** keep the existing farmer-green palette; add a type scale, font weights,
  elevation/shadow and chip tones. Clean, minimal, generous whitespace, tabular money. Avoid
  nested card-in-card borders. No palette replacement.
- Mobile-first 390×844; 44px touch targets; no horizontal page scroll; accessible names and
  existing `data-testid` hooks preserved (update tests if a hook is renamed).
- Warnings remain non-blocking amber banners and only show genuine anomalies.
- D-011 adapter: host Node/npm for tests (`farmer_test` via derived `TEST_DATABASE_URL`),
  `podman-remote` Playwright for E2E; record unexecuted Compose checks as concerns.
- TDD: failing test first where practical; commits end `[P10-Txx]`; no push/merge here.
- Version docs `VERSION`, `CHANGELOG.md`, `README.md` → `1.0.2.5` in the final task only.

---

### Task 1: Unlabeled deduction semantics

**Files**
- `modules/vouchers/backend/domain.ts`
- `modules/vouchers/contracts.ts`
- `apps/web/src/features/vouchers/VoucherForm.tsx`
- Tests: `modules/vouchers/test/domain.test.ts`, `modules/vouchers/test/scan.test.ts`,
  `modules/vouchers/test/api.test.ts`, `apps/web/src/features/vouchers/VoucherForm.test.tsx`

**Requirements**
1. Remove the `UNLABELED_DEDUCTION` push from `calculateVoucher`; an empty label is accepted data.
2. Remove `'UNLABELED_DEDUCTION'` from `WarningCode` in `modules/vouchers/contracts.ts`.
3. Remove the review-form warning push in `VoucherForm.tsx`; keep the label placeholder
   `Unlabeled deduction`.
4. Update backend tests: keep the empty-label deduction fixture row (proves storage/render), drop
   assertions that the removed code is present; assert warnings do not include it.
5. Detail/list already render `Unlabeled`; verify no `Deduction has no label` banner appears for an
   unlabeled-only voucher.

**Verification**
- `npm test -- modules/vouchers/test/domain.test.ts modules/vouchers/test/scan.test.ts modules/vouchers/test/api.test.ts`
- `npm run test -w @farmer/web`
- `npm run typecheck`, `npm run lint`

---

### Task 2: Design tokens + shared UI primitives

**Files**
- `packages/ui/src/tokens.css`
- `packages/ui/src/components.tsx`
- `packages/ui/src/index.ts`
- Tests: `packages/ui/test/components.test.tsx`

**Requirements**
1. Tokens: add a type scale (sizes/weights/line-height), elevation/shadow, subtle-surface and
   chip tones while keeping the green palette; do not break existing token names consumed by app
   pages.
2. Add reusable primitives for voucher screens, exported from `@farmer/ui`:
   `PageHeader`, `Section`/`Card`, `SegmentedControl` (accessible tab-ish buttons),
   `StatusChip`, `StatRow`/`KeyValue`, `Money` (tabular), `ListRow`, `ActionBar`.
   Keep 44px targets and `focus-visible` behavior.
3. Unit-test the primitives (render/labels/aria) and keep the existing `@farmer/ui` suite green.

**Verification**
- `npm run test -w @farmer/ui`
- `npm run typecheck`, `npm run lint`
- `npm run build -w @farmer/web`

---

### Task 3: Voucher list redesign

**Files**
- `apps/web/src/features/vouchers/VoucherListPage.tsx`
- Tests: `apps/web/src/features/vouchers/VoucherListPage.test.tsx`

**Requirements**
1. Compact page header with count/hint; segmented All/Drafts/Confirmed control (no oversized
   buttons); inline search with a filters affordance; filters sheet preserved.
2. Single-surface rows: supplier primary, amount right-aligned tabular, muted meta line
   (voucher no · date · agent), status chip, compact Review/Approve/Reject actions; no nested
   card-in-card.
3. Preserve behavior: status/search/date/agent/supplier params, debounce, pagination, approve,
   reject confirm, offline/disabled states, loading/error/empty states, toasts.
4. Preserve `data-testid`s (`voucher-supplier`, `voucher-agent`) and accessible button names used
   by E2E/tests.

**Verification**
- `npm run test -w @farmer/web`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`
- Playwright screenshot/smoke at 390×844 (task 5 runs the full E2E gate)

---

### Task 4: Voucher detail + review/edit redesign

**Files**
- `apps/web/src/features/vouchers/VoucherDetailPage.tsx`
- `apps/web/src/features/vouchers/VoucherForm.tsx`
- `apps/web/src/features/vouchers/VoucherFormFields.tsx`
- `apps/web/src/features/vouchers/VoucherWarnings.tsx`
- Tests: `apps/web/src/features/vouchers/VoucherDetailPage.test.tsx`,
  `apps/web/src/features/vouchers/VoucherForm.test.tsx`

**Requirements**
1. Detail: supplier-led header with large tabular amount + status chip + top-right actions;
   clean items table; deductions list (`Unlabeled` for empty); totals grid with delta emphasis;
   receipt thumbnail; notes; timestamps folded into a muted meta footer. Delete confirm preserved.
2. Review/Edit: supplier-first header, compact item/deduction rows (amount inline), one totals
   panel, sticky save/confirm above the nav; fewer borders, more whitespace.
3. Warnings banner: amber, compact; only genuine warnings, never blocks confirm.
4. Preserve behavior/accessibility: add/remove rows, live totals/delta, duplicate inline errors,
   unsaved guard, offline disable, image hover/full-screen, `data-testid`s
   (`detail-supplier`, `detail-agent`, `item-amount`, `delta`, etc.).

**Verification**
- `npm run test -w @farmer/web`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 5: Full verification, version 1.0.2.5, release docs

**Files**
- `VERSION`, `CHANGELOG.md`, `README.md`
- `apps/web/e2e/flow.spec.ts` (only if a renamed hook/text requires it)
- `docs/execution/tasks/P10-T05.report.md`

**Requirements**
1. Run the whole gate: lint, typecheck, root + ui + web tests, api/web builds.
2. Run Playwright E2E at 390×844 via `podman-remote`; expect 8/8 (add an assertion that an
   unlabeled deduction renders `Unlabeled` and no `Deduction has no label` banner appears).
3. Mobile + desktop screenshots of list/detail/review for the report.
4. Version docs → `1.0.2.5`; update CHANGELOG/README.
5. Record unexecuted exact-Compose checks (D-011) as explicit concerns.

**Verification**
- `npm run lint`; `npm run typecheck`; `npm run test`; `npm run test -w @farmer/ui`; `npm run test -w @farmer/web`
- `npm run build -w @farmer/api`; `npm run build -w @farmer/web`
- Playwright E2E 8/8 (podman-remote container topology)

---

## Plan 10 Acceptance Checklist

- [ ] Unlabeled deduction rows store/render as `Unlabeled`; no `UNLABELED_DEDUCTION` warning emitted.
- [ ] Other warnings unchanged and still non-blocking.
- [ ] Voucher list/detail/review use the refreshed tokens/primitives: clean, minimal, no nested card clutter.
- [ ] Supplier is primary; amounts tabular; status chips; actions compact/accessible.
- [ ] Behavior, tests, accessibility, 390×844 layout preserved; E2E 8/8.
- [ ] Version docs = 1.0.2.5; no schema/security change.
