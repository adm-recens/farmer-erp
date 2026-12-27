# Visual duplicate verification — dHash256 (recorded under v1.0.2.6)

- Date: 2026-12-27
- Decision: D-068; addendum `docs/superpowers/specs/2026-12-27-image-phash256-addendum.md`
- Status: implemented and verified locally; deploy/backfill recorded below.

## Why

Live testbox analysis (152 active hashed images) showed 78 distinct voucher pairs inside the
64-bit dHash block band (≤6) and hundreds more in the possible band. Layout-similar receipts were
being marked “already present” before AI. dHash64 is too coarse for this domain.

## Changes

- Migration `m_vouchers_0005_image_phash256.sql`: `phash256`, `phash256_algo`, `phash256_bands integer[]`, partial GIN index.
- dHash256 (`dhash256-v1`, 17×16) computed at upload/backfill; 16×16-bit bands.
- Candidate retrieval uses GIN band overlap + SQL `bit_count` distance; no full-table scan.
- Config: `IMAGE_PHASH256_BLOCK_DISTANCE=12`, `IMAGE_PHASH256_WARN_DISTANCE=15`.
- Backfill extended to fill 256-bit hashes; legacy 64-bit fields retained.
- Exact SHA and post-AI voucher identity unchanged; high-confidence visual block remains non-overridable.

## Verification

- Targeted: 47 tests passed; full root **102 passed | 1 skipped**, ui 19, web 62; typecheck/lint/builds green.
- Testbox `2917afa`: health/ready 200; bundle `index-CnE2WJdc.js`; migration 0005 columns present.
- Backfill: scanned 186, updated 164, failed 22 (known missing legacy files); 152 active images now have 256-bit hashes.
- Live calibration after backfill: **zero distinct pairs at distance ≤15**; minimum distinct distance **25**. Same-photo fixture variants measure 5–9 on dHash256.
- Smoke: a distinct fixture scan succeeded (voucher 202, confidence 0.999) and was deleted; a distinct existing fixture reached AI and returned `DUPLICATE_VOUCHER` (no visual false block). A heavily resized copy of an existing stored image measured distance 23 and was allowed pre-AI (exact SHA and post-AI identity remain the fallback); this is the accepted safety trade-off to avoid false blocks.
- Cleanup: host images 3.858 GB → 3.293 GB; registry 390.6 MB → 319.4 MB; retained `2917afa`, `6bf8b45`, `37c2e5d`; volumes untouched.

## Follow-up

- P13-F5: investigate a second similarity stage (e.g. SSIM/embedding) for heavily recompressed same-photo copies beyond dHash256 without reintroducing false positives.

