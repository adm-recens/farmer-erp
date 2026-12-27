# Plan 8 — Review Supplier Emphasis + Receipt Hover Preview (v1.0.2.2)

- Date: 2026-12-26
- Branch: `build/v1`
- Iteration: **v1.0.2.2**
- Requirements: FR-14, FR-15, FR-16, QR-04, QR-05

## Global Constraints

- **No API/DB/schema changes.** UI-only.
- Review/edit form: **Supplier is primary** (first, emphasized); voucher no/date next; **Agent details secondary** (visually muted, still editable); Notes last.
- Voucher list card + detail header: supplier prominent; agent shown as secondary metadata.
- `ImagePreview` gains a **hover preview** (desktop, `(hover: hover)`) near the thumbnail; click/tap still opens the full-screen image. Show a hint on the review form: “Hover or tap to enlarge the original receipt.”
- Keep 44px targets, accessible labels, reduced motion, no color-only meaning.
- D-011 adapter: host Node/npm tests; `farmer_test` via derived `TEST_DATABASE_URL`; `podman-remote` Playwright for E2E; record unexecuted Compose checks.
- TDD; commits end `[P8-T01]`; no push/merge until the final gate.
- Version docs: `VERSION`, `CHANGELOG.md`, README → `1.0.3.0`.

---

### Task 1: Supplier-first review + hover preview

**Files**
- `apps/web/src/features/vouchers/VoucherFormFields.tsx`
- `apps/web/src/features/vouchers/VoucherForm.tsx`
- `apps/web/src/features/vouchers/VoucherListPage.tsx`
- `apps/web/src/features/vouchers/VoucherDetailPage.tsx`
- `packages/ui/src/components.tsx`
- Tests: `packages/ui/test/components.test.tsx`, `apps/web/src/features/vouchers/VoucherForm.test.tsx`, `VoucherListPage.test.tsx`, `VoucherDetailPage.test.tsx`, `apps/web/e2e/flow.spec.ts`
- `VERSION`, `CHANGELOG.md`, `README.md`

**Requirements**
1. `HeaderFields`: render a **Supplier** block first (uppercase section label, supplier input emphasized), then Voucher No/Date, then a muted **Agent details** block, then Notes.
2. `VoucherForm`: wrap `ImagePreview` with the hint “Hover or tap to enlarge the original receipt.”
3. `ImagePreview`: when `(hover: hover)` and not open, `mouseenter`/`focus` shows a fixed-position larger preview (`data-testid="image-hover-preview"`, `aria-hidden`) near the thumbnail; `mouseleave`/`blur` hides it; click opens the existing full-screen dialog and hides hover. Thumbnail ~88×112; failure placeholder unchanged.
4. List card: show `voucher.supplierName` bold as the primary party; show `Agent: <agentName>` muted (`data-testid` hooks for tests).
5. Detail header: show “Supplier” + supplier name prominently; “Agent: <name>” muted.
6. Tests: supplier appears before agent in the form; supplier/agent list + detail rendering; hover preview shows/hides; E2E hovers the receipt on the review page and sees the preview.
7. Version docs 1.0.3.0.

**Verification**
- `npm run test -w @farmer/ui`
- `npm run test -w @farmer/web`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`
- Playwright container; full gate.

---

## Plan 8 Acceptance Checklist

- [ ] Review form puts Supplier first/emphasized; Agent details are secondary.
- [ ] Voucher cards and detail header emphasize supplier over agent.
- [ ] Hovering the receipt thumbnail (desktop) shows a larger original preview; tapping opens full-screen; hint is visible.
- [ ] No API/DB changes; existing flows/tests green.
- [ ] E2E covers the hover preview; version docs = 1.0.3.0.
