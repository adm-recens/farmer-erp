# Spec Addendum — Draft List Approve/Reject Actions (v1.0.2.0)

- Date: 2026-12-26
- Status: Approved for implementation
- Iteration: **v1.0.2.0**
- Base: `docs/superpowers/specs/2026-12-26-bulk-receipt-scan-addendum.md` + v1.0.0.0 spec

## Problem

Confirming drafts required opening Edit and then “Confirm & Save”, which is slow when reviewing a batch of scanned receipts. Users need to approve or reject a draft directly from the voucher list.

## Scope

- On the Vouchers list, every **draft** card gains:
  - **Approve** — calls the existing `POST /api/v1/vouchers/:id/confirm` and refreshes lists/summary/draft count. One tap; no extra dialog.
  - **Reject** — opens a confirmation dialog, then calls the existing `DELETE /api/v1/vouchers/:id` (soft delete). Dialog confirm label is “Reject draft”.
  - **Review** — existing edit route, kept for corrections/warnings before approval.
- Actions appear only for `status === 'draft'`; confirmed cards have no approve/reject actions.
- The card’s informational area remains a link to the voucher detail; action buttons are outside that link (no nested interactive elements).
- Success shows a toast (“Voucher <no> approved” / “Draft <no> rejected”); failures show the standard error banner. Buttons show a pending state and disable while the action runs.
- No API/DB/schema changes: existing idempotent confirm and soft-delete endpoints are reused.

## Out of scope

- Bulk approve/reject of multiple drafts.
- Reopening confirmed vouchers.
- Editing draft fields inline in the list.
- Changing confirm validation rules.

## Security

- Existing auth gate protects both actions; reject remains a soft delete with audit/event behavior unchanged.
- No new public surface or secrets; destructive reject requires explicit confirmation.

## Acceptance

- Draft cards expose Approve/Reject/Review in the Vouchers list, including the Drafts tab.
- Approve transitions the draft to confirmed and removes it from the Drafts filter after refresh.
- Reject removes the draft from lists after confirmation; cancel does nothing.
- Confirmed cards do not render draft actions.
- Component tests + E2E cover approve and reject; existing flows remain green.
