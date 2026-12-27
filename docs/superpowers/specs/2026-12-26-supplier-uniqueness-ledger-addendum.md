# Addendum — Supplier-Scoped Uniqueness, No Cross-Date Duplicate Warning, Ledger UI (v1.0.2.6)

- Date: 2026-12-26
- Branch: `build/v1`
- Amends: `2026-12-22-farmer-app-erp-design.md` §5.2 (vouchers unique key), §7 (warnings), §8.2 (Voucher detail / Review)
- Decision: D-059
- Requirements: BR-07, FR-15, FR-16, QR-04

## 1. Voucher uniqueness is supplier-scoped

A voucher is identified by the party it is issued to on a given auction date.

- Active-voucher uniqueness becomes **(supplier_id, voucher_no, voucher_date)** (deleted rows excluded).
- Creating/updating to collide with an active voucher for the same supplier/number/date → `409 DUPLICATE_VOUCHER`.
- The same voucher number may exist for different suppliers on the same date, and may repeat across dates.
- Migration `m_vouchers_0002_supplier_unique.sql` drops `vouchers_active_unique_uidx` and recreates it on
  `(supplier_id, voucher_no, voucher_date)`. Forward-only; boot fails if existing data violates it.

This supersedes the agent-scoped unique key in §5.2 and the BR-07 wording that used agent identity.

## 2. Remove cross-date duplicate warning

`POSSIBLE_DUPLICATE_VOUCHER` is removed from the warning vocabulary. Voucher numbers are reused
across auction days and carry no cross-date meaning. `findPossibleDuplicates`/`dupWarnings` are
deleted; detail/create/scan/update responses no longer include this code. Other warnings unchanged:
`ITEM_AMOUNT_ADJUSTED`, `GROSS_TOTAL_MISMATCH`, `TOTAL_QTY_MISMATCH`, `GRAND_TOTAL_MISMATCH`,
`DATE_AMBIGUOUS`, `UNCERTAIN_FIELD`.

## 3. Ledger presentation for Items, Deductions, Totals

Detail and review/edit no longer wrap each block in bordered cards. They use one continuous ledger:
hairline separators, whitespace, right-aligned tabular numbers.

- Items: compact table (Qty / Price / Amount).
- Deductions: label + `−amount` lines; empty label renders `Unlabeled`.
- Totals: compact 2-column grid (Gross, Deductions, Computed, Grand total, Delta) instead of five
  stacked rows.
- Detail retains supplier-led header, status chip, receipt thumbnail, notes, and muted timestamp footer.
- Review keeps add/remove, live totals, warnings, sticky Save/Confirm, offline/duplicate behavior.

Accessibility and mobile-first constraints (390×844, 44px targets, no horizontal scroll) are unchanged.
