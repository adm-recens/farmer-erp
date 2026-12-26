# Plan 2 Gate — Vouchers Domain & API

- Date: 2026-12-26
- Branch: build/v1
- Controller: devbox-agent (D-011 runtime adapter)
- Scope: P2-T01, P2-T02, P2-T03, P2-T04A, P2-T04B (all `done` in `docs/execution/state.json`)
- Result: **PASS (with documented Compose-only concerns)**

## Completed tasks and commits

| Task | Title | Implemented | Reviewed |
|---|---|---|---|
| P2-T01 | Module scaffold, schema migration, DB date parser check | 63ec0c6 | 63ec0c6 |
| P2-T02 | Contracts + pure domain calculation/validation | dc3fef8 | dc3fef8 |
| P2-T03 | Image validation + image service | c7e6425 | c7e6425 |
| P2-T04A | Vouchers repository + service + contracts additions | fab00d9 | fab00d9 |
| P2-T04B | Vouchers routes + module manifest + registration + integration test | 5845bba | 5845bba |

All tasks have a fresh-reviewer verdict `APPROVED` (spec PASS + quality APPROVED) in `docs/execution/reviews/<ID>.md`.

## Gate verification evidence (D-011 adapted commands)

All commands run from repo root. npm cache `--cache /tmp/npm-cache-farmer`; test DB `farmer_test` on `app-postgres` (derived from `$DATABASE_URL`; credentials never printed).

1. `npm ci --no-audit --no-fund --cache /tmp/npm-cache-farmer` → exit 0.
2. `npm run lint --cache /tmp/npm-cache-farmer` → exit 0.
3. `npm run typecheck --cache /tmp/npm-cache-farmer` → exit 0 (all workspaces incl. `@farmer/module-vouchers`).
4. `NODE_ENV=test AI_PROVIDER=fake MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-test-uploads TEST_DATABASE_URL=<derived farmer_test> npm test --cache /tmp/npm-cache-farmer` → exit 0; **Test Files 13 passed (13), Tests 36 passed (36)**.
5. `npm run build -w @farmer/api --cache /tmp/npm-cache-farmer` → exit 0; `apps/api/dist/server.js` 60.8kb (vouchers module bundled).
6. `npm run build -w @farmer/web --cache /tmp/npm-cache-farmer` → exit 0; `apps/web/dist/`.
7. `podman-remote build -f Dockerfile.api --target prod -t farmerapp-api:p2gate .` → exit 0.
8. `podman-remote build -f Dockerfile.web --target prod -t farmerapp-web:p2gate .` → exit 0.
9. API smoke (built artifact, `ENABLED_MODULES=vouchers`, PORT=3100, DATABASE_URL=farmer_test):
   - `GET /healthz` → 200 `{"status":"ok"}`
   - `GET /readyz` → 200 `{"status":"ready"}`
   - `GET /api/v1/modules` → 200, includes `vouchers` (with ui routes/widgets/navItem)
   - `GET /api/v1/vouchers/agents` → 200 `{"data":[]}`
   - `GET /api/v1/vouchers/suppliers` → 200 `{"data":[]}`
   - `GET /api/v1/vouchers/summary` → 200 zeros
   - `GET /api/v1/vouchers` → 200 `{"data":[],"meta":{...total:0}}`
   - SIGTERM → graceful shutdown.

## Plan 2 acceptance checklist → evidence

Covered by `modules/vouchers/test/api.test.ts` (9 cases) + `domain.test.ts` + `images.test.ts` (all green in the 36-test suite):
- Fixture 214 manual create matches computed values and preserves printed grand total with ₹0.60 delta — `domain.test.ts` + api create test.
- Duplicate voucher/image → 409 with existing id; possible-duplicate warning — api duplicate + image tests.
- Confirm idempotent, emits outbox event once, sets confirmed_at — api list/detail/patch/confirm test (asserts exactly 1 confirmed event row).
- Edit replaces items/deductions atomically, recomputes, audits, emits updated for confirmed — api patch test.
- Soft delete hides voucher, frees unique key, emits deleted if confirmed — api soft-delete/re-create test.
- Summary totals/daily/monthly/deductions-by-label (confirmed-only + includeDrafts) — api summary test.
- Lookup endpoints `/agents` and `/suppliers` (R-01) registered before `/:id`, sorted, return option lists — api lookups test.
- Image upload validates magic bytes/size/dimensions; content served via authorized route — api image test + `images.test.ts`.
- Tests/lint/typecheck green — gate steps 2–4.

## Compose checks NOT executed in devbox (D-011 concerns)

No `docker`/`docker compose` in devbox (only `podman-remote`). Must run on a real Docker host (Compose v2.24+) before merging to `main`:
- `docker compose config` (base/dev/test) and R-04 dev-port isolation — verified statically only (P1-T02).
- `docker compose build api web` — replaced at gate by `podman-remote build` of both prod targets (both succeeded).
- `docker compose ... api-test` lint/typecheck/test/build — replaced by equivalent host-Node commands (all green).
- `docker compose up` dev/prod stack smoke — not run.
- `.github/workflows/ci.yml` — not executed here (runs on GitHub Actions).

## Decisions/errata recorded during Plan 2

D-018 (defer module registration to P2-T04B), D-019 (split P2-T04 → P2-T04A/B), D-020 (service import `VoucherListItemDto`), D-021 (P2-T03 test buffer ≥12 bytes), D-022 (service import agent/supplier option types), D-023 (unused `logger`/`opts` in service).

## Known minor findings (non-blocking; `docs/execution/backlog.md`)

P2-T01-M1 (DDL NOT NULL DEFAULT '' vs spec nullable), P2-T02-M1..M3 (signed-schema regex, string amount compare, schema negative tests), P2-T03-M1 (image test coverage), P2-T04A-M1/M2 (create-time warnings, scan DUPLICATE_IMAGE details → P3-T01), P2-T04B-M1 (missing not-GRAND_TOTAL_MISMATCH negative assertion).

## Blockers

None. Plan 2 is complete; **stop before Plan 3** pending human review of the Compose-only concerns above.
