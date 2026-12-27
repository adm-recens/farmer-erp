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

## Verification (local)

- `npm test -- phash phash-repository phash-backfill api config` → 47 passed.
- Typecheck/lint green.
- Deployment/backfill/calibration pending below.
