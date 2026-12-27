# Dashboard + Vouchers search alignment (v1.0.2.8)

- Date: 2026-12-27
- Scope: Unified free-text search on Dashboard and Vouchers; Dashboard summary alignment; 2-character minimum; date matching; no-match guidance.
- Decision: `docs/execution/decisions.md` D-061.
- Status: implemented and verified locally; testbox deploy recorded below.
- Release: tagged `v1.0.2.8` on release commit `30197c0`; merged to local `main` (`64192e0`). Remote push handed to the human because the devbox has no credentials (TB-04).

## Changes

- Both searches match **supplier name**, **voucher number**, and **voucher date** only. Dates match
  the displayed `DD/MM/YYYY` form and the API `YYYY-MM-DD` form. Agent remains a dedicated filter
  on the Vouchers page; notes/agent are no longer part of free-text `q`.
- Both searches require **2 trimmed characters**. One character leaves results unfiltered and shows
  `Type at least 2 characters to search.`
- Dashboard Summary derives Vouchers, Total qty, Gross, Deductions, and Grand total from the
  filtered rows (`sumMoney`) and shows `Filtered to N of M vouchers · Show all`.
- No-match `EmptyState` on both screens names the supported fields and offers `Clear search`.
- Vouchers search is debounced and updates `q` only at 2+ characters; `q` is removed below 2.
- Backend `GET /api/v1/vouchers?q=` now matches supplier name, voucher number, and date; it no
  longer matches agent names or notes.

## Verification (host npm, D-011 adapter)

- `npm test -w @farmer/web -- src/features/dashboard/DashboardPage.test.tsx src/features/vouchers/VoucherListPage.test.tsx` → 2 files / 8 passed.
- `npm test -w @farmer/web` → 11 files / 45 passed.
- API suite (`TEST_DATABASE_URL=<farmer_test> npm test -- modules/vouchers/test/api.test.ts`) → 11 passed.
- Root suite (`TEST_DATABASE_URL=<farmer_test> npm test`) → 19 files / 64 passed | 1 live-AI skipped.
- `npm run typecheck` → 0 (6 workspaces).
- `npm run lint` → 0.
- `npm run build -w @farmer/web` and `npm run build -w @farmer/api` → 0.

## Testbox deploy

- Image `localhost:5000/farmerapp:30197c0` built/pushed; `testbox-app` recreated with the
  `testbox-uploads` volume on `labpc-net`, `0.0.0.0:8080→3000`.
- `/healthz` → `{"status":"ok"}`; `/readyz` → `{"status":"ready"}`; footer asset contains `1.0.2.8`.
- API spot checks (`GET /api/v1/vouchers?q=`):
  - `TK` → 106 (supplier)
  - `71` → 1 (voucher number)
  - `26/12/2026` → 1 (printed date)
  - `2026-12-26` → 1 (ISO date)
  - `AHMED` → 0 (agent text no longer matched)
  - `NO-SUCH` → 0

## Known limits / follow-ups

- The dashboard still loads up to 100 confirmed vouchers per range and filters client-side
  (TB-01). When searching, the derived Summary inherits that cap; server-side `q` + summary
  aggregation remains the fix for larger datasets.
- Single-character voucher numbers cannot be searched (2-character minimum, per product request).
