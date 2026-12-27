# Plan 7 — Draft List Approve/Reject Actions (v1.0.2.0)

- Date: 2026-12-26
- Branch: `build/v1`
- Iteration: **v1.0.2.0**
- Spec addendum: `docs/superpowers/specs/2026-12-26-draft-list-actions-addendum.md`
- Requirements: FR-03, FR-04, FR-16, BR-08, QR-04, QR-05

## Global Constraints

- **No API/DB/schema changes.** Reuse `POST /api/v1/vouchers/:id/confirm` and `DELETE /api/v1/vouchers/:id`.
- Actions only for `status === 'draft'`; confirmed cards have no approve/reject.
- Approve is one tap; Reject requires a `ConfirmDialog` (`confirmLabel: "Reject draft"`).
- Keep the card detail link separate from action buttons (no nested interactive elements).
- Invalidate `['vouchers']`, `['voucher', id]`, `['summary']`, `['draft-count']`, `['dashboard-vouchers']` after success.
- Toasts on success (existing `ToastProvider`); standard error banner on failure; per-card pending/disabled state.
- Mobile: ≥44 px controls, wrap actions, safe existing tokens.
- **D-011 adapter:** host Node/npm tests; `farmer_test` via derived `TEST_DATABASE_URL`; `podman-remote` for container proofs/E2E; record unexecuted Compose checks.
- TDD; commits end `[P7-T01]`; no push/merge until the final gate.
- Version docs: `VERSION`, `CHANGELOG.md`, README → `1.0.2.0`.

### Interfaces (produced/changed)

- `VoucherListPage` draft cards render `Approve`, `Reject`, `Review`; no exported API change.
- No new API functions; reuse `confirmVoucher` / `deleteVoucher`.

---

### Task 1: Draft card approve/reject actions + tests + docs

**Files**
- `apps/web/src/features/vouchers/VoucherListPage.tsx`
- `apps/web/src/features/vouchers/VoucherListPage.test.tsx`
- `apps/web/e2e/flow.spec.ts`
- `VERSION`, `CHANGELOG.md`, `README.md`

**Requirements**
1. Refactor `VoucherCard` so the informational content is a `Link` to `/vouchers/:id` and the actions sit outside it.
2. For drafts add: `Review` link to `/vouchers/:id/edit`, primary **Approve**, danger **Reject**; accessible names include the voucher number (`Approve voucher 214`, `Reject voucher 214`).
3. `VoucherListPage` uses React Query `useMutation` with `{ id, action, voucherNo }`:
   - approve → `confirmVoucher(id)`; reject → `deleteVoucher(id)`.
   - success: toast; close reject dialog; invalidate the five query keys.
   - error: standard `Banner` (via `userMessage`); re-enable actions.
4. Reject uses `ConfirmDialog` with the voucher number in the message; cancel clears the target without a request.
5. Pending state is per card; buttons disable while that card’s action runs.
6. Component tests: approve posts confirm + toast; reject opens dialog, cancel does nothing, confirm sends DELETE + toast; confirmed items do not show actions. Wrap the test in `ToastProvider`.
7. E2E: update the manual-entry flow to approve `M-1` from the Drafts list instead of edit; add a reject test for a new manual draft `R-2` (confirm dialog → removed). Keep the existing scan/duplicate flows green.
8. Update `VERSION`/`CHANGELOG.md`/README to `1.0.2.0`.

**Verification**
- `npm run test -w @farmer/web`
- `npm run typecheck`
- `npm run lint`
- `npm run build -w @farmer/web`
- Full gate + Playwright container (7→8 tests) per D-011.

---

## Plan 7 Acceptance Checklist

- [ ] Draft cards show Approve / Reject / Review in the Vouchers list and Drafts tab.
- [ ] Approve confirms with one tap, toasts, and refreshes lists/summary.
- [ ] Reject requires confirmation, soft-deletes, toasts, and removes the draft.
- [ ] Cancel on reject sends no request.
- [ ] Confirmed cards show no draft actions.
- [ ] No API/DB changes; auth and soft-delete behavior unchanged.
- [ ] Component tests and E2E cover approve + reject; all previous tests green.
- [ ] VERSION/CHANGELOG/README = 1.0.2.0.
