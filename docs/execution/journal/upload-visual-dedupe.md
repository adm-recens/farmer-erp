# P13 — Server-side visual duplicate detection (v1.0.3.0)

- Completed: 2026-12-27
- Commits: `62bb091..b828821` (T01–T06 + review fixes) + docs follow-up
- Decision: D-063; spec addendum `docs/superpowers/specs/2026-12-27-upload-visual-dedupe-addendum.md`
- Verification: root **88 passed | 1 skipped**; ui **18**; web **49**; typecheck/lint **0**; api/web builds **0**; Playwright **9/9** (8 existing + re-encoded visual duplicate); testbox `b828821` health/ready 200, bundle `index-CUpcZ-jA.js`, version `1.0.3.0`.
- Summary: every new image gets a server-computed `dhash64-v1` hash + bands; exact SHA remains the fast path; visual matches on active vouchers are blocked at ≤6, possible at 7–10 with an explicit `allowPossibleDuplicate` override, allowed above; batch/single/manual UI links the existing voucher; legacy images are backfilled.

## Interfaces produced/changed

- `modules/vouchers/backend/phash.ts`: `PHASH_ALGO='dhash64-v1'`, `computePhash(bytes)`, `hammingDistanceHex(a,b)`.
- `duplicate.ts`: `decidePhash(distance, block, warn)`.
- `images` columns: `phash`, `phash_algo`, `phash_b0..b3`, `phash_computed_at`; partial band indexes.
- `repo.findImageCandidatesByBands`, `repo.findClosestActiveImage`, `repo.listImagesMissingPhash`.
- `storeImage(bytes, filename, { allowPossibleDuplicate })`; `scanVoucher(..., { allowPossibleDuplicate })`.
- Error `POSSIBLE_DUPLICATE_IMAGE` (409); duplicate details `{existingVoucherId, existingVoucherNo, existingVoucherDate, existingSupplierName, match, distance?}`.
- Config `IMAGE_PHASH_BLOCK_DISTANCE=6`, `IMAGE_PHASH_WARN_DISTANCE=10`.
- Web `uploadImage/scanImage` accept `{allowPossibleDuplicate}`; Capture UI offers **Open voucher / Scan anyway**.
- Backfill: `backfillPhashes(ctx)`, `node dist/reindex-phash.js`.

## Calibration

Distances measured on the 7 fixtures: same photo re-encoded/resized = 1; minimum different-fixture distance = 9 (214 vs 240); most others 13–43. Block ≤6 is safe on fixtures; the 7–10 possible band can flag similar distinct receipts, which the override handles.

## Testbox deploy

- Image `localhost:5000/farmerapp:b828821` (review-fixed) built/pushed; `testbox-app` recreated with `--env-file /workspace/testbox/app.env` and `-v testbox-uploads:/data/uploads` on `labpc-net`.
- `/healthz` 200, `/readyz` ready; settings `searchEnabled:true`; served bundle `index-CUpcZ-jA.js`.
- Visual duplicate smoke (real data): re-encoded copy of voucher `71`'s image → `409 DUPLICATE_IMAGE`, `match:visual`, `distance:4`, correct voucher id/number/date/supplier. No image stored.

## Backfill

- First run on `69df8a1`: `scanned 137, updated 115, failed 22`; rerun with the fixed cursor (`batchSize` boundary): `scanned 22, updated 0, failed 22` (exit 1 by design); no re-scan loop.
- Remaining 22 null hashes are the known legacy rows whose files are missing (D-054); exact-SHA and post-AI voucher checks still protect them. No files fabricated.
- Verify command: `select count(*) filter (where phash is null) from mod_vouchers.images` → `22` (all missing-file legacy rows).

## Cleanup / retention

- Host images 4.052 GB → 3.293 GB; dangling/build cache pruned; E2E temp images removed.
- Registry 432.3 MB → 319.2 MB; retained tags `b828821`, `52f9741`, `69df8a1`; `fb9ec2d`/`30197c0` removed earlier with dry-run-first GC.
- Volumes untouched (`devbox_pgdata`, `testbox-uploads`, `devbox_registrydata`).
- App data: no deletion; soft-deleted vouchers and missing legacy files retained by policy.

## Minor findings / backlog

- P13-F1 duplicate-attempt analytics (existing voucher, distance, source, time).
- P13-F2 per-uploader identity/attribution requires accounts/RBAC.
- P13-F3 client-side preflight to avoid uploading a visually duplicate photo.

## Review fixes (review `P13.md`)

- Backfill cursor now carries full-precision `uploaded_at::text`; `batchSize:1` missing-file test proves no infinite loop/re-scan. Exported `IMAGE_CANDIDATE_LIMIT` is shared by the repository and service guarantee check.
- Added tests: override/header cannot bypass the block band; header path parsed; concurrent near-identical variants both 409; all-pairs fixture minimum distance 9; b1/b2 band matching; manual duplicate banner includes the voucher date.
- Hash-failure log narrowed to filename/error code; backfill log narrowed to image id/storage key/code; cursor uses explicit `to_char(... USOF)`; possible duplicates excluded from progress-complete and shown as `need review`.
- Calibration text reconciled in plan/spec/decision; warn=10 intentionally flags the closest distinct pair (distance 9) as possible/override.

## Concerns

- Exact Docker/Compose E2E/backup wrappers remain unexecuted in the devbox (D-011); equivalent podman-remote topology passed 9/9.
- Full-scan SQL (`bit_count`) is used when band candidates are insufficient; revisit LSH/partitioning if image counts grow far beyond the current testbox.
- Backfill reports known missing-file rows as failures; deployment accepted that documented state.
