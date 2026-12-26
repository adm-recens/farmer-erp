# Addendum — Reviewer Workspace + Cross-Screen Design Audit (v1.0.2.7)

- Date: 2026-12-26
- Branch: `build/v1`
- Amends: `2026-12-22-farmer-app-erp-design.md` §8.1 visual language, §8.2 Review/Edit + Dashboard/Settings/Capture
- Decision: D-060
- Requirements: FR-11, FR-13, FR-14, FR-15, FR-16, FR-17, QR-04

## 1. Layout correctness

- `Field` and every grid cell use `min-width: 0`; grids use `minmax(0, 1fr)` tracks. Long agent
  names/addresses/phone values must never overflow into neighbouring fields.
- Inputs are `width: 100%`, `box-sizing: border-box`; labels stack above inputs.

## 2. Reviewer workspace (Review/Edit voucher)

Reviewing a receipt means comparing the extracted values with the printed photo. The original
receipt must always be available while editing:

- **Wide screens (≥ 720 px):** two-column workspace — the form column plus a persistent receipt
  side panel (larger preview, tap/hover to zoom, hint text).
- **Phones (< 720 px):** the receipt is a prominent top card with a larger thumbnail and a clear
  “tap to view” affordance. It is never removed or collapsed to a tiny icon.
- Header grouping: Supplier first (primary), then Voucher No/Date, then agent details (secondary,
  full-width, no overlap), then Notes.
- Items: compact rows (Item N, remove, Qty/Price, computed Amount); no nested card chrome.
- Deductions: label full-width, then Rate/Amount side by side; `Unlabeled` is valid.
- Sticky Save draft / Confirm & Save bar sits above the fixed nav with a top elevation and a
  solid surface; it must not obscure a field.

## 3. Cross-screen consistency

- Dashboard: range selection is a segmented control (Today / This month / Custom / All time) with
  custom date inputs only when needed; summary is a flat stat grid (no card boxes); the draft
  notice is a flat row; mobile voucher results use list-style rows with supplier primary and the
  amount right-aligned. Existing actions/tests (`Scan receipts`, range names, search) stay.
- Settings: Preferences and Enabled modules are flat sections with tokenized labels/inputs.
- Capture: mode choice is a segmented control; the “Add receipts” block is a flat section instead
  of a dashed card.
- Detail/List keep the v1.0.2.5–v1.0.2.6 ledger treatment.

Accessibility and mobile-first constraints (390×844, 44px targets, no horizontal scroll) are
unchanged. No API/DB/security behavior changes.
