# Dashboard pagination + filtered summary (retroactive v1.0.2.10)

- Completed: 2026-12-27
- Commits: `13e98c8` + docs follow-up
- Decision: D-067; addendum `docs/superpowers/specs/2026-12-27-dashboard-pagination-addendum.md`
- Verification: root **100 passed | 1 skipped**; ui **19**; web **62**; typecheck/lint **0**; api/web builds **0**; Playwright **11/11**.
- Summary: Dashboard now fetches latest 25 confirmed vouchers by default with server-side pagination (page size 1–100, Previous/Next), server-side search, and range-wide filtered summary; summary API accepts `q`.

## Interfaces produced/changed

- Dashboard list: `status=confirmed&limit=<1..100>&page=<n>` + `from/to/q`.
- Dashboard page-size input (default 25, max 100), page reset on range/search/size changes.
- `GET /api/v1/vouchers/summary?q=` with supplier/number/date matching; ignores q when search is disabled.
- Deduction breakdown summary uses the same filtered voucher subquery.

## Verification

- Web Dashboard tests cover default 25, page 2 fetch, page-size 100, server search, filtered summary, no-match guidance, and search disabled.
- Full gates/E2E green; testbox deploy and cleanup recorded after deployment.
- Sorting remains page-local; the page size is a Dashboard control, not a persisted global setting.

## Concerns

- Table sorting sorts the current page only; server-side sort ordering is a future improvement.
- `VERSION`/tags unchanged (retroactive 1.0.2.10).
