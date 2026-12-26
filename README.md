# Farmer App

Farmer voucher digitization plus a plug-and-play Farmer ERP. The system runs self-contained on a single Docker host on a local network: a digitized voucher workflow with an API kernel, a web/PWA client, and optional AI receipt extraction. It is designed so a farm office can deploy it without a cloud account.

## Prerequisites

- **Docker Engine or Docker Desktop** with **Compose v2.24+** (the dev compose file uses `!override`).
- **git**.
- Outbound network access for image pulls (`node:20-alpine`, `postgres:16-alpine`, `nginx:alpine`) and npm installs.
- No host Node, npm, Postgres, or browser is required. All commands run from the repo root through Docker Compose.

Check your tooling:

```sh
docker compose version   # must be v2.24+
git --version
```

## Quick start (production-style LAN deployment)

```sh
cp .env.example .env
```

Edit `.env` and set your own values (never commit `.env`):

- `POSTGRES_PASSWORD` — a strong unique password; `POSTGRES_USER`, `POSTGRES_DB` as desired.
- Optional `APP_PIN` — if set, `SESSION_SECRET` must be a random string of at least 32 characters. Leave both empty for LAN trust mode.
- `APP_PORT` (default `8080`), `APP_TIMEZONE`, `ROUNDING_TOLERANCE_PAISE`.
- `ENABLED_MODULES` (for example `vouchers`).
- AI is disabled by default (`AI_PROVIDER=disabled`). To enable Gemini extraction set `AI_PROVIDER=gemini`, `GEMINI_API_KEY`, and a verified `GEMINI_MODEL`; leave `AI_PROVIDER=disabled` for manual-only operation.

Build and start the stack:

```sh
docker compose up -d --build
docker compose ps                                  # db healthy, api healthy, web running
curl http://127.0.0.1:${APP_PORT:-8080}/healthz     # {"status":"ok"}
curl http://127.0.0.1:${APP_PORT:-8080}/readyz      # {"status":"ready"}
```

Open the app from a phone or PC on the same network at:

```text
http://<host-ip>:8080
```

Migrations run automatically at API boot (with a checksum guard that fails fast). Database and uploads persist in the `pgdata` and `uploads` volumes across rebuilds. Stop with `docker compose down`; never run `docker compose down -v` unless you explicitly intend to delete persisted data.

## Development

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

The dev stack publishes only `5173` (web), `3000` (api), and `5432` (db, optional). Source is bind-mounted; named volumes hold `node_modules`; each loop runs `npm ci` inside containers. Inspect resolved ports with:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml config
```

Open `http://localhost:5173`. Do not commit `node_modules` or `.env`.

## Tests

Run the full verification suite in the container-only test profile (ephemeral DB via tmpfs, `AI_PROVIDER=fake`, no host ports, no Gemini key):

```sh
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test \
  sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run test -w @farmer/web && npm run build -w @farmer/api && npm run build -w @farmer/web"
```

The CI workflow in `.github/workflows/ci.yml` runs the same container-based checks and then builds the production runtime images with `docker compose build api web`.

## LAN discovery

The host publishes one port (default `8080`); phones connect by the host's LAN IP address. Find that IP by platform:

- **Linux:** `ip -4 addr show scope global` (or `hostname -I`).
- **macOS:** `ipconfig getifaddr en0` (or check System Settings → Network).
- **Windows:** `ipconfig` and read the IPv4 address of the active adapter.
- **Docker Desktop:** use the host machine's LAN IP, not the container IP; ensure the host firewall allows the chosen `APP_PORT`.

For access from outside the LAN, place the stack behind an external TLS reverse proxy (Caddy, Traefik, or nginx) with authentication. Do not expose the port publicly.

## Privacy and data locality

AI extraction is **disabled by default** (`AI_PROVIDER=disabled`). When disabled, receipt and other uploaded images never leave the host. Uploaded files and receipt images stay local in the `uploads` volume; only an explicitly configured Gemini provider sends images off-host.

## Documentation

- Spec: `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md`
- Plans: `docs/superpowers/plans/` (start with `2026-12-22-01-foundation-kernel.md`)
- Build and operations runbook: `BUILDING.md`
- Requirements baseline: `docs/execution/REQUIREMENTS.md`
- Execution protocol: `docs/execution/PROTOCOL.md`
- Decisions and errata: `docs/execution/decisions.md`
