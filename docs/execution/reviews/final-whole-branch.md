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

---

# Final Whole-Branch Review Addendum — Plans 6–12 (`v1.0.1.0` → `v1.0.2.7`)

- **Scope:** `fdcc069..841a3d7` (55 commits, Plans 6–12). Review package regenerable:
  `node tools/agent/review-package.mjs fdcc069 841a3d7` (output gitignored).
- **Merge status:** the human merged `build/v1` into `main` as `42d1b0e`; the resulting tree is
  **identical** to `841a3d7` (`git diff --quiet build/v1 main`). This addendum was written after
  the merge to close traceability — a documented process deviation (the refreshed final review
  should normally precede the merge).
- **Task ledger:** `validate-state` OK — 50/50 tasks `done`.
- **Requirements:** FR-03/05/10/11/13..17, BR-03/07, IR-04, QR-01/03/04/05, ER-01; deltas
  D-043..D-060 and R-07..R-09 recorded with addenda.

## Spec compliance by plan
- **P6 (v1.0.1.0) bulk scan:** client queue (cap 25, concurrency 2), `Progress`, unified
  scan/manual capture, rate limit + duplicate-image race handling; no new endpoint/table. PASS
- **P7 (v1.0.2.0/2.1):** draft Approve/Reject/Review in the list; uploads volume + missing-image
  404/placeholder + network-first shell. PASS
- **P8 (v1.0.2.2):** supplier-first review/cards/detail; receipt hover preview + footer version. PASS
- **P9 (v1.0.2.3/2.4):** app-wide mobile polish; summary overflow fix. PASS
- **P10 (v1.0.2.5):** unlabeled deductions are normal (warning removed); ledger list/detail/review +
  `@farmer/ui` primitives. PASS
- **P11 (v1.0.2.6):** supplier-scoped duplicate identity (migration), cross-date warning removed,
  flat ledger. PASS
- **P12 (v1.0.2.7):** grid overflow fix, reviewer workspace with always-visible receipt,
  flat Dashboard/Settings/Capture. PASS

## Verification evidence (latest, D-011 adapter)
- Lint 0; strict typecheck 0 (6 workspaces).
- Root **63 passed | 1 skipped**; `@farmer/ui` **16**; `@farmer/web` **43**.
- API + web production builds 0; PWA assets emitted.
- Playwright E2E (390×844, fake AI, fresh DB): **8/8**, including receipt-visible-on-review,
  `Unlabeled`, no cross-date note, supplier-scoped 409, and `v1.0.2.7`.
- Fixture contracts: 7 receipts + counts green; deltas −0.40..+0.80 preserved.
- Testbox: `localhost:5000/farmerapp:c82280f` deployed; `/healthz` + `/readyz` 200; migration
  `m_vouchers_0002_supplier_unique` applied with **0** pre-existing collision groups (17 active
  vouchers); existing voucher details return `warnings: []`.
- Secrets: no `.env` tracked or merged (`git show --name-only 42d1b0e` clean).

## Findings
- No Critical or Important findings across P6–P12.
- Minor/open items remain in `docs/execution/backlog.md`; none are release blockers.

## Open concerns
1. Exact `docker compose --profile e2e` topology was never run in the devbox (D-011); equivalent
   real-server topology + Playwright container used throughout. Re-run on a Compose v2.24+ host.
2. ARM64: Playwright image is amd64-only.
3. Manual 390×844 device/service-worker smoke remains a host check.
4. At review time `origin/build/v1` was stale (`3ab3503`) and no release tag existed; only `main`
   (`42d1b0e`) was pushed. Push/tag steps follow in the completion runbook.

## Verdict
**APPROVED_WITH_CONCERNS — merged to `main` by the human owner at `42d1b0e`.**
