# P15 — Extraction confidence + bulk draft review (retroactive v1.0.2.9)

- Completed: 2026-12-27
- Commits: `76dff0b..fedddab` (T01–T06 + review/follow-up fixes) + docs follow-up
- Decisions: D-065 (confidence), D-066 (bulk actions)
- Addendum: `docs/superpowers/specs/2026-12-27-confidence-bulk-review-addendum.md`
- Verification: root **99 passed | 1 skipped**; ui **19**; web **60**; typecheck/lint **0**; api/web builds **0**; Playwright **11/11**; testbox `fedddab` health/ready 200, version `1.0.3.0`, bundle `index-DYsDOXVo.js`.
- Summary: calibrated per-field AI confidence stored on voucher meta and shown in review/detail/list; Drafts tab Approve all/Reject all for current filters with partial-failure reporting and soft-delete reject; batch results Remove all issues clears failed/duplicate/possible items so only processed drafts reach review.

## Interfaces produced/changed

- `ExtractionRawConfidence {field, score}`; `ExtractionConfidence {overall, fields}`; `buildConfidence(...)`; `PROMPT_VERSION='vouchers-extract-v2'`.
- Migration `m_vouchers_0004_extraction_confidence.sql`: `extraction_confidence numeric(4,3)`, `field_confidence jsonb`.
- `VoucherDetailDto.confidence`, `VoucherListItemDto.extractionConfidence`.
- `POST /api/v1/vouchers/bulk-actions` → `{action, matched, succeeded, failed[]}`; cap 200; idempotency-key aware.
- Web `bulkAction(...)`; `ConfidencePanel`/`ConfidenceBadge`.

## Verification

- Full gates: root 24 files / 99 passed | 1 skipped; ui 19; web 60; typecheck/lint; api/web builds.
- E2E (fresh Postgres + fake AI + Vite + Chromium, 390×844): **11/11** — bulk scan, flow/confidence/detail, visual duplicate, bulk approve→reject, ERP settings + upload cap. Screenshots at 390/1280 committed.
- Testbox `localhost:5000/farmerapp:fedddab` deployed with uploads volume; migration 0004 applied; settings max 100 saved then restored 25; confidence columns present.
- Real Gemini smoke: scan `IMG-20241207-WA0019` → voucher 202, overall confidence **0.988** with per-field scores; draft deleted.
- Bulk smoke on testbox: 2 drafts approved, 2 rejected (soft-deleted), 0 remaining matching drafts.
- Cleanup: host images 3.292 GB; registry 319.1 MB; retained `fedddab`, `a8e7fff`, `4e947cc`; volumes untouched.

## Calibration

- Fake fixture overall ≈0.92 (panel), real Gemini smoke 0.988; deterministic caps only apply to uncertain/derived/missing fields. Confidence remains advisory and never blocks confirm.

## Review fixes

- Bulk errors now show the server message (e.g. >200 “narrow the filters”) instead of the generic validation copy; UI test added.
- Settings hydrate local state once, so saving General no longer resets unsaved Vouchers input; cross-panel test added.
- Bulk success invalidates `['voucher']` detail queries; System shows “Unavailable” when the modules query fails; only `VALIDATION_ERROR` bypasses the friendly copy; `DEFAULT_BULK_MAX_ITEMS` exported.
- Follow-up: `Remove all issues (N)` in batch results clears failed/duplicate/possible items locally; a batch of only issues returns to the add screen. E2E bulk step and CapturePage test cover it.

## Concerns

- Real model scores are self-reported and can be confident; deterministic caps and validation warnings remain the safety net. Expand monitoring/backlog P13-F1/P13-F4.
- Bulk actions cap at 200 matching drafts with a narrowing error; no undo for reject-all beyond soft-delete/DB restore.
- Exact Compose E2E/backup wrappers remain D-011; podman-remote topology used.
- `VERSION`/`APP_VERSION` stay `1.0.3.0`; no new tag.
