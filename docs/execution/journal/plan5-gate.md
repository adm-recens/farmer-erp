# Plan 5 Gate — Hardening, E2E, Release

- Date: 2026-12-26
- Branch: `build/v1`
- Controller: devbox-agent (D-011 runtime adapter)
- Scope: P5-T01, P5-T02, P5-T03, P5-T04 (all `done`)
- Result: **PASS (with documented Compose/browser/ARM64 limitations)**

## Preflight
- 7 unique receipt photos verified by md5 at repo root (3 duplicate copies excluded):
  `IMG-20240426-WA0033`, `IMG-20240615-WA0016`, `IMG-20240909-WA0140`,
  `IMG-20241126-WA0117`, `IMG-20241207-WA0019`, `1758898088_...WA0047` (164),
  `1758898270_...WA0015` (340).

## Packetization
- Ran `node tools/agent/build-packets.mjs 05` → 4 packets (P5-T01..T04), validated against
  completed P4 journals/context-map.

## Completed tasks and commits

| Task | Title | Implemented | Reviewed |
|---|---|---|---|
| P5-T01 | Fixture images + expected JSON + contract tests | 72bfdb9 | 72bfdb9 |
| P5-T02 | E2E stack (Playwright container profile) | 63dde42 | 63dde42 |
| P5-T03 | Ops docs, backup/restore, deployment matrix | 48f2c71 | 48f2c71 |
| P5-T04 | Final CI + README + release verification | b1698fd | b1698fd |

All tasks have an `APPROVED` review in `docs/execution/reviews/<ID>.md`. Final
whole-branch review: `docs/execution/reviews/final-whole-branch.md` (APPROVED_WITH_CONCERNS).

## Gate verification evidence (D-011 adapted)

1. `npm run lint` → exit 0.
2. `npm run typecheck` → exit 0 (6 workspaces).
3. Root suite (`NODE_ENV=test AI_PROVIDER=fake`, `farmer_test`) → **17 files / 56 passed | 1 skipped**.
4. `npm run test -w @farmer/ui` → **4 passed**.
5. `npm run test -w @farmer/web` → **10 files / 23 passed**.
6. `npm run build -w @farmer/api` → exit 0; `apps/api/dist/server.js`.
7. `npm run build -w @farmer/web` → exit 0; `apps/web/dist/` with `manifest.webmanifest`, `sw.js`, `icon.svg`.
8. Fixture contract test → **8 passed** (7 fixtures + count); deltas −0.40..+0.80 preserved.
9. E2E (real containers via podman-remote adapter; Postgres + fake-AI API + Vite + Chromium, private network) → **6/6 passed**.
10. `podman-remote build` prod targets `farmerapp-api:release` / `farmerapp-web:release` → exit 0.
11. Module disable/enable: `ENABLED_MODULES=` → `/api/v1/modules` `[]`, `/api/v1/vouchers` 404; re-enable → data preserved.
12. Secrets: no `.env` tracked; `git grep` only blank `.env.example` values / doc variable names.
13. `validate-state` → OK; CI YAML parses; `@playwright/test` pinned `1.50.1`.

## Acceptance checklist → evidence

- [x] 7 fixture JSONs verified against domain calculations (green, no unexpected warnings) — step 8.
- [x] E2E mobile flow in container profile on fresh test DB with fake AI — step 9 (adapted; exact compose pending host).
- [x] Ops docs commands verified — `pg_dump -Fc` (1524 B) → `pg_restore` into fresh DB returns seeded row; uploads tar round-trip OK (podman-remote).
- [ ] README quick start verified from a fresh clone — deferred to Docker host (no Compose in devbox).
- [x] CI covers lint/typecheck/all tests/UI/web tests/builds/E2E/prod builds — `.github/workflows/ci.yml`.
- [x] No undocumented spec deviations — D-038..D-042 recorded.

## Bugs found and fixed during Plan 5 E2E
- **D-041:** `crypto.randomUUID` unavailable on insecure LAN HTTP → idempotency key fallback (release blocker).
- **D-042:** stale `draft` status after confirm → cache invalidation on save/confirm.
- **D-040:** Vite host-header block for `e2e-web` → scoped `server.allowedHosts`.

## Limitations / concerns (recorded, non-blocking for code)
- No Docker/Compose in devbox (D-011): literal `docker compose --profile e2e`, `api-test`,
  `build api web`, and backup/restore wrappers were replaced by podman-remote equivalents.
  Re-run the literal commands on a Compose v2.24+ host before merge.
- No Chrome/Chromium on the devbox: Playwright ran inside the official container image;
  manual 390×844 + real service-worker/offline smoke deferred.
- ARM64 hosts: Playwright image is amd64-only (CI/emulation).
- R-02 live Gemini smoke was completed in P3-T02; not re-run here.

## Release readiness
Code complete; all tasks `done`; branch green under the adapted gates. **No merge to `main`
performed.** Explicit human approval is requested after (optionally) re-running the exact
Compose/E2E/backup commands and a 390×844 browser smoke on a Docker host.
