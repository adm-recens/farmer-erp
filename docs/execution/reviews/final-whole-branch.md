# Final Whole-Branch Review — `build/v1` (Plans 1–5)

- **Scope:** `BASE=$(git merge-base main HEAD)` = `5852c84` → `HEAD` at review time (P5 gate).
  - 88 commits, 285 files changed, ~21.4k insertions.
  - Review package: `docs/execution/reviews/packages/5852c84..<HEAD>.md` (generated via `tools/agent/review-package.mjs`).
- **Task ledger:** all 32 tasks `done` after P5-T04 completion (P1-T01..P5-T04; P2-T04/P4-T05/P4-T06 split per D-018/D-029). `validate-state` OK.

## Spec compliance
- **Kernel/module architecture (P1):** config/logger/db/migrations, settings, storage, auth, audit, idempotency, outbox, module registry, HTTP factory; module boundary enforced. PASS
- **Vouchers domain + API (P2):** schema `mod_vouchers`, decimal-string money with server recompute, flexible deductions, printed-total authority + tolerance, duplicates, draft/confirmed lifecycle, list/summary/lookups, images. PASS
- **AI extraction (P3):** provider interface + Gemini + fake/disabled, prompt/schema versioning, normalizer, retries/timeout/semaphore, extraction runs, scan error mapping. Live smoke recorded in P3-T02 (gemini-helium). PASS
- **Frontend PWA (P4):** `@farmer/ui` tokens/components, API client, PWA manifest + static-shell SW, auth gate/layout/offline, dashboard, capture (scan/manual/fallback), review/edit form with live totals/warnings, list/detail/settings, module frontend manifest, router. PASS
- **Hardening/release (P5):** 7 real receipt fixtures + contract tests, Playwright E2E container profile (mobile 390×844, fake AI), ops/backup/restore/deployment/module docs, final CI, final README. PASS

## Requirements traceability
- Requirement IDs are referenced in every task report/review and journal; `docs/execution/REQUIREMENTS.md` registry maps task → BR/FR/IR/DR/NR/SR/PR/QR/ER.
- Documented, non-silent deviations: D-030..D-037 (Plan 4 packets/interface errata) and D-038..D-042 (Plan 5 E2E script, E2E assertions, Vite allowedHosts, insecure-context idempotency key, cache invalidation). No undocumented behavior changes found.

## Verification evidence (adapted per D-011)
- Lint 0; TypeScript strict typecheck 0 (6 workspaces).
- Root tests: 17 files / **56 passed | 1 skipped** (live Gemini gated).
- `@farmer/ui`: 4 passed; `@farmer/web`: 10 files / **23 passed**.
- Builds: `apps/api/dist/server.js`; `apps/web/dist/` + `manifest.webmanifest`/`sw.js`/`icon.svg`; no unresolved `@farmer/*` imports.
- Fixture contracts: 7 real receipts + count (8 tests) green; deltas −0.40..+0.80 preserved; no unexpected warnings.
- E2E (real containers via podman-remote adapter): **6/6 passed** on fresh Postgres + fake-AI API + Vite + Chromium, private network, no host ports.
- Production images `farmerapp-api:release` / `farmerapp-web:release` build exit 0.
- Module disable/enable: `ENABLED_MODULES=` → modules `[]`, `/v1/vouchers` 404; re-enable → data preserved.
- Secrets: no `.env` tracked; `git grep` finds only blank `.env.example` values / doc variable names.
- No merge to `main` performed.

## Findings
- No Critical or Important findings.
- Minor items are tracked in `docs/execution/backlog.md` (IDs P4-* / P5-*). None are release blockers.

## Open release concerns (host/CI checks, not code)
1. **Exact container commands not run in the devbox (D-011):** `docker compose --profile e2e run --rm e2e`, `docker compose ... api-test`, `docker compose build api web`, and the backup/restore `docker compose exec/run` wrappers. Equivalent topologies were executed via `podman-remote` with real containers and passed. Re-run the literal commands on a Docker Compose v2.24+ host before merge.
2. **Manual browser/device smoke (390×844)** and real service-worker/offline behavior deferred (no Chrome/Chromium in devbox; jsdom + Playwright container used instead).
3. **ARM64 hosts:** Playwright image is amd64-only; run E2E in CI or with amd64 emulation.
4. R-02 live Gemini smoke was completed earlier (P3-T02); not re-run here (no key/network in this session).

## Verdict
**APPROVED_WITH_CONCERNS — release-ready pending human approval.**

No merge to `main` has been performed (per protocol). Human approval is requested after optionally re-running the exact Compose/E2E/backup commands and a 390×844 browser smoke on a Docker host.
