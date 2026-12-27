# ERP settings + voucher upload-count addendum (v1.0.1.2, retroactive)

- Date: 2026-12-27
- Decision: D-064
- Applies to: core settings API, Settings page, Capture queue
- Version: recorded retroactively as `1.0.1.2`; `VERSION` stays `1.0.3.0`; no tag.

## Normative changes

1. **Upload setting**
   - `CoreSettings.voucherMaxUploadItems` is an integer `1..100`, default `25`, persisted at
     `core.settings.voucher_max_upload_items`.
   - `PATCH /api/v1/settings` rejects values outside the range or non-integers with `400 VALIDATION_ERROR`.
   - The setting limits client-side selection and queue size only. The scan API remains one image per
     request; `SCAN_RATE_LIMIT_PER_MIN` (120) and server upload limits are unchanged.
   - Capture falls back to 25 while settings are loading or unavailable.

2. **Settings page**
   - Sections: General (timezone, currency, rounding tolerance, search), Vouchers (max receipts per
     upload, module name/version), Modules (read-only), System (app version, auth mode, module count,
     logout when PIN is required).
   - Wide layout: compact section rail + dense content panel inside the existing 720px shell. Phones:
     a four-option segmented control. Per-section Save for General and Vouchers.
   - Dense `SettingRow` rows with label/description left and control right; 44px controls, no horizontal
     scroll at 390px.

3. **Versioning**
   - Changelog entry is retroactive `1.0.1.2`; `VERSION`, `APP_VERSION`, README version and tags do not change.
