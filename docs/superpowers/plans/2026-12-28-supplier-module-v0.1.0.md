# Supplier Module v0.1.0.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to execute task-by-task. Steps use checkbox syntax.

**Goal:** Internal supplier intelligence: suppliers list, supplier dashboard, editable profile/details, and receipt insights with lightweight SVG charts.

**Architecture:** Thin `modules/suppliers` owns `mod_suppliers.supplier_profiles` and supplier pages. Vouchers owns receipts and exposes supplier overview/insights APIs. No portal, no read model, no cross-module table reads.

**Tech Stack:** React/Vite, Express, Postgres, `@farmer/ui`, `@farmer/core`, `@farmer/shared`, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-28-supplier-module-v0.1.0-addendum.md`

## Global Constraints
- Branch `build/v1`; base `5a5bfbb`; never implement on `main`.
- Module semver `0.1.0`; kernel `^1.0.0`; dependsOn `vouchers`.
- Product `VERSION` stays `1.0.3.0`; no tag. App log under v1.0.1.3 (retroactive).
- No new npm dependencies; no chart library; no portal; no read model/event changes.
- Reuse `@farmer/ui` tokens/components; supplier backend owns only `mod_suppliers`; supplier frontend consumes vouchers HTTP contracts.
- Money is decimal strings; dates ISO. Mobile-first 390/1440, dark mode, 44px targets, reduced motion.
- Tests: backend integration with `TEST_DATABASE_URL`; web jsdom; build/lint/typecheck.
- Commits end with `[SUP-TNN]`; implementer report + reviewer verdict per task.

## Review Focus
1. Zero receipts: empty states, no NaN/divide-by-zero.
2. Drafts-only: confirmed KPIs zero; includeDrafts changes charts; no status leakage.
3. Invalid/from>to range: 400 or empty state, never 500.
4. Large series/many labels: top-N caps, wrapping, accessible tables.
5. Cross-supplier isolation: every query scoped by supplier id.

## Tasks
1. Spec addendum, D-076, module skeleton + profile migration.
2. Supplier profile API (GET/PATCH) + tests.
3. Vouchers supplier overview endpoint + tests.
4. Vouchers supplier insights endpoint + tests.
5. `@farmer/ui` SVG charts (Sparkline/BarChart/Donut) + tests.
6. Supplier frontend shell, suppliers list, nav, registry + tests.
7. Supplier dashboard + details pages + tests.
8. Supplier insights page + charts + tests.
9. Voucher detail supplier link + module-enabled hook + polish.
10. App log v1.0.1.3, journal, full verification, screenshots.

## Prompt Pack
- Controller: read AGENTS/PROTOCOL/state/decisions/plan; use subagent-driven-development; fresh implementer + reviewer per task; sequential only.
- Implementer: read brief; exact values; TDD; commit `[SUP-TNN]`; report; no subagents.
- Reviewer: brief + report + review package; spec + quality verdicts; findings with file:line.
- Final review: whole branch against plan/spec; isolation, no portal, dark/responsive, a11y, evidence.

## Verification
```bash
TEST_DATABASE_URL=… npm test -- modules/suppliers/test modules/vouchers/test/api.test.ts
npm run test -w @farmer/web
npm run build -w @farmer/web
npx eslint apps/web/src packages/ui/src modules/suppliers modules/vouchers/backend modules/vouchers/test
npm run typecheck -w @farmer/web
```

## Post-plan refinements (2026-12-28, D-077)
- Supplier list aligned with the voucher ledger (segment, letter groups, monograms, net income).
- Dashboard income-first; top-deductions chart moved off the dashboard.
- Insights monthly + per-voucher `TimeSeriesChart` with year/month labels, hover/tap values,
  date brush, zoom in/out/reset, auto daily/monthly.
- Review P16-T01 approved at `8ef3174`; product VERSION/tags unchanged.
