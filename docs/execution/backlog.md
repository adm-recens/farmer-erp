# Execution Backlog

Out-of-scope findings, minor review items, and ideas discovered during execution. Do not expand current task scope; add here.

Format: `- [ ] <ID/source> — <description> (added YYYY-MM-DD, task <ID>)`

## Open
- [ ] P1-T01-M1 — `apps/api/build.mjs` sets `packages: 'external'`; may fail to resolve workspace TS sources (`@farmer/core`/`@farmer/shared` main→`./src/index.ts`) at runtime once `src/` exists. Revisit/bundle during P1-T10 build verification. (added 2026-12-26, task P1-T01)
- [ ] P1-T03-M1 — `packages/shared/src/dates.ts:18` destructures `iso.split('-')` under `noUncheckedIndexedAccess`; safe because `isValidIsoDate` precedes it, but a non-null assertion or explicit guard would document the invariant. (added 2026-12-26, task P1-T03)
- [ ] P1-T06-M1 — `packages/core/src/auth.ts` uses a static PIN salt (`farmerapp-pin-salt-v1`); consider a per-install random salt for low-entropy PINs. (added 2026-12-26, task P1-T06)
- [ ] P1-T06-M2 — `auth.ts` `verifyPin` omits an explicit length guard before `timingSafeEqual` (safe today: fixed 32-byte digests). (added 2026-12-26, task P1-T06)
- [ ] P1-T06-M3 — `auth.ts` HMAC compare returns early on length mismatch (no practical leak; signature length fixed). (added 2026-12-26, task P1-T06)
- [ ] P1-T06-M4 — Add auth tests for `SESSION_SECRET<32` throw, tampered-signature rejection, and no-secret `verifySessionToken`→null. (added 2026-12-26, task P1-T06)
- [ ] P1-T07-M1 — Outbox packet test does not exercise retry/backoff or `start`/`stop` lifecycle; add coverage in a later hardening task. (added 2026-12-26, task P1-T07)
- [ ] P1-T07-M2 — `events.ts` `processBatch` `processed` counter includes failed events; consider counting only successfully processed. (added 2026-12-26, task P1-T07)
- [ ] P1-T08-M1 — Module registry packet tests do not cover duplicate-id, dependsOn, prefix-regex, or handler-registration guards; add coverage in a later hardening task. (added 2026-12-26, task P1-T08)
- [ ] P1-T09-M1 — `/readyz` does not verify migrations-applied (defers to boot fail-fast per packet/spec); consider adding a readiness migration check in a later hardening task. (added 2026-12-26, task P1-T09)
- [ ] P1-T11-M1 — README "same container-based checks" wording is slightly inaccurate (CI omits `npm run test -w @farmer/web`); align README with CI or add the web test to CI. (added 2026-12-26, task P1-T11)
- [ ] P2-T01-M1 — `m_vouchers_0001_init.sql` uses `NOT NULL DEFAULT ''` for notes/address/phone vs spec nullable text; functionally equivalent for these text fields, revisit if spec requires NULL. (added 2026-12-26, task P2-T01)
- [ ] P2-T02-M1 — `signedDecimalStringSchema` regex is unsigned (name vs behavior); clarify/rename or allow sign if needed. (added 2026-12-26, task P2-T02)
- [ ] P2-T02-M2 — domain compares item `amount` as strings (exact); consider documenting that amounts must be normalized decimal strings. (added 2026-12-26, task P2-T02)
- [ ] P2-T02-M3 — add negative-case tests for contract schemas (unknown fields, bad decimals/dates). (added 2026-12-26, task P2-T02)
- [ ] P2-T03-M1 — image test only covers PNG-accept + unsupported-text; add jpeg/webp magic, sha256Hex, too-small, and corrupt-image tests. (added 2026-12-26, task P2-T03)
- [ ] P2-T04A-M1 — create-time `calc.warnings` (ITEM_AMOUNT_ADJUSTED/TOTAL_QTY_MISMATCH/GROSS_TOTAL_MISMATCH) are discarded because `buildDetail` recomputes without `printed`; merge `res.calc.warnings` into create responses (mostly scan-flow, decide in P3-T01). (added 2026-12-26, task P2-T04A)
- [ ] P2-T04A-M2 — scan-path `DUPLICATE_IMAGE` omits `existingVoucherId` details (unlike storeImage/createManual); add details per spec §5.5/§7 in P3-T01. (added 2026-12-26, task P2-T04A)
- [ ] P2-T04B-M1 — `api.test.ts` omits the explicit `not GRAND_TOTAL_MISMATCH` negative assertion for fixture 214; add it. (added 2026-12-26, task P2-T04B)
- [ ] P3-T01-M1 — `normalizeExtraction` may produce duplicate `uncertainFields` entries when the raw response already lists a field that normalization also flags; dedupe. (added 2026-12-26, task P3-T01)
- [ ] P3-T02-M1 — `createGeminiExtractor` accepts an unused `timeoutMs` (timeout is applied by the scan orchestrator); remove or use it. (added 2026-12-26, task P3-T02)
- [ ] P3-T03-M1 — packet-mandated `linkExtractionRunToVoucher` is exported but unused (scan inserts success run with voucher_id directly); remove or use. (added 2026-12-26, task P3-T03)
- [ ] P3-T03-M2 — scan orchestrator swallows failed-run audit insert errors (`.catch(() => undefined)`); consider logging. (added 2026-12-26, task P3-T03)
- [ ] P3-T03-M3 — `withTimeout` rejects but does not cancel the underlying extractor promise; consider AbortSignal. (added 2026-12-26, task P3-T03)
- [ ] P4-T01-M1 — `Sheet`/`ImagePreview` lack Escape-to-close and focus trap; add for a11y. (added 2026-12-26, task P4-T01)
- [ ] P4-T01-M2 — React Router v6 future-flag warnings in tests (non-failing); silence via future flags when convenient. (added 2026-12-26, task P4-T01)
- [ ] P4-T02-M1 — `enabledNavItems` test uses a single item (does not exercise the sort branch); add a multi-item sort assertion. (added 2026-12-26, task P4-T02)
- [ ] P4-T04-M1 — Dashboard drafts query lacks loading/error rendering; P4-T04-M2 Custom range doesn't resync from/to; P4-T04-M3 implicit-any `let body`. (added 2026-12-26, task P4-T04)
- [ ] P4-T05A-M1 — `uploadImage` drops `error.code` (throws plain Error); P4-T05A-M2 duplicate banner uses plain text (no existingVoucherId link); P4-T05A-M3 `void register/errors` lint workaround. (added 2026-12-26, task P4-T05A)
- [ ] P4-T05B-M1 — manual-fallback photo upload is not offline-gated; P4-T05B-M2 synthetic ApiError normalization (acceptable); P4-T05B-M3 fallback test doesn't click through. (added 2026-12-26, task P4-T05B)
- [ ] P4-T06A-M1 — delete mutation doesn't invalidate `['vouchers']`; P4-T06A-M2 lookup/settings queries lack loading/error UI; P4-T06A-M3 supplier filter unwired in tests; P4-T06A-M4 raw qty display; P4-T06A-M5 duplicated StatusBadge. (added 2026-12-26, task P4-T06A)
- [ ] P4-T06B-M1 — Settings modules query lacks empty-state; P4-T06B-M2 VoucherEditPage settings query lacks loading/error; P4-T06B-M3 unused `apps/web/src/App.tsx`. (added 2026-12-26, task P4-T06B)
- [ ] P5-T01-M1 — fixture deduction label `Comm @ ? 4.00 %` differs from spec prose `Comm @ 4.00 %` (kept verbatim from plan/fake; labels unasserted). (added 2026-12-26, task P5-T01)
- [ ] P5-T02-M1 — duplicate-scan UI lacks an "existing voucher" link and `DUPLICATE_IMAGE` details carry no existing id (E2E asserts message text only; P4 gap). (added 2026-12-26, task P5-T02)
- [ ] P5-T02-M2 — `apps/web/vite.config.ts` allowedHosts hardcodes `e2e-web`; consider an env-driven allow-list. (added 2026-12-26, task P5-T02)
- [ ] P5-T04-M1 — release signoff: re-run literal `docker compose` E2E/backup commands, manual 390×844 browser/SW smoke, and ARM64 E2E policy on a Docker host (D-011 devbox limitations). (added 2026-12-26, task P5-T04)
- [ ] TB-01 — Dashboard high-level table fetches up to 100 confirmed vouchers per range and sorts/searches client-side; add server pagination/load-more and use server-side `q` for large datasets. (added 2026-12-26, post-release)
- [ ] TB-02 — `daily`/`monthly`/`deductionsByLabel` remain in the summary API but are no longer used by the dashboard; keep for compatibility or remove in a future API version. (added 2026-12-26, post-release)
- [ ] TB-03 — Single-port testbox image + `/healthz` smoke is not in CI; add a job to build `Dockerfile.testbox` and verify health (prod images are covered by the existing build step). (added 2026-12-26, post-release)
- [ ] TB-04 — Agent `git push` blocked: remote is SSH and devbox has no key/credential helper; document/provision an SSH deploy key or HTTPS PAT workflow for automated pushes. (added 2026-12-26, post-release)
- [ ] TB-05 — Testbox uploads are ephemeral (`/data/uploads` inside the container); add a volume if test uploads must survive redeploys. (added 2026-12-26, post-release)
- [ ] TB-06 — AI models vary in availability (503/429); consider a configurable fallback model list and surface provider errors distinctly in the scan UI. (added 2026-12-26, post-release)

## Closed / Duplicate / Won't do
- [x] P4-T04-M2 — Custom range did not resync `from`/`to`; fixed during dashboard range rework (D-045).
- [ ] (no other closed items)
