# P14 — ERP settings + voucher upload count (retroactive v1.0.1.2)

- Completed: 2026-12-27
- Commits: `279035b..<docs>` (T01–T04)
- Decision: D-064; addendum `docs/superpowers/specs/2026-12-27-erp-settings-upload-addendum.md`
- Verification: root **89 passed | 1 skipped**; ui **19**; web **61**; typecheck/lint **0**; api/web builds **0**; testbox `f275c1e` health/ready 200 with `voucherMaxUploadItems:25` and the About section in the bundle.
- Summary: configurable 1–100 upload cap (default 25) applied client-side; Settings rebuilt as a compact ERP page with General/Vouchers/Modules/System/About, per-section saves, curated feature history, and a cleaner sliders nav icon.

## Interfaces produced/changed

- `CoreSettings.voucherMaxUploadItems: number` (1–100, `voucher_max_upload_items`).
- `@farmer/ui` `SettingRow({label, description?, htmlFor?, control, stacked?})`.
- Settings sections `general|vouchers|modules|system`, reflected in `?section=`.
- Capture passes `maxItems` to `ScanQueue` (default 25 on settings failure).

## Verification

- `npm test` → 23 files / 89 passed | 1 skipped; ui 19; web 61.
- `npm run typecheck`, `npm run lint`, api/web builds → 0.
- Testbox `f275c1e` deployed with uploads volume; settings endpoint returns `voucherMaxUploadItems:25`; About/Feature history present in the served bundle.
- Visual screenshots at 390/1280 captured in the P15 E2E pass under `docs/execution/journal/screenshots/erp-settings-mobile.png` and `erp-settings-desktop.png`.

## Follow-up additions

- About panel lists the high-level feature history for every product line (current, released, retroactive), sourced from `apps/web/src/features/settings/featureNotes.ts`.
- Settings nav icon changed from the crowded gear path to a simpler sliders glyph; desktop/mobile screenshots refreshed.
- `VERSION`/tag unchanged.

## Concerns

- Exact Compose gates remain D-011; host npm adapter used.
- `SettingRow` is a shared UI primitive but settings-specific composition remains local to the page.
- P14 testbox `4bdd321` was intermediate; final `f275c1e` includes settings, About and P15.
