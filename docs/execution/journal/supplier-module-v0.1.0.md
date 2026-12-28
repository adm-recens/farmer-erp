# Supplier Module v0.1.0.0 — internal insights (D-076)
- Completed: 2026-12-28
- Branch: build/v1
- Verification:
  - `TEST_DATABASE_URL=… npm test -- modules/suppliers/test modules/vouchers/test/api.test.ts` → 32 passed.
  - `npm run test -w @farmer/web` → 71 passed.
  - `npm run build -w @farmer/web` → exit 0.
  - `npx eslint apps/web/src packages/ui/src modules/suppliers modules/vouchers/backend modules/vouchers/test` → exit 0.
  - `npm run typecheck -w @farmer/web` → exit 0.
- Summary:
  - New thin `modules/suppliers` (0.1.0, dependsOn vouchers): `mod_suppliers.supplier_profiles`, profile GET/PATCH, suppliers list/dashboard/details/insights pages, Suppliers nav.
  - Vouchers adds supplier overview and insights endpoints (KPIs, monthly/daily, deductions, agents, confidence).
  - `@farmer/ui` adds Sparkline/BarChart/Donut with accessible data tables; voucher detail links supplier name when enabled.
- Interfaces: `SupplierOverviewDto`, `SupplierInsightsDto`, `SupplierProfileDto`; `GET /vouchers/suppliers/overview`, `GET /vouchers/suppliers/:id/insights`, `GET/PATCH /suppliers/profiles/:supplierId`.
- Decisions: D-076; addendum `docs/superpowers/specs/2026-12-28-supplier-module-v0.1.0-addendum.md`.
- App log: retroactive `1.0.1.3`; VERSION/tags unchanged.
- Next: enable `suppliers` in testbox/prod `ENABLED_MODULES`; deploy preview.

## Deploy evidence
- Testbox image: `localhost:5000/farmerapp:suppliers-5a5bfbb-4`; `ENABLED_MODULES=vouchers,suppliers`; `/healthz` ok.
- Verified `/api/v1/modules` includes suppliers (0.1.0); `/vouchers/suppliers/overview` and `/suppliers/:id/insights` return data.
- Screenshots: suppliers list, dashboard, details, insights (light/dark) at 1440 and 390; profile seeded for ABH.

## UI refinement — ledger-aligned list + interactive income charts
- Supplier list: All/Active/No receipts segment, letter groups, monogram avatars, net-income rows.
- Dashboard: income-first hero, income-per-voucher chart, top-deductions chart removed.
- Insights: monthly income + income-per-voucher `TimeSeriesChart` with year/month labels, hover/tap values, date brush, zoom in/out/reset, auto daily/monthly.
- Verification: web tests 73/73; build, eslint, typecheck clean.
