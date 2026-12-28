# Changelog

All notable changes to this project are recorded here. Product versions use
`MAJOR.MINOR.PATCH.BUILD` (see `VERSION`).

## [1.0.3.0] — 2026-12-27

### Added
- Server-computed perceptual hash (`dhash64-v1`) and 16-bit bands on every uploaded image, with
  `sharp` decoding and partial band indexes.
- Visual duplicate detection across users/devices: recompressed or resized copies of a receipt
  photo are blocked before AI extraction with the existing voucher link.
- `POSSIBLE_DUPLICATE_IMAGE` (409) for near matches; the Capture UI offers **Open voucher** or
  **Scan anyway** (explicit override). Batch, single-scan and manual-photo paths link the voucher.
- Idempotent `dist/reindex-phash.js` backfill for existing images; testbox deploy runs it once.

### Changed
- `IMAGE_PHASH_BLOCK_DISTANCE` (default 6) and `IMAGE_PHASH_WARN_DISTANCE` (default 10) control
  the block/possible/allow bands.
- Duplicate error details now include voucher number/date/supplier and `match`/`distance`.
- Exact SHA-256 and post-AI `DUPLICATE_VOUCHER` behavior is unchanged; two different photos of the
  same receipt still resolve to the existing voucher after extraction.
- Vouchers list simplified (retroactive, UI only): count-only header, date-grouped ledger rows, and a
  single filter panel with a searchable supplier picker plus a from/to date range. Free-text search,
  the agent filter, and the money totals strip were removed; per-voucher row amounts remain. No API
  change (the list already accepts `supplierId`/`from`/`to`).
- Voucher detail and review/edit use a fluid, container-aware editorial layout: clamp/percentage and
  container-query sizing, a fluid receipt, and a warm editorial visual system scoped to vouchers
  (bone canvas, hairlines, serif display accents). Other pages keep their existing tokens.
- App-wide UI rewrap (retroactive, UI only): the warm editorial tokens moved to the global theme,
  spacing and shell are fluid (`clamp`/container queries), duplicated inline input/card styles were
  removed, Dashboard gained an editorial summary hero, Capture uses a sticky action bar, Settings
  has one responsive nav, and Auth/NotFound share the card and empty-state language.
- Dark mode: a System/Light/Dark switch in Settings → General, applied before first paint, with all
  overlays, shadows, inputs, and status colors tokenized for both themes.
- Bulk scan/review UX: sticky progress and Review bar, scroll-to-top on route change, and green
  approve / red reject-delete confirmations.
- Draft receipt previews: `GET /api/v1/images/:id/thumb` (WebP, cached) with lazy 160px thumbnails,
  480px hover previews, and the original only on click/tap; drafts only.
- `VERSION` and tags are unchanged.

## [1.0.2.10] — 2026-12-27 (retroactive)

### Added
- Server-side Dashboard pagination: latest 25 confirmed vouchers initially, Previous/Next and page
  count, with an enterable page size from 1 to 100.

### Changed
- Dashboard search now queries the server (2-character minimum, search setting respected) instead of
  filtering only the loaded page.
- Dashboard summary follows filtered results range-wide; `GET /vouchers/summary` accepts `q`.
- Rows-per-page control is integrated beside the Vouchers search box (`Rows … per page`).
- Voucher detail/edit no longer render an empty AI-confidence card for manual/legacy vouchers;
  legacy AI shows a compact muted note. The Drafts bulk toolbar appears only for 2+ drafts.
- Voucher action buttons and Remove controls use box-sized 44px targets; Review/Edit links no
  longer stretch the action rows.
- Dashboard confirmed-voucher table modernized: compact header/rows, linked voucher numbers, hover
  states, and a bordered surface that fits the app shell without horizontal clipping.

### Fixed
- Deduction breakdown summary respects the same free-text filter as the totals.

## [1.0.2.9] — 2026-12-27 (retroactive)

### Added
- Calibrated AI extraction confidence: per-field model scores with deterministic caps, a weighted
  overall score, and an “AI extraction confidence” panel/badge in review, detail and the draft list.
- Filtered bulk draft actions: **Approve all / Reject all** for the current Vouchers filters, with
  count-aware confirmation, per-item failure reporting and a 200-draft cap.
- Batch results **Remove all issues** clears failed, duplicate and possible-duplicate items so only
  processed drafts are passed to review/approval.

### Changed
- Vouchers store `extraction_confidence` and `field_confidence` at extraction; manual and legacy
  vouchers show “No AI confidence”. Later edits preserve the original snapshot.
- Bulk actions force draft status, respect the search-enabled setting, and keep each voucher’s
  existing audit/event/soft-delete behavior.
- Recorded retroactively in the 1.0.2 line; `VERSION` stays `1.0.3.0` and no release tag is created.

## [1.0.2.8] — 2026-12-27

### Added
- Dashboard and Vouchers free-text search both match supplier name, voucher number, and date in
  either `DD/MM/YYYY` or `YYYY-MM-DD`. An empty result names the supported terms and offers
  `Clear search`.

### Changed
- Both searches start at **2 characters**; one character shows `Type at least 2 characters to
  search.` and leaves results unfiltered.
- Dashboard Summary follows the active search: KPIs are derived from the filtered rows and a
  `Filtered to N of M vouchers · Show all` status explains the change.
- Vouchers free-text search no longer matches agent names or notes; agent remains a dedicated
  filter in the filter sheet.

### Fixed
- Dashboard search no longer leaves the Summary showing unfiltered range totals beside a
  filtered voucher list.
- Vouchers search now finds vouchers by printed date (`DD/MM/YYYY`) as well as ISO date.

## [1.0.2.7] — 2026-12-26

### Fixed
- Review/Edit fields no longer overlap: grid cells and `Field` use `min-width: 0` with box-sizing,
  so long agent names/addresses/phones stay inside their columns.

### Changed
- Reviewer workspace: the original receipt is always available — a persistent side panel on wide
  screens and a prominent, larger top card on phones (tap/hover to zoom).
- Compact reviewer editors: supplier-first grouping, label-full-width deductions with Rate/Amount
  side by side, elevated sticky Save/Confirm with an unsaved-changes hint.
- Consistency pass: Dashboard uses a segmented range control, flat summary grid, flat draft notice
  and list-style mobile rows; Settings and Capture use flat sections and segmented controls.

## [1.0.2.6] — 2026-12-26

### Fixed
- Visual duplicate verification upgraded to 256-bit dHash with 16-band GIN lookup and
  calibrated 12/15 thresholds, eliminating false “already present” blocks on similar receipts
  (recorded retroactively here; the visual feature itself shipped in 1.0.3.0).

### Changed
- Voucher duplicates are identified by **supplier + voucher number + date** (forward-only migration
  `m_vouchers_0002_supplier_unique.sql`); the same number may repeat for other suppliers or dates.
- Removed the cross-date `POSSIBLE_DUPLICATE_VOUCHER` warning ("Voucher number found on N other
  date(s)") — voucher numbers are reused across auction days and carry no cross-date meaning.
- Items, Deductions and Totals render as one flat ledger (hairline sections, no boxes), with totals
  in a compact grid and deductions shown as `−amount`.
- This release also carries v1.0.2.5's unlabeled-deduction fix to existing vouchers: empty labels
  render **Unlabeled** with no warning.

## [1.0.2.5] — 2026-12-26

### Changed
- Unlabeled deduction rows are treated as normal receipt data: shown as **Unlabeled** and no
  longer reported as an `UNLABELED_DEDUCTION` warning (removed from the API warning set and the
  review form).
- Vouchers list, detail, and review/edit received a clean, minimal refresh: type-scale/elevation
  tokens and shared `@farmer/ui` primitives, supplier-led headers, segmented status control,
  single-surface list rows with right-aligned tabular amounts and status chips, sectioned detail
  (items/deductions/totals/receipt), and compact sticky review actions.

## [1.0.2.4] — 2026-12-26

### Fixed
- Dashboard summary KPI values no longer overflow on narrow phones: the KPI grid is 2 columns
  on mobile, values scale with the viewport, and long amounts wrap instead of bleeding out.
- Voucher detail total rows wrap long amounts instead of overflowing.

## [1.0.2.3] — 2026-12-26

### Changed
- Cohesive mobile-first polish across the app: fixed/centered bottom navigation with SVG icons,
  route-derived AppBar titles, one page title per screen, safe-area/footer/toast spacing, responsive
  dashboard cards, 2×2 range controls, full-width mobile search, compact capture queue with a fixed
  extract bar, card-structured review form with sticky Save/Confirm, full-width settings/auth inputs,
  receipt card on detail, and global focus/press/link styling.

## [1.0.2.2] — 2026-12-26

### Changed
- The review/edit form now presents **Supplier** as the primary party first; voucher no/date follow,
  and **Agent details** are secondary/muted (still editable). Voucher cards and the detail header
  likewise emphasize supplier over agent.

### Added
- Hover the receipt thumbnail (desktop) to see a larger original image for validation; click/tap
  still opens the full-screen image. The review form shows a “Hover or tap to enlarge” hint.

## [1.0.2.1] — 2026-12-26

### Fixed
- Testbox receipt images now survive container recreation via the named `testbox-uploads` volume
  mounted at `/data/uploads` (previously every redeploy left DB image metadata pointing at missing
  files).
- Missing image content returns `404 NOT_FOUND` instead of a 500, and the UI shows an
  “Image unavailable” placeholder instead of a broken image.
- PWA app-shell navigation is now network-first with a versioned cache (`farmer-shell-v2`), so a
  redeploy is picked up instead of being hidden by an old service worker.

## [1.0.2.0] — 2026-12-26

### Added
- Draft cards in the Vouchers list now have one-tap **Approve** (confirm), confirm-guarded **Reject**
  (soft delete), and a **Review** edit link. Confirmed vouchers do not show draft actions.

### Changed
- Draft confirmation no longer requires opening the edit page; the existing edit flow remains available.

## [1.0.1.3] — 2026-12-28 (retroactive)

### Added
- Supplier module v0.1.0.0 (internal): suppliers list, supplier dashboard, editable profile/details,
  and receipt insights with lightweight SVG charts.
- Vouchers supplier overview and insights endpoints (`/vouchers/suppliers/overview`,
  `/vouchers/suppliers/:id/insights`) and `mod_suppliers.supplier_profiles` profile API.

### Changed
- Supplier names on voucher detail link to the supplier dashboard when the module is enabled.
- Supplier list aligned with the voucher ledger: All/Active/No receipts segment, letter-group headers,
  monogram avatars, net-income rows and status chips.
- Supplier dashboard is income-first (net income, avg per voucher, income-per-voucher chart); the
  top-deductions chart moved off the dashboard. Insights monthly and per-voucher charts now show
  year/month axes, hover/tap values, a date brush with zoom controls, and auto daily/monthly detail.
- `VERSION` and tags are unchanged.

## [1.0.1.2] — 2026-12-27 (retroactive)

### Added
- Voucher upload limit setting (1–100 receipts per capture batch, default 25), stored in core
  settings and applied by the capture queue.
- ERP-style Application Settings page: General / Vouchers / Modules / System with a compact
  section rail on wide screens and segmented navigation on phones.
- `@farmer/ui` `SettingRow` for dense label/description/control rows.
- Settings **About** section with a curated, versioned feature history (current/released/retroactive)
  for structural product development.
- Simpler sliders glyph for the Settings navigation icon.

### Changed
- Settings saves are per section (General, Vouchers); Modules and System are read-only, with app
  version, auth mode, enabled-module count and PIN-only logout.
- Recorded retroactively in the 1.0.1 line; `VERSION` stays `1.0.3.0` and no release tag is created.

## [1.0.1.1] — 2026-12-27 (retroactive)

### Added
- Global **Search** preference under Settings → Preferences, enabled by default, so the
  installation can turn in-app free-text search on or off.
- `@farmer/ui` `Switch` primitive with accessible `role="switch"` semantics.

### Changed
- When search is disabled, Dashboard and Vouchers hide their search boxes; a `?q=` on the
  Vouchers URL is removed and `GET /vouchers?q=` ignores free-text filtering.
- Recorded retroactively in the 1.0.1 line where it belonged; `VERSION` stays `1.0.2.8` and no
  release tag is created for this entry.

## [1.0.1.0] — 2026-12-26

### Added
- Unified single/bulk receipt scanning on `/capture`: select 1–25 receipts (gallery multi-select,
  camera, or desktop drop), process at concurrency 2 with per-item status, overall progress, a
  results summary, per-item retry, duplicate voucher links, and manual fallback with the same photo.
- Offline pause/resume while a batch is running; completed drafts remain in Drafts.
- `SCAN_RATE_LIMIT_PER_MIN` (default 120) for the scan endpoint; `@farmer/ui` `Progress` component.

### Changed
- “Scan voucher” entry copy is now “Scan receipts”. A single receipt still opens the edit page on
  success; two or more stay on the capture page with results.

### Fixed
- Concurrent identical image uploads dedupe safely on the `images.sha256` unique index instead of
  returning a 500.
- Scan-path `DUPLICATE_IMAGE` errors now include `existingVoucherId`.

### Security
- Per-IP scan rate limiting with a `RATE_LIMITED` envelope; per-item idempotency keys on retries;
  server-side magic-byte/dimension/size validation remains authoritative.

## [1.0.0.0] — 2026-12-26

- Initial release: kernel, vouchers domain/API, Gemini extraction, mobile PWA, E2E, hardening,
  testbox packaging. See `docs/execution/journal/`.
