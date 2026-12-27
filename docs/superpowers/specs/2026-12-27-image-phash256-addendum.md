# Visual duplicate verification addendum — dHash256 (recorded under v1.0.2.6)

- Date: 2026-12-27
- Decision: D-068
- Applies to: image dedupe, image pHash storage, upload/scan paths, backfill
- Version: recorded in the `1.0.2.6` changelog/About entry as requested; visual dedupe itself shipped in 1.0.3.0. `VERSION` remains `1.0.3.0`; no tag.

## Normative changes

1. **Hashes**
   - Existing 64-bit dHash remains stored for compatibility/rollback but is no longer the decision hash.
   - New `images.phash256 text` (`dhash256-v1`, 64 hex), `phash256_algo`, `phash256_bands integer[]`.
   - dHash256: EXIF auto-orient → grayscale → 17×16 resize → 256 adjacent-pixel comparisons.
   - The 256 bits are split into **16 × 16-bit bands**. A GIN index on `phash256_bands` provides
     candidate lookup; there is no full-table distance scan.

2. **Candidate lookup and policy**
   - Query candidates with `phash256_bands && incoming_bands` (GIN), active vouchers only, compute
     `bit_count(bit(256) XOR bit(256))` in SQL, order by distance and limit 1.
   - Salary: hard block `≤ IMAGE_PHASH256_BLOCK_DISTANCE` (default **12**); possible
     `≤ IMAGE_PHASH256_WARN_DISTANCE` (default **15**) with explicit override; otherwise allow.
   - Keeping the possible threshold below 16 guarantees any true near-match shares at least one
     band; the measured minimum distinct-voucher distance is 23 and same-photo variants 5–9.
   - Exact SHA-256 remains a hard block; post-AI supplier/number/date duplicate remains final.
   - Images without `phash256` skip the visual gate until backfilled. Hash failures are fail-open.

3. **Backfill**
   - `reindex-phash.js` fills `phash256`, algorithm and bands for rows where `phash256 IS NULL`,
     using resumable keyset batches; missing files stay null and are reported.

4. **Configuration**
   - Replace 64-bit thresholds with `IMAGE_PHASH256_BLOCK_DISTANCE=12` and
     `IMAGE_PHASH256_WARN_DISTANCE=15` (0–256).
