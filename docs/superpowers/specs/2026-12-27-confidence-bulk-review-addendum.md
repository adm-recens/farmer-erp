# Extraction confidence + bulk draft review addendum (v1.0.2.9, retroactive)

- Date: 2026-12-27
- Decisions: D-065 (confidence), D-066 (bulk actions)
- Applies to: AI extraction, voucher schema/DTOs, review/detail/list UI, drafts bulk actions
- Version: recorded retroactively as `1.0.2.9`; `VERSION` stays `1.0.3.0`; no tag.

## Normative changes

1. **Confidence extraction**
   - Prompt/schema `vouchers-extract-v2` adds per-field scores as `confidence: [{field, score}]`.
   - Normalizer clamps scores to `0..1`, caps uncertain fields at `0.4`, derived grand total at `0.6`,
     missing core fields at `0`, and uses `0.8` for present fields when the model omits a score.
   - Overall is a weighted score (header fields 1 each, printed grand total 2, item/deduction averages 1),
     rounded to 3 decimals. Confidence is advisory and never blocks extraction or confirmation.

2. **Voucher meta**
   - `vouchers.extraction_confidence numeric(4,3)` and `field_confidence jsonb` are nullable; scan-created
     drafts store the snapshot, manual/legacy vouchers stay null, updates preserve the snapshot.
   - Detail exposes `confidence: {overall, fields} | null`; list exposes `extractionConfidence: number | null`.
   - UI labels it “AI extraction confidence — captured at extraction”.

3. **Bulk draft actions**
   - `POST /api/v1/vouchers/bulk-actions` accepts `{action: approve|reject, q?, from?, to?, agentId?, supplierId?}`.
   - Forces `status=draft`, ignores `q` when search is disabled, respects the 200-match cap (400 with
     `{matched, max}` above it), and processes each voucher in its own transaction with existing
     audit/event behavior. Reject is soft-delete.
   - Returns `{matched, succeeded, failed:[{id,voucherNo,code,message}]}`; partial success is valid.
   - Drafts tab shows count-aware Approve all / Reject all with confirmation; failures are surfaced.
