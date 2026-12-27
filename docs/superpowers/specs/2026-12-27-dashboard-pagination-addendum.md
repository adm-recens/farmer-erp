# Dashboard pagination + filtered summary addendum (v1.0.2.10, retroactive)

- Date: 2026-12-27
- Decision: D-067
- Applies to: Dashboard list/summary, vouchers summary query
- Version: recorded retroactively as `1.0.2.10`; `VERSION` stays `1.0.3.0`; no tag.

## Normative changes

1. **Dashboard pagination**
   - The confirmed voucher list starts at the latest 25 rows and fetches pages from the server:
     `status=confirmed&limit=<pageSize>&page=<page>` plus the active range/search.
   - Page size accepts integers `1..100` (default 25); invalid input resets to the last valid size.
   - Previous/Next controls and `N vouchers · Page X of Y` are shown; page resets to 1 on range,
     search or page-size changes; out-of-range pages clamp after data loads.

2. **Search + summary**
   - Dashboard free-text search is server-side (`q`) with the existing 2-character minimum and
     search-enabled setting; it no longer filters only the loaded page client-side.
   - `GET /vouchers/summary` accepts optional `q` with the same supplier/number/date matching and
     ignores it when the search setting is disabled. The dashboard fetches the base summary plus a
     filtered summary while searching, so “Filtered to N of M” remains range-wide.
   - Deduction breakdown uses the same filtered voucher set.

3. **Versioning**
   - Changelog entry is retroactive `1.0.2.10`; `VERSION`/tags do not change.
