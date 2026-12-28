# Farmer App — Continuous Development Guide

Farmer voucher digitization + a plug‑and‑play Farmer ERP: capture a receipt photo, extract
and verify it, and keep clean voucher accounting data. This README is the day‑to‑day guide
for **continuous development on a Fedora laptop**, plus test and production deployment.

**Topology in one line:** all code and development happen on the **Fedora laptop**; the
laptop hosts a rootless‑Podman dev/test lab (devbox agent, Postgres, local registry,
testbox); **production is the HP ProDesk server running Docker + Compose** (no Proxmox).

**Version:** `1.0.3.0` (see `VERSION` / `CHANGELOG.md`). Product versions use
`MAJOR.MINOR.PATCH.BUILD`; v1.0.1.0 added unified single/bulk receipt scanning and v1.0.2.0 adds
draft Approve/Reject actions in the vouchers list; v1.0.2.1 fixes testbox upload persistence and
missing-image handling. v1.0.3.0 adds server-side visual duplicate detection (perceptual hashes,
possible-duplicate override, legacy backfill). v1.0.2.8 aligns Dashboard and Vouchers search
(supplier name, voucher number, printed date; 2-character minimum) and makes the Dashboard summary
follow the filter.
v1.0.2.7 fixes review-field overlap and adds a reviewer workspace with the
receipt always visible, plus flat Dashboard/Settings/Capture layouts; v1.0.2.6 makes duplicates
supplier-scoped, drops the cross-date duplicate warning, and introduces the flat voucher ledger;
v1.0.2.5 refreshes the voucher UI and treats unlabeled deduction rows as normal (shown as
"Unlabeled"); v1.0.2.4 fixes mobile summary overflow; v1.0.2.3 polishes the app-wide UI; v1.0.2.2 emphasizes supplier during review and adds a hover/tap original-receipt preview.

---

## 1. What is in the app

- **Backend kernel** (`@farmer/core`): config, logger, Postgres pool, migration runner,
  settings, storage, auth, audit, idempotency, transactional outbox, module registry, HTTP app.
- **Vouchers module** (`@farmer/module-vouchers`): schema `mod_vouchers`, AI extraction
  (Gemini/fake/disabled), scan/create/list/summary/get/update/confirm/delete, images,
  agents/suppliers lookups.
- **Frontend** (`apps/web`, `@farmer/ui`): mobile‑first React PWA — auth gate, dashboard,
  capture (scan one or up to 25 receipts, or manual), review/edit with live totals/warnings,
  voucher list/detail/settings.
- **Fixtures**: 7 real receipt JPEGs + expected normalized JSON as contract tests.

Repository layout:

```text
apps/api           Express bootstrap + backend module registry
apps/web           React/Vite PWA
packages/shared    pure types/contracts, money/date utils, error codes
packages/core      kernel services + HTTP factory
packages/ui        mobile-first design system + FrontendModule types
modules/vouchers   vouchers backend + frontend manifest + migrations
fixtures/          7 receipts (receipts/) + expected JSON (expected/)
docs/              spec, plans, execution state, operations runbooks
Dockerfile.api     prod API image (multi-stage, non-root)
Dockerfile.web     prod nginx image (serves built PWA, proxies /api)
Dockerfile.testbox single-port test image (PWA + /api on one port)
docker-compose*.yml
```

---

## 2. Environment topology

### Dev/test — Fedora laptop (rootless Podman)

```text
Fedora laptop
  ~/Projects/farmer-erp  ──bind──▶  devbox-agent:/projects/farmer-erp
  ~/labpc                           (opencode + Node/npm + podman-remote)
    ├─ app-postgres (postgres:16)      app_dev / app_test / farmer_test
    ├─ labpc-net (shared podman network)
    ├─ devbox-registry (127.0.0.1:5000, loopback only)
    └─ testbox-app (0.0.0.0:8080 → :3000)  single-port image, app_test DB
```

- The **devbox-agent** is an isolated tool container; it edits the bind‑mounted source on the
  laptop and uses `podman-remote` to talk to the laptop's rootless Podman.
- **Testbox** runs the production‑style app image on one port (`:8080` on the LAN) against a
  dedicated `app_test` database.
- The local registry is **loopback only** (`127.0.0.1:5000`); never expose it to the LAN.

### Production — HP ProDesk server (Docker, no Proxmox)

```text
HP ProDesk server (Linux) with Docker + Compose v2.24+
  docker compose up -d --build  →  db + api + web (nginx)  →  APP_PORT (default 8080)
```

Production images are built by Docker from `Dockerfile.api` / `Dockerfile.web`. The Podman
lab and the testbox registry are **not** part of production. See
[`docs/operations/deployment-adaptation.md`](docs/operations/deployment-adaptation.md).

---

## 3. Prerequisites

Fedora laptop (dev/test):

- rootless **Podman** (`podman info` works), **podman-compose**, `git`, `curl`, `sudo`.
- `systemd --user` available (for the rootless Podman socket).
- Outbound access to Docker Hub + npm; optionally Google Gemini for AI.
- LAN port `8080` available for the testbox.

Production host (**HP ProDesk server**): Docker Engine + **Compose v2.24+**, `git`. No host
Node/npm/Postgres/browsers. Outbound access for image pulls/npm.

Ports:
- Testbox/LAN: `8080`.
- Dev only: `5173` (web), `3000` (api), `5432` (db) — bind localhost only.

---

## 4. One-time setup

Two repos are involved:

| Repo | Purpose | Location |
|---|---|---|
| `adm-recens/labpc` | host harness: devbox, Postgres, registry, testbox | `~/labpc` |
| `adm-recens/farmer-erp` | the application | `~/Projects/farmer-erp` |

```sh
# 1) host harness
git clone https://github.com/adm-recens/labpc ~/labpc
cd ~/labpc
cp devbox/.env.example devbox/.env
# edit devbox/.env: PROJECTS_DIR=~/Projects, PG_USER/PG_PASSWORD/PG_DB,
# REGISTRY_PORT=5000, provider API keys as needed
bash setup-laptop.sh

# 2) application
mkdir -p ~/Projects
git clone git@github.com:adm-recens/farmer-erp.git ~/Projects/farmer-erp
cd ~/Projects/farmer-erp
git checkout main            # or build/v1 for development work

# 3) start the agent
cd ~/labpc && bash devbox/opencode-host.sh
```

Verify the platform:

```sh
podman ps --format '{{.Names}} {{.Status}}'     # devbox-agent, app-postgres, devbox-registry
curl -fsS http://127.0.0.1:5000/v2/             # local registry OK
podman exec app-postgres psql -U admin -d app_dev -c 'select 1'
podman exec devbox-agent sh -c 'podman-remote info >/dev/null && echo podman-remote ok'
```

Detailed version: [`docs/operations/new-machine-setup.md`](docs/operations/new-machine-setup.md).

---

## 5. Canonical project state (read this first each session)

Execution is file‑based and authoritative — chat history and plan checkboxes are not.

- `AGENTS.md` — agent boot contract, branch rules, security.
- `docs/execution/PROTOCOL.md` — controller/implementer/reviewer loop, gates.
- `docs/execution/state.json` — canonical task ledger (never re‑dispatch `done`).
- `docs/execution/REQUIREMENTS.md` — requirement IDs (BR/FR/IR/…).
- `docs/execution/decisions.md` — decisions/errata (D‑xxx).
- `docs/execution/context-map.md` — ownership + interface deltas.
- `docs/execution/journal/`, `reviews/`, `tasks/` — evidence and packets.
- `docs/execution/backlog.md` — minor findings/ideas (never expand scope silently).

Branch rules: **`main` is the release branch**; implement on **`build/v1`**, then merge to
`main` after review/approval. One task per session; no opportunistic refactors.

---

## 6. Daily development loop

### 6.1 Start / sync

```sh
cd ~/Projects/farmer-erp
git fetch origin
git checkout build/v1
git pull --ff-only
git status                      # clean before work
node tools/agent/validate-state.mjs
```

Read the packet for your task (`docs/execution/tasks/<ID>.md`) and the interfaces it names.
Do not guess contracts; record ambiguity in `decisions.md`.

### 6.2 Inside the devbox agent

The repo is at `/projects/farmer-erp`; `app-postgres` is reachable by name.

```sh
cd /projects/farmer-erp
npm ci --no-audit --no-fund
npm run lint
npm run typecheck
npm run test -w @farmer/ui
npm run test -w @farmer/web
```

Root tests need a test database (create once per fresh host):

```sh
# inside the devbox (podman-remote talks to the host's rootless Podman)
podman-remote exec app-postgres psql -U admin -d app_dev -c \
  'CREATE DATABASE farmer_test OWNER admin;' || true
export DATABASE_URL="${DATABASE_URL:-postgres://admin:devpass@app-postgres:5432/app_dev}"
export TEST_DATABASE_URL=$(node -e \
  "const u=new URL(process.env.DATABASE_URL);u.pathname='/farmer_test';process.stdout.write(u.toString())")
NODE_ENV=test AI_PROVIDER=fake MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-test-uploads \
  npm test
```

### 6.3 Run the app locally (localhost only)

```sh
export DATABASE_URL="postgres://admin:devpass@app-postgres:5432/app_dev"
export MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-uploads
export ENABLED_MODULES=vouchers,suppliers AI_PROVIDER=disabled LOG_LEVEL=info
npm run dev -w @farmer/api                       # :3000

# second shell
VITE_API_PROXY_TARGET=http://127.0.0.1:3000 npm run dev -w @farmer/web   # :5173
```

Never publish dev ports to the LAN. Use `127.0.0.1` only.

### 6.4 Implement (TDD) and commit

1. Write the failing test for the packet behavior.
2. Implement the minimum to pass; run the packet's verification commands.
3. `lint`, `typecheck`, build; run the covering tests.
4. Self‑review the diff.
5. Commit with the task id at the end, e.g. `feat(web): … [P4-T04]`. Post‑release
   integration commits use `[TESTBOX]`. Do not commit secrets, `.env`, `node_modules`,
   generated review packages, or `dist`.
6. Write `docs/execution/tasks/<ID>.report.md`; the controller then updates
   `state.json`/journal/review and commits `docs(exec): complete <ID>`.

### 6.5 Release gate (run before merging)

```sh
cd /projects/farmer-erp
npm run lint && npm run typecheck
# root tests (as in 6.2), ui tests, web tests
npm run build -w @farmer/api && npm run build -w @farmer/web
git status                              # clean
git grep -nE 'AIza[0-9A-Za-z_-]{20,}|-----BEGIN .*PRIVATE KEY-----' || true
```

CI (`.github/workflows/ci.yml`) runs the container lint/typecheck/tests/builds, the
Playwright E2E profile, and builds the production images on GitHub.

---

## 7. Continuous development workflow (end‑to‑end)

1. **Choose work:** next `pending` packet in `state.json`, or a `backlog.md` item promoted
   to a task. Read `AGENTS.md`, `PROTOCOL.md`, `state.json`, recent `decisions.md`.
2. **Branch:** `git checkout build/v1` (never implement on `main`).
3. **Implement with tests** (section 6), keep scope to the packet.
4. **Document:** append decisions/errata; add minor findings to `backlog.md`; update
   `context-map.md` if interfaces change.
5. **Verify:** packet commands + release gate; record exact evidence in the report/journal.
6. **Deploy to testbox** (section 8) and manually exercise the changed flow at 390×844.
7. **Merge/push:** fast‑forward `main` to `build/v1` (or PR) after review; `git push origin
   main build/v1`. Human approval before deploying production.
8. **Release:** the HP ProDesk server pulls the merged `main` and deploys (section 9).

---

## 8. Testbox (LAN test deployment)

Testbox runs a **single image on one port** (`0.0.0.0:8080 → 3000`) against `app_test`,
serving the PWA and `/api` same‑origin. Full runbook:
[`docs/operations/testbox-deploy.md`](docs/operations/testbox-deploy.md).

```sh
# 1) build + push an immutable tag (git short SHA)
cd /projects/farmer-erp && TAG=$(git rev-parse --short HEAD)
podman-remote build -f Dockerfile.testbox -t "$LOCAL_REGISTRY/farmerapp:$TAG" .
podman-remote push --tls-verify=false "$LOCAL_REGISTRY/farmerapp:$TAG"

# 2) point testbox at the tag (host config, gitignored)
#    ~/labpc/testbox/.env:  APP_IMAGE=localhost:5000/farmerapp:<TAG>
#    ~/labpc/testbox/app.env: ENABLED_MODULES=vouchers,suppliers, AI_PROVIDER=gemini,
#      GEMINI_API_KEY=…, GEMINI_MODEL=…  (or AI_PROVIDER=fake for deterministic tests)

# 3) deploy on the host
cd ~/labpc && bash setup-testbox.sh
```

Verify:

- `http://127.0.0.1:8080/healthz` and `http://<laptop-lan-ip>:8080/healthz` → `{"status":"ok"}`
- `http://testbox-app:3000/healthz` (from devbox)
- UI at `http://<laptop-lan-ip>:8080` — scan/manual, dashboard, list/detail.

Notes:
- AI models change/disappear: verify `GEMINI_MODEL` in Google docs. `gemini-3.5-flash-lite`
  was the last working model; `AI_PROVIDER=fake` is deterministic (returns fixture 214) and
  is for tests only.
- Test credentials/keys live only in gitignored `testbox/.env` / `testbox/app.env`.
- Rollback: set `APP_IMAGE` to a previous tag and redeploy; migrations are forward‑only.

---

## 9. Production — HP ProDesk server (Docker, no Proxmox)

Production runs on the **HP ProDesk server** with Docker + Compose v2.24+. It uses the
nginx+api compose stack, **not** the testbox single‑port image.

```sh
git clone git@github.com:adm-recens/farmer-erp.git farmerApp
cd farmerApp
git checkout main
cp .env.example .env
# set POSTGRES_PASSWORD (strong), APP_PORT (default 8080), ENABLED_MODULES=vouchers,suppliers,
# optional APP_PIN + SESSION_SECRET (>=32), AI_PROVIDER/GEMINI_* or disabled
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:${APP_PORT:-8080}/healthz
curl -fsS http://127.0.0.1:${APP_PORT:-8080}/readyz
```

- Only `APP_PORT` is published; DB/uploads persist in `pgdata`/`uploads` volumes.
- Migrations run at API boot with a checksum guard (fail‑fast).
- Backup/restore: [`docs/operations/backup-restore.md`](docs/operations/backup-restore.md).
- Updates: backup → `git pull` on `main` → `docker compose up -d --build` → `/readyz`.
  Rollback: prior commit/tag + rebuild; restore DB backup if a schema change must be undone.
- Never run `docker compose down -v` without explicit intent (deletes data volumes).
- Off‑LAN access: put the stack behind a TLS reverse proxy with auth and enable PIN; never
  expose `8080` directly.

---

## 10. Data, secrets, and files to preserve

Never committed (move out‑of‑band between machines):

- `~/labpc/devbox/.env` (DB creds, provider keys, registry port)
- `~/labpc/testbox/.env` and `~/labpc/testbox/app.env` (test DB + AI config)
- any `.env` in the app (none by default); production `.env`

Data:

- `app_dev`, `app_test`, `farmer_test` on `app-postgres`; production `pgdata`/`uploads`.
- Carry data between laptops with `pg_dump`/`pg_restore` (and archive uploads if needed).
- `fixtures/` are tracked, so tests work on a fresh clone.

The application image bakes **no** secrets (only `NODE_ENV`, `PORT`, `MIGRATIONS_ROOT`,
`WEB_DIST_DIR`).

---

## 11. Git workflow

- `main` = release; `build/v1` = implementation. Fast‑forward `main` after review, or use a PR.
- Conventional commits; every task/integration commit ends with `[TASK_ID]` (post‑release
  work uses `[TESTBOX]`).
- Remote is SSH (`git@github.com:adm-recens/farmer-erp.git`). The devbox often has no key;
  configure an SSH key or HTTPS PAT (or push from the Fedora host):

```sh
# from the host (or after configuring keys)
git checkout main && git merge --ff-only build/v1
git push origin main build/v1
```

---

## 12. Testing matrix

| Layer | Command | Notes |
|---|---|---|
| Unit/integration (root) | `npm test` (with `TEST_DATABASE_URL`) | kernel, vouchers domain/API, fixture contracts; live Gemini skipped |
| UI | `npm run test -w @farmer/ui` | design-system components |
| Web | `npm run test -w @farmer/web` | jsdom component tests |
| E2E | `docker compose … --profile e2e run --rm e2e` | Playwright Chromium 390×844, fake AI; run on a Docker host/CI |
| Static | `npm run lint`, `npm run typecheck` | ESLint incl. module import boundary |
| Builds | `npm run build -w @farmer/api`, `-w @farmer/web` | API bundle + PWA dist |
| State | `node tools/agent/validate-state.mjs` | canonical ledger check |

Live Gemini smoke is environment‑gated (`LIVE_AI_TEST=1`, real key/image) and never in CI.

---

## 13. Troubleshooting

| Symptom | Fix |
|---|---|
| `podman-remote` cannot connect | `systemctl --user enable --now podman.socket`; ensure the socket mount is not relabeled `:Z`; re‑run `setup-laptop.sh` |
| Registry push `connection refused` / HTTPS error | `devbox-registry` down or HTTP loopback: use `--tls-verify=false` for `localhost:5000` |
| Registry reachable from LAN | It must bind `127.0.0.1:5000` only |
| `/healthz` 503 on testbox | DB/storage not ready: check `podman logs testbox-app`, `DATABASE_URL`, `app-postgres` |
| Scan says “AI is disabled” | testbox `AI_PROVIDER=disabled`; set `gemini` (+key/model) or `fake` for tests |
| AI “temporarily unavailable” | Gemini 503/429/timeout; retry, lower `AI_CONCURRENCY`, switch `GEMINI_MODEL` |
| Every scan returns voucher 214 | `AI_PROVIDER=fake`; switch to real `gemini` |
| “This voucher already exists” for a different photo | Fake provider returns 214 for everything; use real AI |
| Dashboard shows no data for Today | Ranges filter by **printed voucher date**; use Custom/All time to see other periods |
| `!override` error | Upgrade Docker Compose to v2.24+ (dev compose) |
| Port conflict | Change `APP_PORT`/`DEV_*` in `.env`; verify `docker compose config` |
| Old app runs after testbox deploy | Wrong `APP_IMAGE` tag; inspect `podman inspect testbox-app --format '{{.ImageName}}'` |
| ARM64 E2E failure | Playwright image is amd64-only; run E2E in CI or with amd64 emulation |

---

## 14. Reference

- Spec: [`docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md`](docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md)
- Plans: [`docs/superpowers/plans/`](docs/superpowers/plans/)
- Build/ops runbook: [`BUILDING.md`](BUILDING.md)
- Requirements: [`docs/execution/REQUIREMENTS.md`](docs/execution/REQUIREMENTS.md)
- Execution protocol: [`docs/execution/PROTOCOL.md`](docs/execution/PROTOCOL.md)
- Decisions/errata: [`docs/execution/decisions.md`](docs/execution/decisions.md)
- Testbox runbook: [`docs/operations/testbox-deploy.md`](docs/operations/testbox-deploy.md)
- New machine setup: [`docs/operations/new-machine-setup.md`](docs/operations/new-machine-setup.md)
- Backup/restore: [`docs/operations/backup-restore.md`](docs/operations/backup-restore.md)
- Deployment matrix: [`docs/operations/deployment-adaptation.md`](docs/operations/deployment-adaptation.md)
- Module authoring: [`docs/operations/module-authoring.md`](docs/operations/module-authoring.md)

### Notes on scope

- No Proxmox (or any hypervisor) is required or used. The Fedora laptop is the
dev/test environment; **production is the HP ProDesk server running Docker**.
- The `labpc` repo provides the host harness; this repo (`farmer-erp`) is the application.
- Podman is dev/test; Docker is production. Images are OCI‑compatible; Dockerfiles use
  standard Docker syntax.
