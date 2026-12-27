# Voucher UI cleanup (under v1.0.2.10)

- Date: 2026-12-27
- Decision: D-069
- Scope: voucher detail/edit confidence presentation and Drafts bulk toolbar visibility
- Version: current `1.0.2.10` line; `VERSION`/tags unchanged.

## Changes

- Manual vouchers: no empty confidence panel in detail or edit.
- Legacy AI vouchers: one compact muted “AI confidence unavailable” line instead of a bordered empty card.
- Drafts bulk Approve all/Reject all toolbar renders only when more than one draft matches; single-draft cards keep their own actions.
- AI-scored vouchers retain the confidence panel/badge.
- `Button` is border-box; Review/Edit links are border-box; Remove item/deduction controls are 44px. Action rows no longer stretch to 62px.

## Verification

- Web suite: 62 passed; root 102 passed | 1 skipped; typecheck/lint/build green.
- Detail tests cover manual/no-card and AI confidence; list tests cover multi-draft bulk actions.
- Testbox `a2eefa9`: health/ready 200, bundle `index-hx2OcDOs.js`; browser screenshots at 390 confirm the cleaned list/detail/edit (`docs/execution/journal/screenshots/voucher-ui-{list,detail,edit}.png`).
- Live audit after deploy: list/search/status/Filters/Approve/Reject/Load more controls are 44px; detail Edit/Delete are 44px; no horizontal overflow or console errors.
- Cleanup: host images 3.293 GB; registry 319.1 MB; retained `a2eefa9`, `48a3a8c`, `2917afa`; volumes untouched.

## Notes

- A single draft keeps only its card actions; the bulk toolbar returns when 2+ drafts match.
- AI-scored vouchers keep the confidence panel; legacy AI shows one muted line; manual vouchers show neither.
