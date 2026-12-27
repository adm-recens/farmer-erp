# Plan 13 — Server-side visual duplicate detection (v1.0.3.0)

- Date: 2026-12-27
- Branch: `build/v1`
- Iteration: **v1.0.3.0**
- Requirements: FR-05, FR-08, FR-11, QR-03, QR-04, NR-03
- Decision: D-063
- Spec addendum: `docs/superpowers/specs/2026-12-27-upload-visual-dedupe-addendum.md`

**Goal:** Detect reused receipt photos across all users/devices before AI extraction by storing a
perceptual hash on each image and matching near-duplicates against images attached to active
vouchers.

**Architecture:** Server computes a 64-bit difference hash (`dhash64-v1`) with `sharp` in
`storeImage`, before bytes are persisted. Four 16-bit bands index candidate images; Hamming distance
is evaluated in JS. Exact SHA-256 stays the first fast path; the existing post-AI
`DUPLICATE_VOUCHER` check remains the final authority for the same receipt photographed twice.

**Tech Stack:** TypeScript, Express, PostgreSQL, `sharp`, React/TanStack Query.

**Spec:** `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md` plus the addendum above.

## Global Constraints

- **No schema break:** forward-only migration `m_vouchers_0003_image_phash.sql`; checksum guard must pass.
- **Formats unchanged:** JPEG/PNG/WebP only; upload max stays `UPLOAD_MAX_BYTES` (10 MB default).
- **Server authoritative:** visual hashes are computed server-side; never trust a client hash.
- **Only active vouchers count:** near matches compare against images linked to `deleted_at IS NULL` vouchers.
- **Thresholds:** `IMAGE_PHASH_BLOCK_DISTANCE=6`, `IMAGE_PHASH_WARN_DISTANCE=10` defaults, env-configurable; block ≤ block distance, possible in `(block, warn]`, allow above warn.
- **Exact SHA behavior unchanged:** reused image rows with no active voucher remain reusable; exact active duplicates keep `DUPLICATE_IMAGE`.
- **Fail open on hash errors:** a valid image whose hash cannot be computed is stored with `NULL` hash and a warning log; upload must not fail because dedupe metadata failed.
- **No content leakage:** never log image bytes, receipt text, or secrets; log only ids, match kind and distance.
- **D-011 adapter:** run tests with host npm against `farmer_test`; exact Compose commands remain a recorded concern until a Docker/Compose host runs them.
- **Commits:** conventional, ending `[P13-Txx]`; version docs only in the final task.
- **Version:** `1.0.3.0` in `VERSION`, `CHANGELOG`, `README`, `packages/shared/src/constants.ts`.

## Review Focus

1. Same receipt photographed twice (different bytes) must still return `DUPLICATE_VOUCHER` with the existing voucher link after extraction.
2. Distinct receipts with similar layouts must not be silently blocked; the possible-duplicate path must require an explicit override.
3. A copied/renamed/recompressed/resized copy of the same photo must be detected despite a different SHA-256.
4. Legacy rows with missing hashes or files must not break uploads; backfill must be idempotent and report leftovers.
5. Two users uploading near-identical photos concurrently must not produce a 500; voucher uniqueness remains the final guard.

---

### Task 1: Perceptual hash service (dHash64)

**Files**
- Create: `modules/vouchers/backend/phash.ts`
- Create: `modules/vouchers/test/phash.test.ts`
- Modify: `modules/vouchers/package.json` (add `sharp`), `package-lock.json`

**Interfaces**
- Produces: `PHASH_ALGO = 'dhash64-v1'`; `computePhash(bytes: Buffer): Promise<{ hex: string; bands: [number, number, number, number] }>`; `hammingDistanceHex(a: string, b: string): number`.
- Hex is 16 lowercase hex characters (64 bits). Bands are unsigned 16-bit integers split from that hex in order.

**Requirements**
1. Decode with `sharp(bytes, { limitInputPixels: 40_000_000 })`, auto-orient EXIF (`.rotate()`), grayscale, resize to 9×8 with `fit: 'fill'`, read raw pixels.
2. For each of 8 rows, compare the 8 adjacent pixel pairs; set bit when `left > right`; emit 16 hex chars.
3. `hammingDistanceHex` validates 16-char hex inputs and counts differing bits.
4. Tests: hash length/format; stable across two calls; a re-encoded (JPEG q60) and a resized (60%) variant of `fixtures/receipts/IMG-20240426-WA0033.jpg` has distance ≤ 4; distinct fixtures have distance ≥ 9 (measured minimum 9; the default warn band may flag the closest pair); band values equal the four hex chunks.
5. If decoding fails, throw `AppError('INVALID_IMAGE', 'Could not compute perceptual hash')`.

**Verification**
- `npm test -- modules/vouchers/test/phash.test.ts`
- `npm run typecheck -w @farmer/module-vouchers`
- `npm run lint`

---

### Task 2: Migration + repository candidate lookup

**Files**
- Create: `modules/vouchers/migrations/m_vouchers_0003_image_phash.sql`
- Modify: `modules/vouchers/backend/repository.ts`
- Create/modify test: `modules/vouchers/test/phash-repository.test.ts` (or extend `api.test.ts` helpers)
- Modify: `modules/vouchers/test/helpers.ts` only if a helper is required

**Interfaces**
- Produces: `ImageCandidateRow = { imageId: string; phash: string; voucherId: string; voucherNo: string; voucherDate: string; supplierName: string }`; `findImageCandidatesByBands(client, bands: readonly [number, number, number, number], limit = 200): Promise<ImageCandidateRow[]>`.
- Changes: `findActiveVoucherByImage` returns `{ id, voucherNo, voucherDate, supplierName } | undefined`; `insertImage` accepts `phash`, `phashAlgo`, `bands`.

**Requirements**
1. Migration adds nullable `phash text`, `phash_algo text`, `phash_b0..b3 integer`, `phash_computed_at timestamptz` to `mod_vouchers.images`, plus partial B-tree indexes on each band where `phash IS NOT NULL`.
2. Candidate query joins `images → vouchers (deleted_at IS NULL) → suppliers`, filters `phash IS NOT NULL`, matches any band (`OR`), orders by `images.uploaded_at ASC`, and limits to `limit`.
3. Exact-image lookup returns voucher number/date/supplier for richer duplicate details; existing exact behavior must remain.
4. Tests: migrate applies and columns/indexes exist; candidate query ignores soft-deleted vouchers; matches each band; excludes null hashes; respects the limit.

**Verification**
- `npm test -- modules/vouchers/test/phash-repository.test.ts`
- `npm test -- packages/core/test/migrations.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 3: Duplicate policy, service and API

**Files**
- Create: `modules/vouchers/backend/duplicate.ts`
- Modify: `packages/core/src/config.ts`, `packages/core/test/config.test.ts`
- Modify: `packages/shared/src/errors.ts`, `apps/web/src/api/errors.ts`
- Modify: `modules/vouchers/backend/service.ts`, `backend/routes.ts`, `backend/extraction/scan.ts`, `contracts.ts`
- Tests: `modules/vouchers/test/duplicate.test.ts`, `modules/vouchers/test/api.test.ts`

**Interfaces**
- Produces: `PHASH_BLOCK_DISTANCE`, `PHASH_WARN_DISTANCE` on `AppConfig`; `decidePhash(distance: number, block: number, warn: number): 'block' | 'possible' | 'none'`.
- Changes: `storeImage(bytes, filename?, opts?: { allowPossibleDuplicate?: boolean })`; `scanVoucher(..., opts?: { allowPossibleDuplicate?: boolean })`.
- Error details: `{ existingVoucherId, existingVoucherNo, existingVoucherDate, existingSupplierName, match: 'image' | 'visual', distance? }`.
- New error code: `POSSIBLE_DUPLICATE_IMAGE` (409).

**Requirements**
1. Config keys `IMAGE_PHASH_BLOCK_DISTANCE` and `IMAGE_PHASH_WARN_DISTANCE`, integers 0–64, defaults 6 and 10; reject block > warn.
2. `storeImage`: exact SHA fast path unchanged; for new bytes compute pHash, fetch candidates, choose the smallest Hamming distance; `≤ block` throws `DUPLICATE_IMAGE`; `(block, warn]` throws `POSSIBLE_DUPLICATE_IMAGE` unless `allowPossibleDuplicate`; otherwise store bytes and insert hash/bands.
3. Blocked images are rejected before `storage.put`; no orphan files.
4. `POST /api/v1/images` and `POST /api/v1/vouchers/scan` accept `allowPossibleDuplicate=1` (query) or `X-Allow-Possible-Duplicate: 1` (header); only the possible band is overridable.
5. Hash failures log a warning with image id/filename only and continue with a null hash.
6. Tests: decision thresholds; visual duplicate 409 with details; possible 409 then override 201; distinct image 201; exact duplicate unchanged; soft-deleted voucher ignored; manual image endpoint visual duplicate; same-receipt-different-photo still `DUPLICATE_VOUCHER`; concurrent near uploads do not 500.

**Verification**
- `npm test -- modules/vouchers/test/duplicate.test.ts modules/vouchers/test/api.test.ts packages/core/test/config.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 4: Web duplicate UX

**Files**
- Modify: `apps/web/src/features/vouchers/api.ts`, `ScanQueue.tsx`, `CapturePage.tsx`, `VoucherForm.tsx`
- Tests: `apps/web/src/features/vouchers/CapturePage.test.tsx`, `VoucherForm.test.tsx`

**Interfaces**
- Changes: `scanImage(blob, filename, idempotencyKey, signal?, opts?: { allowPossibleDuplicate?: boolean })`; `uploadImage(file, filename?, opts?: { allowPossibleDuplicate?: boolean })` append `allowPossibleDuplicate=1`.
- `BulkItemStatus` adds `'possible-duplicate'`; items may carry `allowPossibleDuplicate?: boolean`.

**Requirements**
1. `DUPLICATE_IMAGE` and `DUPLICATE_VOUCHER` render “Already added” with an **Open voucher** link when `existingVoucherId` is present.
2. `POSSIBLE_DUPLICATE_IMAGE` renders “Looks like voucher N (supplier, DD/MM/YYYY) already exists” with **Open voucher** and **Scan anyway**.
3. **Scan anyway** resets that item to `queued`, issues a fresh idempotency key, sets `allowPossibleDuplicate`, and processes only that item; success clears the flag.
4. Single-receipt duplicate cards and manual-photo duplicate banners include the existing-voucher link; keep accessible names and existing tests.
5. Batch summary counts possible duplicates separately; progress counts them as terminal only after user choice? They remain actionable until resolved.
6. Tests: possible-duplicate actions; override request includes `allowPossibleDuplicate=1`; manual duplicate shows link; existing duplicate link still works.

**Verification**
- `npm test -w @farmer/web -- src/features/vouchers/CapturePage.test.tsx src/features/vouchers/VoucherForm.test.tsx`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 5: pHash backfill command

**Files**
- Create: `modules/vouchers/backend/phashBackfill.ts`
- Create: `apps/api/src/reindex-phash.ts`
- Modify: `Dockerfile.testbox` (build + ship the reindex entry)
- Create: `modules/vouchers/test/phash-backfill.test.ts`
- Modify: `docs/operations/testbox-deploy.md`, `docs/operations/testbox-maintenance.md`
- Modify: `modules/vouchers/backend/repository.ts` (list null-hash rows)

**Interfaces**
- Produces: `backfillPhashes(ctx: { db: Db; storage: StorageService; logger: Logger }, opts?: { batchSize?: number }): Promise<{ scanned: number; updated: number; failed: number }>`.
- CLI: `node dist/reindex-phash.js` using the normal `DATABASE_URL`, `UPLOAD_DIR`, `LOG_LEVEL`.

**Requirements**
1. Idempotent batches (`batchSize` default 50) over `images WHERE phash IS NULL ORDER BY uploaded_at`; read bytes from storage, compute hash, update hash/algo/bands/computed_at.
2. Missing/corrupt files are logged with id/storage key only; leave row null; return `failed` count and exit non-zero when failures remain.
3. A second run after success scans 0.
4. Dockerfile.testbox builds `dist/reindex-phash.js` alongside the server; runtime already copies `dist`.
5. Ops docs: deploy order (boot migration → reindex → verify `phash IS NULL = 0`) and the exact `podman exec` command.
6. Test: temp DB + storage with two images; backfill hashes both; rerun no-op; missing file reported.

**Verification**
- `npm test -- modules/vouchers/test/phash-backfill.test.ts`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/api`

---

### Task 6: Release 1.0.3.0, verification, deploy and backfill

**Files**
- `VERSION`, `CHANGELOG.md`, `README.md`, `packages/shared/src/constants.ts`
- `apps/web/e2e/flow.spec.ts` (add a visual-duplicate case)
- `docs/execution/journal/upload-visual-dedupe.md`
- `docs/execution/tasks/P13-T06.report.md`

**Requirements**
1. Version docs → `1.0.3.0`; changelog describes server pHash, thresholds, override, backfill.
2. Full gates: root + ui + web tests, typecheck, lint, api/web builds.
3. E2E 8/8 at 390×844 plus a visual-duplicate case using a re-encoded fixture variant.
4. Build/deploy testbox image with the uploads volume; run `node dist/reindex-phash.js`; verify `phash IS NULL = 0` and health/ready.
5. Smoke with real AI: original receipt creates a draft; a resized/re-encoded variant returns visual duplicate with the existing voucher link; distinct fixture succeeds; delete the smoke drafts.
6. Retention: keep the new tag + previous two; run host/registry cleanup per the maintenance runbook without touching volumes.
7. Record verification, reclaim sizes, retained tags and the backfill result in the journal.

**Verification**
- `npm run lint`; `npm run typecheck`; `npm test`; `npm run test -w @farmer/ui`; `npm run test -w @farmer/web`
- `npm run build -w @farmer/api`; `npm run build -w @farmer/web`
- Playwright E2E 8/8 + visual duplicate
- testbox `/healthz`, `/readyz`, backfill output, duplicate smoke evidence

---

## Plan 13 Acceptance Checklist

- [ ] Every uploaded image gets a server-computed dHash64-v1 and bands; legacy images are backfilled.
- [ ] Copied/renamed/re-encoded/resized duplicates are blocked with an existing-voucher link.
- [ ] Near-but-uncertain matches require an explicit override; distinct receipts proceed.
- [ ] Exact SHA and post-AI voucher identity behavior is unchanged.
- [ ] Hash/backfill failures never break uploads; remaining null hashes are reported.
- [ ] Web shows actionable duplicate cards for batch, single scan and manual upload.
- [ ] Tests, E2E, typecheck, lint and builds pass; v1.0.3.0 deployed and backfilled on testbox.
