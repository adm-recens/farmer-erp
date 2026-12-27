# Spec Addendum — Unified Single/Bulk Receipt Scan (v1.0.1.0)

- Date: 2026-12-26
- Status: Approved for implementation (user-confirmed 2026-12-26)
- Iteration: **v1.0.1.0** (product versioning `MAJOR.MINOR.PATCH.BUILD`)
- Normative base: `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md`
- Precedence: base spec > this addendum > plans > packets. This addendum amends only the scan capture UX and scan hardening; all other contracts are unchanged.

## 1. Problem

Receipts arrive in WhatsApp as multiple images. v1 required downloading and scanning one image at a time through `/capture`. Users need to select many receipts at once, have them processed concurrently, and review the resulting drafts.

## 2. Scope (v1.0.1.0)

- The existing **Scan voucher** entry (Dashboard header + empty-state link) now accepts **one or many** receipts. Page/CTA copy becomes **“Scan receipts”**.
- Selection uses the OS multi-select picker (`<input type="file" multiple>`) plus the existing single-photo camera capture. Camera captures append to the same queue.
- Batch limit: **25 receipts** (`BULK_MAX_ITEMS`), chosen so it can be raised later with a one-line change plus `SCAN_RATE_LIMIT_PER_MIN` adjustment.
- Processing is **client-driven**: the browser reuses the existing `POST /api/v1/vouchers/scan` endpoint for each receipt with a bounded concurrency of **2** requests. The server’s existing `Semaphore` continues to gate AI by `AI_CONCURRENCY`.
- Each successful receipt creates a **draft voucher** (existing `scanVoucher` pipeline). No auto-confirm.
- Adaptive single behaviour: exactly one receipt selected → success navigates to `/vouchers/:id/edit?created=1` (preserves v1.0.0.0 flow). Two or more → stay on `/capture` and show a results summary.
- Failed receipts are individually retryable with a stable per-item `Idempotency-Key`; failures also offer **“Enter manually with this photo”** using `details.imageId` when the server stored the image.
- Duplicate outcomes (`DUPLICATE_IMAGE`, `DUPLICATE_VOUCHER`) are shown as “Already added” and link to the existing voucher when `existingVoucherId` is present.
- Offline: starting is disabled; if connectivity drops mid-batch, dispatch pauses and the user resumes explicitly when back online.
- The page warns before reload/close while processing; completed drafts persist and appear under the Drafts tab.

## 3. Explicitly out of scope

- WhatsApp/PWA Web Share Target (requires HTTPS + installed PWA; current production is LAN HTTP).
- `.zip` upload/extraction.
- A server-persisted batch/job table, background worker, or durable queue.
- Batch cancellation/abort of in-flight scans.
- Auto-confirm or bulk confirm.
- A dedicated batch-history/review screen (drafts remain reviewable via the existing list).

## 4. Security & hardening

- **No new public surface:** no endpoints, tables, migrations, or workers. Bulk actions are multiple authorized calls behind the existing PIN cookie gate.
- **Scan rate limit:** new `SCAN_RATE_LIMIT_PER_MIN` config (default **120**, env-only) applied to `POST /api/v1/vouchers/scan` with a `RATE_LIMITED` error envelope. 25 items at concurrency 2 stay well below it.
- **Idempotency:** one stable `Idempotency-Key` per queued item; retries reuse it so a lost response cannot create a second draft.
- **Duplicate-image race:** concurrent identical uploads must not 500 on the `images.sha256` unique index. On unique violation, re-query by sha and continue dedupe; include `existingVoucherId` in the scan-path `DUPLICATE_IMAGE` details.
- **Server-authoritative validation:** magic-byte type, dimensions, and `UPLOAD_MAX_BYTES` are unchanged; client-side resize is not a security control.
- **Client limits:** 25 items, 10 MB per source file, JPEG/PNG/WebP, max 2 concurrent decodes/uploads, object URLs revoked; EXIF stripped by canvas re-encode.
- **Privacy:** AI processing remains disclosed/accepted (AC-06); no filenames or image bytes are logged.

## 5. UX acceptance

- Selecting 1 receipt behaves like v1.0.0.0 on success (opens edit).
- Selecting 2–25 receipts shows per-item status, an overall `completed/total` progress indicator, and a results summary with “Review N drafts”.
- Invalid type, oversize, duplicate selection, and >25 selection are rejected/skipped with clear text; the first 25 are kept.
- Status is conveyed by text and colour; all controls are ≥44 px; progress exposes `role="progressbar"`; updates are announced via `aria-live="polite"`; reduced-motion is respected.
- The existing single-scan E2E flow remains green with updated “Scan receipts” copy.

## 6. Requirement mapping

| Area | Requirements |
|---|---|
| Scan / drafts / duplicates / images | FR-01, FR-09, FR-10, BR-07, BR-08 |
| Capture UX | FR-14, QR-04 |
| Security / config | SR-01, SR-04, PR-03 |
| API envelopes / idempotency | IR-01, IR-04 |
| E2E / verification | QR-05, QR-06 |
