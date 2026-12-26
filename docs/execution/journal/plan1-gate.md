# Plan 1 Gate — Foundation & Kernel

- Date: 2026-12-26
- Branch: build/v1
- Controller: devbox-agent (D-011 runtime adapter)
- Scope: P1-T01..P1-T11 (all `done` in `docs/execution/state.json`)
- Result: **PASS (with documented Compose-only concerns)**

## Completed tasks and commits

| Task | Title | Implemented | Reviewed |
|---|---|---|---|
| P1-T01 | Repo skeleton, workspaces, portability files | f893565 | f893565 |
| P1-T02 | Container toolchain (dev/test/prod compose, Dockerfiles, env) | 537c353 | 537c353 |
| P1-T03 | Shared utilities — money, dates, errors | 30b9dab | 30b9dab |
| P1-T04 | Core config, logger, DB, migration runner + core schema | 8638388 | 3146278 (fix cycle 1) |
| P1-T05 | Kernel services — settings, storage, audit, idempotency | 73a94bb | 73a94bb |
| P1-T06 | Auth service (optional PIN + signed cookie) | 1014166 | 1014166 |
| P1-T07 | Outbox event bus | 4143112 | 4143112 |
| P1-T08 | Module registry/loader | 27112e3 | 27112e3 |
| P1-T09 | HTTP app factory — core routes, auth gate, errors | f700c98 | f700c98 |
| P1-T10 | API bootstrap, minimal web shell, production build proof | 7828249 | 7828249 |
| P1-T11 | Baseline CI + README + final verification | c0c5f2e | c0c5f2e |

All tasks have a fresh-reviewer verdict `APPROVED` (spec PASS + quality APPROVED) recorded in `docs/execution/reviews/<ID>.md`.

## Gate verification evidence (D-011 adapted commands)

All commands run from repo root. npm cache: `--cache /tmp/npm-cache-farmer` (default `~/.npm` is root-owned). Test DB: dedicated `farmer_test` on `app-postgres` (derived from `$DATABASE_URL`; credentials never printed).

1. `npm ci --no-audit --no-fund --cache /tmp/npm-cache-farmer` → exit 0.
2. `npm run lint --cache /tmp/npm-cache-farmer` → exit 0 (eslint clean).
3. `npm run typecheck --cache /tmp/npm-cache-farmer` → exit 0 (all 4 workspaces).
4. `NODE_ENV=test AI_PROVIDER=fake MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-test-uploads TEST_DATABASE_URL=<derived farmer_test> npm test --cache /tmp/npm-cache-farmer` → exit 0; **Test Files 10 passed (10), Tests 23 passed (23)**.
5. `npm run build -w @farmer/api --cache /tmp/npm-cache-farmer` → exit 0; `apps/api/dist/server.js` 26.2kb (+ sourcemap).
6. `npm run build -w @farmer/web --cache /tmp/npm-cache-farmer` → exit 0; `apps/web/dist/` (index.html 0.38kB, js 143.87kB, css 0.06kB).
7. `podman-remote build -f Dockerfile.api --target prod -t farmerapp-api:gate .` → exit 0; image `localhost/farmerapp-api:gate` (445 MB).
8. `podman-remote build -f Dockerfile.web --target prod -t farmerapp-web:gate .` → exit 0; image `localhost/farmerapp-web:gate` (70.6 MB).
9. Local API smoke (built artifact `node apps/api/dist/server.js`, PORT=3100, DATABASE_URL=farmer_test, MIGRATIONS_ROOT=$PWD, UPLOAD_DIR=/tmp/farmer-smoke-uploads, AI_PROVIDER=fake):
   - `GET /healthz` → 200 `{"status":"ok"}`
   - `GET /readyz` → 200 `{"status":"ready"}`
   - `GET /api/v1/modules` → 200 `{"data":{"modules":[]}}`
   - SIGTERM → graceful shutdown, exit 0.

## Compose checks NOT executed in devbox (D-011 concerns)

The devbox has no `docker`/`docker compose` (only `podman-remote`). The following packet/plan Compose checks were **not** executed and must be run on a real Docker host (Compose v2.24+) before merging to `main`:

- `docker compose config` (base), `docker compose -f docker-compose.yml -f docker-compose.dev.yml config`, `docker compose -f docker-compose.yml -f docker-compose.test.yml config` (P1-T02 Step 4). R-04 dev-port isolation (`!override`: web 5173, api 3000, db 5432; no base 8080; test stack publishes no host ports) was verified **statically only** (parsed YAML + literal assertions).
- `docker compose build api web` (P1-T11 Step 3.2). Replaced at the gate by `podman-remote build` of both prod targets (both succeeded).
- `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci && npm run lint && npm run typecheck && npm test && npm run build -w @farmer/api && npm run build -w @farmer/web"` (P1-T11 Step 3.1). Replaced by equivalent host-Node commands (all green).
- `docker compose -f docker-compose.yml -f docker-compose.dev.yml up` dev stack and `docker compose up -d --build` prod stack smoke (BUILDING.md §5/§7) — not run.
- `.github/workflows/ci.yml` (uses `docker compose`) — not executed here; will run on GitHub Actions.

## Known minor findings (non-blocking; in `docs/execution/backlog.md`)

P1-T01-M1 (build.mjs `packages:external` — superseded by P1-T10 bundler), P1-T03-M1, P1-T06-M1..M4, P1-T07-M1/M2, P1-T08-M1, P1-T09-M1, P1-T11-M1.

## Decisions/errata recorded during Plan 1

D-011 (devbox runtime adapter), D-012 (P1-T04 test imports + zod dep), D-013 (eslint Node globals), D-014 (trim unused test imports), D-015 (idempotency conflict message), D-016 (eslint `^_` ignore), D-017 (web tsconfig `.tsx` + `.tmp-test-uploads/` ignore).

## Blockers

None. Plan 1 is complete; **stop before Plan 2** pending human review of the Compose-only concerns above.
