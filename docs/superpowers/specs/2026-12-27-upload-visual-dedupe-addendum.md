# Upload visual duplicate detection addendum (v1.0.3.0)

- Date: 2026-12-27
- Decision: D-063
- Applies to: vouchers images, upload/scan APIs, capture UI, ops backfill
- Version: `1.0.3.0`

## Normative changes

1. **Image metadata**
   - `mod_vouchers.images` gains nullable `phash text`, `phash_algo text`,
     `phash_b0..b3 integer`, `phash_computed_at timestamptz`.
   - Algorithm `dhash64-v1`: EXIF auto-orient, grayscale, 9×8 resize, 64 adjacent-pixel
     comparisons, 16 lowercase hex characters. Bands are the four 16-bit chunks.
   - Existing images are backfilled by `node dist/reindex-phash.js`; rows whose file is missing
     stay null and are reported.

2. **Server duplicate detection**
   - Exact SHA-256 remains the first fast path and keeps current reuse/`DUPLICATE_IMAGE` behavior.
   - For new bytes, `storeImage` computes the hash before persisting and compares against images
     linked to active (`deleted_at IS NULL`) vouchers, using band-indexed candidates.
   - Calibration: re-encoded/resized copies measure 1; the minimum measured distinct-fixture distance is 9.
   - Distance policy: `≤ IMAGE_PHASH_BLOCK_DISTANCE` (default 6) → `409 DUPLICATE_IMAGE`;
     `(block, IMAGE_PHASH_WARN_DISTANCE]` (default 10) → `409 POSSIBLE_DUPLICATE_IMAGE`;
     above → proceed. Blocked/possible matches are not stored.
   - `allowPossibleDuplicate=1` (query or `X-Allow-Possible-Duplicate: 1`) bypasses only the
     possible band, never the block band.
   - Duplicate details carry `existingVoucherId`, `existingVoucherNo`, `existingVoucherDate`,
     `existingSupplierName`, `match` (`image` or `visual`) and `distance` when visual.
   - A valid image whose hash cannot be computed is stored with a null hash and a warning log;
     dedupe never blocks uploads because metadata computation failed.
   - This does not replace the post-AI `DUPLICATE_VOUCHER` check; two different photos of the same
     receipt are still caught by supplier + voucher number + date.

3. **UI**
   - Duplicate cards always link the existing voucher.
   - Possible duplicates require an explicit **Scan anyway** action; batch, single scan and manual
     upload paths show the same information.

4. **Operations**
   - Testbox deploy runs the backfill after the migration and verifies `phash IS NULL = 0`.
   - Image retention/garbage collection remains governed by
     `docs/operations/testbox-maintenance.md`.

5. **Non-goals**
   - No per-uploader identity/attribution (shared PIN installs remain anonymous).
   - No duplicate-attempt analytics table in this iteration; only decision logs.
   - No client-trusted hash and no pre-upload dedupe endpoint.
