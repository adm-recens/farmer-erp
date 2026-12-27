# Addendum — Vouchers ledger UI redesign + source-of-truth receipt

- Date: 2026-12-27
- Decisions: D-070 (initial ledger + receipt), D-071 (filters-only list), D-072 (warm editorial + fluid layout)
- Scope: UI only (no API/DB/schema/security change); VERSION/tags unchanged (still 1.0.3.0).

## Problem

The Vouchers list read as a stack of bordered cards with many full-width blocks before the
content, and the detail/review surfaces treated the uploaded receipt as a small thumbnail near the
bottom even though the receipt is the module's only source of truth. Fixed-width shells and
columns also failed to adapt to different canvases.

## Agreed behavior (final)

### List (`/vouchers`)
- Flat, date-grouped ledger with hairline dividers and quiet status/confidence.
- Header shows **count only** (`N vouchers · Newest first`); no money totals strip and no
  `GET /vouchers/summary` call. Per-voucher row amounts remain.
- One filter surface: bottom sheet on phones, inline panel on desktop. It contains a
  **searchable Supplier** combobox (typeahead + full supplier list + “All suppliers”) and a
  **From/To date range**. The Agent filter and free-text search (`q`) are removed; the
  `searchEnabled` setting no longer gates this page (Dashboard search is unchanged).
- Uses existing `GET /vouchers?supplierId&from&to`; bulk actions send only these filters.
- Infinite pagination, bulk approve/reject, confirmation dialogs, and all test hooks
  (`voucher-supplier`, `voucher-agent`, `Approve all N`, dialog labels) are preserved.

### Detail and review/edit
- The uploaded receipt is the structural anchor: a sticky left column when the page container is
  wide, and a full-width card when narrow. It carries the caption "Source of truth — compare
  against extracted values", upload date, and pixel dimensions where available.
- Shared `SourceReceipt` uses a fluid `ImagePreview`; no fixed thumbnail sizes.
- Warm editorial visual system scoped to vouchers (bone canvas, ink text, hairlines, pale
  green/red accents, serif display accents, ultra-diffuse shadows). Other pages keep their tokens.

### Fluid layout
- App shell uses `--app-content-max: clamp(42rem, 92vw, 96rem)` and
  `--app-gutter: clamp(1rem, 4vw, 3rem)`; no fixed 720/960 content width.
- Voucher pages use `container-type: inline-size`; the receipt/data split activates at
  `@container (min-width: 44rem)` with `grid-template-columns: minmax(0, 32%) minmax(0, 1fr)`.
- Type, spacing, and radii use `clamp()`; images use `aspect-ratio`; filter fields use
  `repeat(auto-fit, minmax(min(100%, 16rem), 1fr))`.
- Existing test hooks and copy required by tests are preserved.
