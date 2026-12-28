# Deployment Adaptation Matrix

The app is a LAN-first, single-owner Docker Compose deployment. The host contract is
**Docker Engine/Desktop + Compose v2.24+ + git** only; no host Node/npm/Postgres/browsers.
All core commands run from the repo root via `docker compose`.

## 1. Supported targets

| Target | Status | Notes |
|---|---|---|
| Laptop / desktop, Docker Desktop (Windows WSL2, macOS) | Supported | Enable WSL2 integration; use Docker Desktop's compose v2.24+. Bind-mount backups path from a WSL path. |
| HP ProDesk server (Linux), Docker Engine + Compose v2.24+ | Supported | **Production target.** Bind `APP_PORT` to LAN/private interface; put behind an external TLS reverse proxy for off-LAN. |
| ARM64 host (e.g. Raspberry Pi 5, ARM VPS) | Supported for app | Official base images are multi-arch. **Playwright E2E image is amd64-only** — run E2E in CI or with amd64 emulation; do not block app deployment on local E2E. |
| Hosted managed Postgres | Supported via `DATABASE_URL` override | Override the `db` service / point `DATABASE_URL` at the managed instance. You own migrations (run at API boot), backups, and TLS. Keep schema `farmer_test`-free. |
| Kubernetes / multi-node orchestration | Out of scope (v1) | Single-owner scale; no external queue/worker. |
| Public internet exposure | Not supported directly | LAN/private only. For off-LAN, place behind a TLS reverse proxy with authentication **and** enable `APP_PIN` + `SESSION_SECRET`. |

## 2. Ports and network

- Only the web port is published: `APP_PORT` (default `8080`) → nginx:80.
- Dev overrides publish `DEV_WEB_PORT` (5173), `DEV_API_PORT` (3000), `DEV_DB_PORT` (5432) via Compose `!override` (requires v2.24+). Do not use dev overrides in production.
- The test stack publishes **no** host ports except the optional `E2E_WEB_PORT` (4173) for the E2E profile.
- Never expose `8080` directly to the public internet without TLS + PIN.

## 3. Configuration (`.env`)

Copy `.env.example` → `.env` and edit (never commit `.env`):

- `POSTGRES_USER`, `POSTGRES_PASSWORD` (strong unique), `POSTGRES_DB`.
- `APP_PORT`, `APP_TIMEZONE` (default `Asia/Kolkata`), `ROUNDING_TOLERANCE_PAISE` (default `100`).
- `ENABLED_MODULES=vouchers,suppliers` (empty disables all modules; data is preserved and it reappears when re-enabled).
- Auth: if `APP_PIN` is set, `SESSION_SECRET` must be a random value ≥32 chars; if no PIN, leave both empty (LAN trust mode).
- AI: `AI_PROVIDER=gemini` + `GEMINI_API_KEY` + verified `GEMINI_MODEL`; or `AI_PROVIDER=disabled` for manual-only. Verify the current model name in Google's docs before setting `GEMINI_MODEL`.
- Uploads: `UPLOAD_MAX_BYTES` (default 10 MiB); nginx allows 12 MiB request bodies.
- Scan rate limit: `SCAN_RATE_LIMIT_PER_MIN` (default `120` per IP) protects the scan endpoint while allowing bulk uploads (up to 25 at 2 concurrent). Raise it if you also raise the client batch limit.

## 4. Updates and rollback

1. Back up DB + uploads (see `backup-restore.md`).
2. `git pull` on `main` (release branch), then `docker compose up -d --build`.
3. Verify: `docker compose ps` (db/api healthy, web running) and
   `curl -fsS "http://127.0.0.1:${APP_PORT:-8080}/readyz"` → `{"status":"ready"}`.
4. Rollback: check out the prior commit/tag and `docker compose up -d --build`. Migrations
   are forward-only; restore the matching DB backup if a schema change must be undone.

## 5. Persistence

- `pgdata` volume holds Postgres data; `uploads` volume holds receipt images.
- Both survive `docker compose up -d --build` and container recreation.
- `docker compose down` keeps volumes; `down -v` deletes them — **destructive, requires
  explicit human approval**.

## 6. Security posture

- Secrets are env-only; `.env` is gitignored; logs redact auth/cookies/keys.
- Helmet, JSON body limit, upload sniff/dimension validation, parameterized SQL, path-safe
  storage keys, login/scan rate limits, `trust proxy=1` behind nginx.
- Optional single-owner PIN (scrypt, constant-time compare, HMAC HttpOnly SameSite=Lax
  cookie, 30-day expiry). No multi-user/RBAC in v1.
- The app is served to phones over LAN HTTP; client idempotency keys fall back to
  `crypto.getRandomValues` when `crypto.randomUUID` is unavailable (insecure context).

## 7. Future storage / module swap

- File storage is a kernel `Storage` interface (local volume `UPLOAD_DIR`). Swapping to
  S3-compatible storage is an implementation of that interface; no app/module changes.
- Future ERP modules (ledger, expenses, templates, exports, payments) plug in via the
  kernel/module contract; see `module-authoring.md`. These are deferred (ER-03), not v1.

## 8. Testbox (single-port LAN test image)

Besides the prod compose stack, there is a post-release **testbox** packaging: one image
serving the PWA and `/api` on a single port, against the shared `app-postgres` test database.

- Artifact: `Dockerfile.testbox` + `apps/api/src/server-single-port.ts` (additive; v1 prod
  compose/Dockerfiles unchanged). Tag by git short SHA and push to the loopback registry
  (`localhost:5000/farmerapp:<sha>`).
- Deploy: host `testbox/.env` + gitignored `testbox/app.env`; `bash setup-testbox.sh`
  (from devbox, use the podman-remote equivalent — see the testbox doc).
- URL: `http://<laptop-lan-ip>:8080`; health `…/healthz` (DB+storage readiness).
- AI: testbox may use real Gemini (`GEMINI_MODEL=gemini-3.5-flash-lite` at time of writing);
  `AI_PROVIDER=fake` is deterministic for tests only. Verify the current model; test keys
  never promote to prod.
- Registry stays loopback-only; the app is LAN-exposed on `:8080` by design.

Full runbook: [`testbox-deploy.md`](testbox-deploy.md).

## 9. Runtime compatibility (Docker vs Podman)

- **Production runtime:** the **HP ProDesk server** with Docker Engine + **Compose v2.24+**. The Dockerfiles use
  standard multi-stage syntax; the compose files use standard Compose features; images are
  OCI-compatible. Nothing in the prod stack is Podman-specific.
- **Podman is dev/test only:** `podman-remote` in the devbox builds/pushes to the loopback
  registry, and the Fedora testbox runs rootless Podman. The testbox single-port image and its
  loopback HTTP registry are **not** part of production.
- **Production image flow:** build on the Docker host from the release branch
  (`docker compose up -d --build`) or promote the tested tag to a proper TLS+auth registry.
  You do not need the devbox registry or the podman-built tags.
- **Verified 2026-12-26:** the prod API + nginx web + Postgres artifacts booted together
  (compose-equivalent `db`/`api`/`web` DNS); API runs as `uid 1000(node)`; through nginx
  `/`, `/healthz`, `/readyz`, `/api/v1/modules`, `/api/v1/auth/me` all return 200.
- Dev-only caveat: `docker-compose.dev.yml` uses `!override`, so dev requires Compose v2.24+;
  production compose itself uses standard Compose features.
