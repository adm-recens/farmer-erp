# Addendum — Supplier Module v0.1.0.0 (internal insights)

- Date: 2026-12-28
- Decision: D-076
- Scope: new thin module + additive vouchers endpoints; no schema change to vouchers; product VERSION/tags unchanged.

## Goal
Internal supplier intelligence on existing receipts: suppliers list, supplier dashboard, editable profile/details, and insights with lightweight SVG charts. No supplier-facing portal in v0.1.0.0.

## Architecture
- `modules/suppliers` (version `0.1.0`, dependsOn `vouchers`) owns `mod_suppliers.supplier_profiles` and supplier pages/nav.
- Vouchers remains the receipt source of truth and exposes supplier overview/insights endpoints.
- Modules never import each other; supplier frontend consumes vouchers HTTP contracts; supplier backend owns only its schema.

## Pages
- `/suppliers` — searchable list with confirmed receipts, total spend, last receipt.
- `/suppliers/:id` — dashboard: profile header, KPI cards, mini spend trend, recent receipts, top deductions, agents.
- `/suppliers/:id/details` — editable phone/address/notes/tags, first/last receipt, agents, status counts.
- `/suppliers/:id/insights` — date range + spend trend, receipt frequency, deductions breakdown, agent mix, status/confidence quality, accessible tables.
- Voucher detail supplier name links to `/suppliers/:id` when the module is enabled.

## APIs
- `GET /api/v1/vouchers/suppliers/overview` — id/name/phone, confirmed/draft counts, confirmed grand total, last confirmed date.
- `GET /api/v1/vouchers/suppliers/:id/insights?from&to&includeDrafts` — supplier, range, KPIs, monthly/daily, deductions, agents, confidence; 404 unknown; 400 invalid range.
- `GET /api/v1/suppliers/profiles`, `GET/PATCH /api/v1/suppliers/profiles/:supplierId` — profile defaults/upsert; validation.

## UI
- Lightweight SVG `Sparkline`, `BarChart`, `Donut` in `@farmer/ui`; `role="img"` + hidden data tables; token colors; dark mode; reduced motion.
- Warm editorial system, fluid layout, 44px targets, empty/loading/error states.

## Out of scope
Supplier portal/login, payments/settlements, item-level insights (no item names), exports, forecasting, notifications, supplier name editing.

## Versioning / log
Module semver `0.1.0`; product `VERSION` stays `1.0.3.0`. Add a retroactive `1.0.1.3` entry under the existing v1.0.1.x app log; state VERSION/tags unchanged.

## UI refinement (final, D-077)
- Supplier list mirrors the voucher ledger: `All / Active / No receipts` segment, search-with-icon,
  letter-group headers, monogram avatars, net-income rows and `Active` / `No receipts` chips.
- Supplier dashboard is income-first: net income hero, avg per voucher, gross/deductions secondary,
  income-per-voucher chart. The top-deductions chart is removed from the dashboard and remains on
  Insights.
- Insights monthly income and income-per-voucher use `TimeSeriesChart`: year/month labels,
  hover/tap values, date brush + zoom in/out/reset, auto daily detail for ≤62-day windows,
  monthly otherwise. Per-voucher data uses the existing vouchers list (100-voucher cap).
- `@farmer/ui` adds `SearchInput`; `BarChart` uses group semantics, hover/tap selection and 44px
  dense bars; `Sparkline`/`Donut` expose hidden data tables; feature-local `TimeSeriesChart` +
  `RangeBrush`.
- No API/schema/security change; product VERSION/tags unchanged.
