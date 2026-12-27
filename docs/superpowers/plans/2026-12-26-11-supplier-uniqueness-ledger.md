# Plan 11 — Supplier-Scoped Duplicates, No Cross-Date Warning, Ledger UI (v1.0.2.6)

- Date: 2026-12-26
- Branch: `build/v1`
- Iteration: **v1.0.2.6**
- Requirements: BR-07, FR-15, FR-16, QR-04, QR-05
- Decision: D-059
- Spec addendum: `docs/superpowers/specs/2026-12-26-supplier-uniqueness-ledger-addendum.md`
- Deploys the D-058 unlabeled-deduction fix to existing vouchers as well (warnings are computed per read).

## Global Constraints

- **Duplicate identity is supplier-scoped**: active voucher unique `(supplier_id, voucher_no, voucher_date)`.
  Same supplier/number/date → `409 DUPLICATE_VOUCHER`. Same number may repeat for other suppliers or
  other dates.
- **Remove `POSSIBLE_DUPLICATE_VOUCHER`** from the warning vocabulary and delete cross-date lookup.
  No other warning changes.
- **Ledger UI**: Items/Deductions/Totals are one continuous surface (hairline separators, whitespace,
  right-aligned tabular numbers), no bordered cards. Totals as a compact 2-column grid.
- Mobile-first 390×844; 44px targets; no horizontal page scroll; keep accessible names/test hooks.
- D-011 adapter: host Node/npm for tests (`farmer_test` via derived `TEST_DATABASE_URL`),
  `podman-remote` Playwright for E2E; record unexecuted Compose checks as concerns.
- TDD where practical; commits end `[P11-Txx]`; no push/merge here.
- Version docs `VERSION`, `CHANGELOG.md`, `README.md` → `1.0.2.6` in the final task only.

---

### Task 1: Supplier-scoped duplicate + drop cross-date warning

**Files**
- `modules/vouchers/migrations/m_vouchers_0002_supplier_unique.sql` (new)
- `modules/vouchers/backend/repository.ts`
- `modules/vouchers/backend/service.ts`
- `modules/vouchers/contracts.ts`
- Tests: `modules/vouchers/test/api.test.ts`

**Requirements**
1. Add forward-only migration replacing `vouchers_active_unique_uidx` with
   `(supplier_id, voucher_no, voucher_date)` where `deleted_at IS NULL`.
2. `findDuplicateVoucher` matches `supplier_id`; remove `findPossibleDuplicates` and `dupWarnings`.
3. Remove `POSSIBLE_DUPLICATE_VOUCHER` from `WarningCode`; detail/create/scan/update responses no
   longer include it. Update `DUPLICATE_VOUCHER` message to supplier semantics.
4. Tests: same supplier/number/date → 409; same agent+number+date but different supplier → allowed;
   same supplier/number on a different date → allowed (no warning).
5. Migration applies cleanly to the test DB.

**Verification**
- `npm test -- modules/vouchers/test/api.test.ts`
- `npm test -- packages/core/test/migrations.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 2: Ledger detail + flat review sections

**Files**
- `apps/web/src/features/vouchers/VoucherDetailPage.tsx`
- `apps/web/src/features/vouchers/VoucherFormFields.tsx`
- `apps/web/src/features/vouchers/VoucherForm.tsx`
- `packages/ui/src/components.tsx` (Section `flat` option)
- Tests: `apps/web/src/features/vouchers/VoucherDetailPage.test.tsx`,
  `apps/web/src/features/vouchers/VoucherForm.test.tsx`, `packages/ui/test/components.test.tsx`

**Requirements**
1. `Section` gains a `flat` option: no border/shadow/background/radius; hairline top separator;
   title kept. Existing boxed usage unchanged.
2. Detail: Items/Deductions/Totals/Receipt/Notes render flat in one ledger. Items compact table;
   deductions show `−amount`; totals in a compact 2-column grid (Gross, Deductions, Computed,
   Grand total, Delta). Keep supplier-led header, status chip, receipt, notes, timestamp footer,
   delete confirm.
3. Review/edit: Items/Deductions/Totals and header use flat sections; keep add/remove, live totals,
   warnings, sticky Save/Confirm, duplicate/offline behavior.
4. Preserve `data-testid`s and accessible names; mobile-first, no horizontal scroll.

**Verification**
- `npm run test -w @farmer/web`
- `npm run test -w @farmer/ui`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 3: Full verification, version 1.0.2.6, release docs

**Files**
- `VERSION`, `CHANGELOG.md`, `README.md`, `packages/shared/src/constants.ts`
- `apps/web/e2e/flow.spec.ts` (assert supplier-scoped duplicate and absence of cross-date note)
- `docs/execution/tasks/P11-T03.report.md`

**Requirements**
1. Whole gate: lint, typecheck, root + ui + web tests, api/web builds.
2. Playwright E2E 8/8 at 390×844; assert no `Voucher number found on` note on detail and that the
   unlabeled deduction renders `Unlabeled` without a banner.
3. Screenshots (mobile + desktop) for detail/review/list.
4. Version docs → `1.0.2.6`.
5. Record unexecuted exact-Compose checks (D-011) as explicit concerns.

**Verification**
- `npm run lint`; `npm run typecheck`; `npm test`; `npm run test -w @farmer/ui`; `npm run test -w @farmer/web`
- `npm run build -w @farmer/api`; `npm run build -w @farmer/web`
- Playwright E2E 8/8

---

## Plan 11 Acceptance Checklist

- [ ] Duplicate identity is supplier + number + date; cross-date warning removed.
- [ ] Migration applies and API duplicate semantics match BR-07/R-08.
- [ ] Detail/review use a flat ledger; no card boxes for Items/Deductions/Totals.
- [ ] Existing tests/E2E green; no cross-date note on detail; unlabeled rows show `Unlabeled`.
- [ ] Version docs = 1.0.2.6.
