# P15 — Extraction confidence + bulk draft review (retroactive v1.0.2.9)

- Completed: 2026-12-27
- Commits: `76dff0b..4e947cc` (T01–T06 + review fixes) + docs follow-up
- Decisions: D-065 (confidence), D-066 (bulk actions)
- Addendum: `docs/superpowers/specs/2026-12-27-confidence-bulk-review-addendum.md`
- Verification: root **99 passed | 1 skipped**; ui **19**; web **59**; typecheck/lint **0**; api/web builds **0**; Playwright **11/11**; testbox `4e947cc` health/ready 200, version `1.0.3.0`, bundle `index-Dhj-RNyQ.js`.
- Summary: calibrated per-field AI confidence stored on voucher meta and shown in review/detail/list; Drafts tab Approve all/Reject all for current filters with partial-failure reporting and soft-delete reject.

## Interfaces produced/changed

- `ExtractionRawConfidence {field, score}`; `ExtractionConfidence {overall, fields}`; `buildConfidence(...)`; `PROMPT_VERSION='vouchers-extract-v2'`.
- Migration `m_vouchers_0004_extraction_confidence.sql`: `extraction_confidence numeric(4,3)`, `field_confidence jsonb`.
- `VoucherDetailDto.confidence`, `VoucherListItemDto.extractionConfidence`.
- `POST /api/v1/vouchers/bulk-actions` → `{action, matched, succeeded, failed[]}`; cap 200; idempotency-key aware.
- Web `bulkAction(...)`; `ConfidencePanel`/`ConfidenceBadge`.

## Verification

- Full gates: root 24 files / 99 passed | 1 skipped; ui 19; web 59; typecheck/lint; api/web builds.
- E2E (fresh Postgres + fake AI + Vite + Chromium, 390×844): **11/11** — bulk scan, flow/confidence/detail, visual duplicate, bulk approve→reject, ERP settings + upload cap. Screenshots at 390/1280 committed.
- Testbox `localhost:5000/farmerapp:4e947cc` deployed with uploads volume; migration 0004 applied; settings max 100 saved then restored 25; confidence columns present.
- Real Gemini smoke: scan `IMG-20241207-WA0019` → voucher 202, overall confidence **0.988** with per-field scores; draft deleted.
- Bulk smoke on testbox: 2 drafts approved, 2 rejected (soft-deleted), 0 remaining matching drafts.
- Cleanup: host images 7.046 GB → 3.292 GB; registry 390.6 MB → 319.2 MB; retained `4e947cc`, `ae932d9`, `4bdd321`; volumes untouched.

## Calibration

- Fake fixture overall ≈0.92 (panel), real Gemini smoke 0.988; deterministic caps only apply to uncertain/derived/missing fields. Confidence remains advisory and never blocks confirm.

## Review fixes

- Bulk errors now show the server message (e.g. >200 “narrow the filters”) instead of the generic validation copy; UI test added.
- Settings hydrate local state once, so saving General no longer resets unsaved Vouchers input; cross-panel test added.
- Bulk success invalidates `['voucher']` detail queries; System shows “Unavailable” when the modules query fails.

## Concerns

- Real model scores are self-reported and can be confident; deterministic caps and validation warnings remain the safety net. Expand monitoring/backlog P13-F1/P13-F4.
- Bulk actions cap at 200 matching drafts with a narrowing error; no undo for reject-all beyond soft-delete/DB restore.
- Exact Compose E2E/backup wrappers remain D-011; podman-remote topology used.
- `VERSION`/`APP_VERSION` stay `1.0.3.0`; no new tag.
