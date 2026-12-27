# Plan 12 — Reviewer Workspace + Cross-Screen Design Audit (v1.0.2.7)

- Date: 2026-12-26
- Branch: `build/v1`
- Iteration: **v1.0.2.7**
- Requirements: FR-11, FR-13, FR-14, FR-15, FR-16, FR-17, QR-04, QR-05
- Decision: D-060
- Spec addendum: `docs/superpowers/specs/2026-12-26-reviewer-workspace-addendum.md`

## Global Constraints

- **UI-only**: no API/DB/schema/security behavior change.
- **No field overlap**: `Field`/grid cells `min-width:0`; grids `minmax(0,1fr)`.
- **Receipt always visible while reviewing**: wide screens get a persistent receipt aside; phones get
  a prominent larger top card. Never hidden.
- Mobile-first 390×844; 44px targets; no horizontal scroll; accessible names/test hooks preserved.
- Sticky actions sit above the fixed nav with elevation; must not obscure fields.
- Keep the green palette and the v1.0.2.5/6 ledger/typographic language; no palette change.
- D-011 adapter commands; TDD where practical; commits end `[P12-Txx]`; version docs 1.0.2.7 in the
  final task only.

---

### Task 1: Layout correctness + reviewer workspace

**Files**
- `packages/ui/src/components.tsx` (Field `min-width`, ImagePreview size props)
- `apps/web/src/features/vouchers/VoucherEditPage.tsx`
- `apps/web/src/features/vouchers/VoucherForm.tsx`
- `apps/web/src/features/vouchers/VoucherFormFields.tsx`
- Tests: `packages/ui/test/components.test.tsx`,
  `apps/web/src/features/vouchers/VoucherForm.test.tsx`

**Requirements**
1. `Field` outer wrapper gets `min-width:0`; field grids use `minmax(0,1fr)`; inputs `box-sizing:border-box`.
2. `ImagePreview` accepts optional thumb `width`/`height` (default 88×112) without changing behavior.
3. Review/Edit layout: wide (`min-width:720px`) → two-column grid with the form plus a persistent
   receipt aside (larger preview, zoom hint); phones → prominent receipt card at the top with a
   larger preview and hint. Supplier → Voucher No/Date → agent details → Notes ordering preserved.
4. Items and deductions compact: item rows show Item N/remove, Qty/Price, computed Amount;
   deductions label full-width then Rate/Amount side by side.
5. Sticky Save draft / Confirm & Save bar has a solid surface + top elevation, above the nav,
   does not obscure fields. Unsaved hint visible when dirty.
6. Preserve behavior/tests: add/remove, live totals, warnings, duplicate banner, offline disable,
   receipts hover/zoom, `data-testid`s.

**Verification**
- `npm run test -w @farmer/ui`
- `npm run test -w @farmer/web`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 2: Cross-screen consistency (Dashboard, Settings, Capture)

**Files**
- `apps/web/src/features/dashboard/DashboardPage.tsx`
- `apps/web/src/features/settings/SettingsPage.tsx`
- `apps/web/src/features/vouchers/CapturePage.tsx`
- Tests: `apps/web/src/features/dashboard/DashboardPage.test.tsx`,
  `apps/web/src/features/settings/SettingsPage.test.tsx`,
  `apps/web/src/features/vouchers/CapturePage.test.tsx`

**Requirements**
1. Dashboard: range selection is a `SegmentedControl` (Today / This month / Custom / All time) with
   custom date inputs only when custom; summary is a flat stat grid (no KPI card boxes); draft
   notice is a flat row; mobile voucher results use list-style rows (supplier primary, amount right,
   muted meta). Keep `Scan receipts`, range names, search, sortable desktop table, empty states.
2. Settings: Preferences and Enabled modules use flat sections and tokens; Save remains.
3. Capture: mode choice becomes a `SegmentedControl`; the “Add receipts” block is a flat section
   instead of a dashed card; queue/extract behavior unchanged.
4. Tests updated only where necessary; accessible names preserved.

**Verification**
- `npm run test -w @farmer/web`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 3: Full verification, version 1.0.2.7, release docs + deploy

**Files**
- `VERSION`, `CHANGELOG.md`, `README.md`, `packages/shared/src/constants.ts`
- `apps/web/e2e/flow.spec.ts` (adjust only if accessible names change)
- `docs/execution/tasks/P12-T03.report.md`

**Requirements**
1. Whole gate: lint, typecheck, root + ui + web tests, api/web builds.
2. Playwright E2E 8/8 at 390×844; verify edit/review receipt visibility and no overlap at 390 and
   1280 via screenshots.
3. Version docs → 1.0.2.7.
4. Deploy the single-port image to the testbox and verify health/ready + an existing voucher edit.
5. Record unexecuted exact-Compose checks (D-011) as explicit concerns.

**Verification**
- `npm run lint`; `npm run typecheck`; `npm test`; `npm run test -w @farmer/ui`; `npm run test -w @farmer/web`
- `npm run build -w @farmer/api`; `npm run build -w @farmer/web`
- Playwright E2E 8/8; screenshots edit mobile/desktop; testbox `/healthz` + `/readyz`

---

## Plan 12 Acceptance Checklist

- [ ] Fields never overlap; long values stay within their inputs/columns.
- [ ] Receipt is always visible while editing (aside on wide, prominent top card on phones).
- [ ] Items/Deductions compact; sticky actions clear of fields and nav.
- [ ] Dashboard/Settings/Capture use segmented controls/flat sections; no box-heavy clutter.
- [ ] Tests/E2E green; version docs = 1.0.2.7; testbox deployed.
