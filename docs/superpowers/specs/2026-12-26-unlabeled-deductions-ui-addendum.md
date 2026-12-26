# Addendum — Unlabeled Deductions Are Normal + Voucher UX Refresh (v1.0.2.5)

- Date: 2026-12-26
- Branch: `build/v1`
- Amends: `2026-12-22-farmer-app-erp-design.md` §1.3, §5.2 (voucher_deductions), §7 (warnings), §8.2 (Review/Deductions, Vouchers list, Voucher detail)
- Decision: D-058
- Requirements: BR-03, FR-15, FR-16, QR-04, QR-05

## 1. Unlabeled deductions are normal data

Receipt layout legitimately includes a deduction row with no printed label. This is expected
content, not an extraction anomaly.

- Storage: `mod_vouchers.voucher_deductions.label` remains `text NOT NULL`; an unlabeled row is
  stored as `""` (unchanged). No migration.
- Display: empty label renders as **`Unlabeled`** in detail and review/edit surfaces. The review
  input keeps the placeholder `Unlabeled deduction`.
- Warnings: **remove** `UNLABELED_DEDUCTION` from the warning vocabulary. `calculateVoucher` no
  longer pushes it; the review form no longer adds it. All other warnings are unchanged:
  `ITEM_AMOUNT_ADJUSTED`, `GROSS_TOTAL_MISMATCH`, `TOTAL_QTY_MISMATCH`,
  `GRAND_TOTAL_MISMATCH`, `POSSIBLE_DUPLICATE_VOUCHER`, `DATE_AMBIGUOUS`, `UNCERTAIN_FIELD`.
- `VoucherDetailDto.warnings` therefore omits the removed code. Warning banners remain
  non-blocking and only show genuine anomalies.

This supersedes the §7 warning-code list entry `UNLABELED_DEDUCTION` and the §1.3/§313 note that
implied surfacing it as a warning; extraction guidance to store `""` is unchanged.

## 2. Voucher UX refresh

Scope: voucher list, voucher detail, review/edit form, warnings banner, and `@farmer/ui`
primitives/tokens consumed by them. Dashboard, Capture, Settings, Auth are out of scope this
iteration.

- Visual language: keep the farmer-green palette; add a type scale, weights, subtle elevation
  and chip tones. Clean, minimal, generous whitespace, tabular money. Avoid nested
  card-in-card borders.
- Structure:
  - List: compact header, segmented status control, inline search/filters, single-surface rows
    with supplier primary, right-aligned amount, muted meta line, status chip, compact actions.
  - Detail: supplier-led header with amount and status, top-right actions, clean items table,
    deductions (`Unlabeled` where empty), totals grid with delta emphasis, receipt thumbnail,
    notes, timestamps folded into a muted meta footer.
  - Review/Edit: supplier-first header, compact item/deduction rows, one totals panel, sticky
    save/confirm actions.
- Accessibility: 44px touch targets, visible focus, no color-only meaning, preserved accessible
  names and test hooks. Mobile-first 390×844, no horizontal page scroll.
