# Farmer App

Farmer voucher digitization plus a plug-and-play Farmer ERP. It runs self-contained on a
single Docker host on a local network: capture a photo of a commission-agent purchase
voucher, extract and verify it, and keep clean accounting data — no cloud account needed.
The backend is a modular monolith kernel with a vouchers module; the client is a
mobile-first React PWA.

## What it does

- **Capture**: take/choose a receipt photo and extract it with AI, or enter it manually.
- **Review & correct**: edit headers, line items, and flexible deductions with live totals
  and non-blocking warnings (unlabeled deductions, rounding deltas, item amount fixes).
- **Save**: keep drafts, then confirm with idempotency, audit, and duplicate protection.
- **Browse**: list/filter/search vouchers; view detail with the receipt image; edit/delete.
- **Dashboard**: confirmed totals by range — vouchers, qty, gross, deductions, net,
  deductions by label, daily/monthly series, and a draft-count notice.
- **Settings**: timezone, currency, rounding tolerance, module info, optional PIN logout.
- **Installable PWA**: static-shell service worker (never caches the API), offline banner
  disables mutations.

## Features (v1)

- Optional single-owner PIN (HMAC-signed HttpOnly cookie); no multi-user/RBAC.
- AI receipt extraction behind a provider interface (Gemini), with fake/disabled modes and
  manual fallback; images stay local unless Gemini is explicitly enabled.
- Flexible deductions preserved verbatim; printed grand total is authoritative with a
  tolerance setting; exact decimal money, server recomputation.
- Duplicate protection (image hash + agent/voucher-no/date); soft delete.
- Module kernel: enable/disable modules without data loss; disabled modules hide routes/nav.
- LAN-first, one published port; production images are multi-stage and non-root API.

## Prerequisites

- **Docker Engine or Docker Desktop** with **Compose v2.24+** (dev overrides use `!override`).
- **git**.
- Outbound network for image pulls (`node:20-alpine`, `postgres:16-alpine`,
  `nginx:alpine`, and `mcr.microsoft.com/playwright` for E2E) and npm installs.
- No host Node/npm/Postgres/browser. Run all commands from the repo root via Docker Compose.

```sh
docker compose version   # must be v2.24+
git --version
```

## Quick start (LAN deployment)

```sh
cp .env.example .env
```

Edit `.env` (never commit it):

- `POSTGRES_PASSWORD` — strong unique; set `POSTGRES_USER`, `POSTGRES_DB` as desired.
- Optional `APP_PIN` — if set, `SESSION_SECRET` must be random ≥32 chars; else leave both empty.
- `APP_PORT` (default `8080`), `APP_TIMEZONE`, `ROUNDING_TOLERANCE_PAISE`.
- `ENABLED_MODULES=vouchers` (empty disables the module; data is preserved).
- AI off by default: `AI_PROVIDER=disabled`. Manual-only mode works with no key/network.

Build and start:

```sh
docker compose up -d --build
docker compose ps                                  # db healthy, api healthy, web running
curl http://127.0.0.1:${APP_PORT:-8080}/healthz     # {"status":"ok"}
curl http://127.0.0.1:${APP_PORT:-8080}/readyz      # {"status":"ready"}
```

Open `http://<host-lan-ip>:8080` from a phone or PC on the same network.

Migrations run automatically at API boot (checksum guard fails fast). DB and uploads
persist in `pgdata`/`uploads` volumes across rebuilds. Stop with `docker compose down`;
never `docker compose down -v` unless you intend to delete persisted data.

## Development workflow

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

The dev stack publishes only `5173` (web), `3000` (api), and `5432` (db, optional).
Source is bind-mounted; named volumes hold `node_modules`; each loop runs `npm ci` inside
containers. Inspect resolved ports with `docker compose ... config`. Open
`http://localhost:5173`.

## Tests and E2E

Full container verification (ephemeral tmpfs DB, `AI_PROVIDER=fake`, no host ports, no Gemini key):

```sh
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test \
  sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run test -w @farmer/ui && npm run test -w @farmer/web && npm run build -w @farmer/api && npm run build -w @farmer/web"
```

Mobile E2E (Playwright Chromium, 390×844, fake AI, fresh DB):

```sh
docker compose -f docker-compose.yml -f docker-compose.test.yml --profile e2e run --rm e2e
```

The E2E flow covers dashboard → scan fixture 214 → review warning → confirm → list/detail →
dashboard totals → manual entry → duplicate-photo error. Fixtures live in
`fixtures/receipts/` with expected JSON in `fixtures/expected/`.

CI (`.github/workflows/ci.yml`) runs the same container checks, the E2E profile, and builds
the production images. ARM64 hosts: the Playwright image is amd64-only — run E2E in CI or
with amd64 emulation.

## AI setup (optional)

Manual entry always works. To enable Gemini extraction:

1. Set `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, and `GEMINI_MODEL`.
2. Verify the **current** model name in Google's official docs before setting `GEMINI_MODEL`
   (names change over time).
3. Keep the key in `.env` only; never commit or paste it into logs/reports.
4. If the key/network is unavailable, use `AI_PROVIDER=disabled` (manual mode).

Scan failures offer Retry and "Enter manually with this photo"; `AI_DISABLED` switches to
manual automatically.

## Operations

- Backup & restore: [`docs/operations/backup-restore.md`](docs/operations/backup-restore.md)
- Deployment adaptation matrix: [`docs/operations/deployment-adaptation.md`](docs/operations/deployment-adaptation.md)
- Module authoring: [`docs/operations/module-authoring.md`](docs/operations/module-authoring.md)
- Testbox (single-port LAN test image): [`docs/operations/testbox-deploy.md`](docs/operations/testbox-deploy.md)
- New-machine dev/test setup: [`docs/operations/new-machine-setup.md`](docs/operations/new-machine-setup.md)

**Testbox (post-release):** one image serves the PWA + `/api` on `:8080` against the shared
`app-postgres` test DB. Build with `Dockerfile.testbox`, push to the loopback registry, and
deploy via `testbox/.env` + `setup-testbox.sh`. Tags are git short SHAs; the registry stays
loopback-only. See the testbox doc for AI model selection and troubleshooting.

## Project structure

```text
apps/api        Express bootstrap, config wiring, backend module registry
apps/web        React/Vite PWA shell, API client, module registry, feature pages
packages/shared pure types/contracts, money/date utils, error codes
packages/core   kernel: config, logger, db, migrations, settings, storage, auth,
                audit, idempotency, outbox events, module registry, HTTP factory
packages/ui     mobile-first design system + FrontendModule types
modules/vouchers vouchers schema, API routers, extraction, frontend manifest
fixtures/       7 real receipt JPEGs + expected normalized JSON (contract tests)
docs/           spec, plans, execution state, and operations docs
```

Dependency rule: `shared ← core/ui ← modules ← apps`; modules never import other modules.

## Reference

- Spec: `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md`
- Plans: `docs/superpowers/plans/`
- Build/operations runbook: `BUILDING.md`
- Requirements baseline: `docs/execution/REQUIREMENTS.md`
- Execution protocol: `docs/execution/PROTOCOL.md`
- Decisions/errata: `docs/execution/decisions.md`

## Troubleshooting

- **`!override` error**: upgrade Docker Compose to v2.24+.
- **Port conflict** on `8080`/`5173`/`3000`/`5432`: change `APP_PORT`, `DEV_WEB_PORT`,
  `DEV_API_PORT`, `DEV_DB_PORT` in `.env`; verify with `docker compose ... config`.
- **Logs**: `docker compose logs -f api` (or `db`, `web`).
- **Reset demo data (destructive)**: `docker compose down -v` deletes the `pgdata` and
  `uploads` volumes. Back up first and only run with explicit intent.
- **Migration checksum failure**: an applied migration file was edited; add a new migration
  instead of modifying history.
- **Gemini live test unavailable**: use fake/disabled modes; live smoke requires a human-set
  key and is never in CI.
