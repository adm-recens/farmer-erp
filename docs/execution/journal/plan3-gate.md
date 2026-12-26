# Plan 3 Gate — AI Extraction Pipeline

- Date: 2026-12-26
- Branch: build/v1
- Controller: devbox-agent (D-011 runtime adapter)
- Scope: P3-T01, P3-T02, P3-T03 (all `done` in `docs/execution/state.json`)
- Result: **PASS (with documented Compose-only concerns; R-02 live smoke PASSED)**

## Completed tasks and commits

| Task | Title | Implemented | Reviewed |
|---|---|---|---|
| P3-T01 | Extraction types, prompt, JSON schema, normalizer, fake provider | 3cf746d | 3cf746d |
| P3-T02 | Gemini provider + provider selection | b98a2bc | b98a2bc |
| P3-T03 | Extraction runs repo + scan orchestrator + route + module wiring | 1e13438 | 1e13438 |

All tasks have a fresh-reviewer verdict `APPROVED` in `docs/execution/reviews/<ID>.md`.

## Gate verification evidence (D-011 adapted commands)

All commands from repo root. npm cache `--cache /tmp/npm-cache-farmer`; test DB `farmer_test` on `app-postgres` (derived from `$DATABASE_URL`; credentials never printed).

1. `npm ci --no-audit --no-fund --cache /tmp/npm-cache-farmer` → exit 0.
2. `npm run lint --cache /tmp/npm-cache-farmer` → exit 0.
3. `npm run typecheck --cache /tmp/npm-cache-farmer` → exit 0 (all workspaces incl. `@farmer/module-vouchers`).
4. `NODE_ENV=test AI_PROVIDER=fake MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-test-uploads TEST_DATABASE_URL=<derived farmer_test> npm test --cache /tmp/npm-cache-farmer` → exit 0; **Test Files 16 passed (16), Tests 48 passed | 1 skipped (49)**. The single skipped test is the env-gated live Gemini smoke; no network/AI used.
5. `npm run build -w @farmer/api --cache /tmp/npm-cache-farmer` → exit 0; `apps/api/dist/server.js` 75.4kb (extraction + Gemini provider bundled; `@google/genai` external).
6. `npm run build -w @farmer/web --cache /tmp/npm-cache-farmer` → exit 0.
7. `podman-remote build -f Dockerfile.api --target prod -t farmerapp-api:p3gate .` → exit 0.
8. `podman-remote build -f Dockerfile.web --target prod -t farmerapp-web:p3gate .` → exit 0.
9. Scan smoke (built artifact, `ENABLED_MODULES=vouchers`, PORT=3100):
   - `AI_PROVIDER=fake`: `GET /healthz` 200, `GET /readyz` 200; `POST /api/v1/vouchers/scan` (1×1 PNG) → **201** draft `source:ai`, totals `totalQty 8.00 / grossTotal 14580.00 / deductionsTotal 1956.60 / grandTotal 12624.00 / computedGrandTotal 12623.40 / roundingDelta 0.60`, warnings `UNLABELED_DEDUCTION`; `extraction_runs` has 1 **success** row (`provider=fake`, `model=fake-v1`, `prompt_version=vouchers-extract-v1`, `voucher_id` linked).
   - `AI_PROVIDER=disabled`: `POST /api/v1/vouchers/scan` → **503** `{"error":{"code":"AI_DISABLED","message":"AI extraction is disabled; use manual entry","requestId":...}}` (manual fallback path).
10. **R-02 live smoke (D-006) — PASSED** (recorded in `docs/execution/tasks/P3-T02.report.md` + `journal/P3-T02.md`): `LIVE_AI_TEST=1 LIVE_AI_IMAGE=<real fixture> GEMINI_MODEL=gemini-helium` → 4 passed (~29s), real receipt extracted (`isVoucher:true`). `@google/genai@3.12.0` types verified. `gemini-3.8-flash` returned a transient 503; `gemini-helium` succeeded. `GEMINI_MODEL` env-only.

## Plan 3 acceptance checklist → evidence

- Prompt/schema versioned `vouchers-extract-v1`, every attempt audited in `extraction_runs` — success/failed rows verified (scan tests + smoke).
- Gemini key/model env-only; disabled mode → 503 `AI_DISABLED` with manual fallback — disabled smoke + scan test case 5.
- Transient errors retried up to `AI_MAX_ATTEMPTS` with `AI_TIMEOUT_MS` and `AI_CONCURRENCY` — scan test cases 3/4 + Semaphore/timeout in scan.ts.
- Non-voucher/unparseable/non-4xx mapping → 422/502/503 with `details.imageId`; image preserved for manual entry — scan test cases 2/4 + image reuse test.
- Successful scan creates draft voucher linked to image + success run with raw response — scan test case 1 + fake smoke.
- No live AI in normal tests/CI; `LIVE_AI_TEST=1` smoke env-gated and required for P3 signoff — full suite skips live; live smoke passed (above).

## Compose checks NOT executed in devbox (D-011 concerns)

No `docker`/`docker compose` in devbox (only `podman-remote`). Run on a real Docker host (Compose v2.24+) before merging to `main`:
- `docker compose config` (base/dev/test) + R-04 port isolation — static only (P1-T02).
- `docker compose build api web` — replaced by `podman-remote build` of both prod targets (both succeeded).
- `docker compose ... api-test` lint/typecheck/test/build — replaced by host-Node equivalents (all green).
- `docker compose up` dev/prod smoke — not run.
- `.github/workflows/ci.yml` — not executed here.

## Decisions/errata recorded during Plan 3

D-024 (gitignore root `.jpeg` sample photos), D-025 (service re-exports ReceiptExtractor), D-026 (scan.ts unused import + export Semaphore), D-027 (routes.ts ReceiptExtractor import + helper extractor option), D-028 (NOT_A_VOUCHER message includes code).

## Known minor findings (non-blocking; `docs/execution/backlog.md`)

P3-T01-M1 (duplicate uncertainFields), P3-T02-M1 (unused timeoutMs), P3-T03-M1 (unused linkExtractionRunToVoucher), P3-T03-M2 (audit-insert error swallow), P3-T03-M3 (timeout not cancelling underlying promise).

## Blockers

None. Plan 3 is complete; **stop before Plan 4** pending human review of the Compose-only concerns above. R-02 live smoke passed, so no release blocker from AI extraction.
