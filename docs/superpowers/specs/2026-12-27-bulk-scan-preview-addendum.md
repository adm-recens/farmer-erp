# Addendum — Bulk scan/review UX + draft receipt previews

- Date: 2026-12-27
- Decisions: D-074, D-075
- Scope: UI + additive image thumbnail API; no schema/security change; VERSION/tags unchanged (1.0.3.0).

## Bulk scan/review
- Running/paused extraction uses a sticky `ActionBar` with aggregate status, progress, and Resume.
- When done, a sticky bar shows “N to review” and the primary **Review N drafts**; the done card keeps
  Retry / Remove all issues / Scan more.
- Route changes reset scroll to the top, so the Drafts list opens with the bulk toolbar visible.
- `ConfirmDialog` supports `confirmVariant`: approve confirmations are primary green; reject/delete
  confirmations are danger red. Single list Approve remains one-tap.

## Draft receipt previews
- `GET /api/v1/images/:id/thumb?w=160` (clamp 80–640) resizes with `sharp` (EXIF rotate, no
  enlargement) to WebP q70 and sets `Cache-Control: private, max-age=86400, immutable`.
- Draft rows with an image show a 44×56 lazy thumbnail. Desktop hover shows a 480px preview; click
  or tap opens the original full-screen. Confirmed rows and rows without images are unchanged.
- `ImagePreview` gains `previewSrc`, `fullSrc`, and `lazy`; the full image is only fetched on click.
