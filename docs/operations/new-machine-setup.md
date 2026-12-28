# New Machine Setup — Dev/Test Environment

How to reproduce the lab dev→test environment on a new machine (the "labpc" pattern:
Fedora host + rootless Podman + `devbox-agent` + local registry + `app-postgres` +
`testbox`). Production is separate (Docker host); see `deployment-adaptation.md`.

Two repos are involved:

| Repo | Purpose | Where |
|---|---|---|
| `adm-recens/labpc` | host/devbox/testbox harness, scripts, docs | `~/labpc` on the host |
| `adm-recens/farmer-erp` | the application | `~/Projects/farmer-erp` (mounted at `/projects/farmer-erp` in devbox) |

## 0. Prerequisites (host)

- Fedora (or similar) with **rootless Podman**, `podman-compose`, `git`, `curl`, `sudo`.
- Rootless Podman works: `podman info` (no root); `systemctl --user` available.
- Required ingress (outbound): Docker Hub + npm; optional Google Gemini.
- Docker + Compose v2.24+ is only needed on the **production** host, not this lab.
- Ports: LAN `8080` for testbox; dev ports `5173/3000/5432` local only.

## 1. Clone + configure the harness (`labpc`)

```sh
git clone https://github.com/adm-recens/labpc ~/labpc
cd ~/labpc
cp devbox/.env.example devbox/.env
# edit devbox/.env: PG_USER/PG_PASSWORD/PG_DB (defaults admin/devpass/app_dev),
# PROJECTS_DIR (e.g. /home/<you>/Projects), REGISTRY_PORT=5000,
# OPENROUTER_API_KEY / GEMINI_API_KEY if used by opencode,
# and optionally copy your existing devbox/.env from the old machine (out-of-band).
```

Bootstrap the host containers (idempotent):

```sh
bash setup-laptop.sh
```

This enables the rootless Podman socket, builds `devbox:latest`, and starts
`devbox-agent`, `app-postgres` (admin/app_dev), `labpc-net`, and `devbox-registry`
(`127.0.0.1:5000`, loopback only).

Verify:

```sh
podman ps --format '{{.Names}} {{.Status}}'
curl -fsS http://127.0.0.1:5000/v2/          # {} / v2 ok
podman exec app-postgres psql -U admin -d app_dev -c 'select 1'
podman exec devbox-agent sh -c 'podman-remote info >/dev/null && echo podman-remote ok'
```

## 2. Get the application source

```sh
mkdir -p ~/Projects
git clone git@github.com:adm-recens/farmer-erp.git ~/Projects/farmer-erp
cd ~/Projects/farmer-erp
git checkout main            # release; or build/v1 for development work
```

`PROJECTS_DIR` must contain the repo so the agent sees `/projects/farmer-erp`.
Fixtures (`fixtures/receipts`, `fixtures/expected`) are tracked — no extra sample-photo copy
needed.

## 3. Start the devbox agent

```sh
cd ~/labpc
bash devbox/opencode-host.sh     # or: podman-compose -f devbox/compose.yaml up -d
# then open opencode inside the agent (see labpc README)
```

Inside the agent the repo is at `/projects/farmer-erp` and `app-postgres` is reachable by
name (`DATABASE_URL` is injected by the devbox compose).

## 4. Dev loop (D-011 adapter: host Node/npm inside the devbox)

```sh
cd /projects/farmer-erp
npm ci --no-audit --no-fund

# tests use a separate DB; create it once on a fresh host:
podman exec app-postgres psql -U admin -d app_dev -c 'CREATE DATABASE farmer_test OWNER admin;' || true
export TEST_DATABASE_URL=$(node -e "const u=new URL(process.env.DATABASE_URL);u.pathname='/farmer_test';process.stdout.write(u.toString())")
NODE_ENV=test AI_PROVIDER=fake MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-test-uploads \
  npm test

npm run lint && npm run typecheck
npm run test -w @farmer/ui && npm run test -w @farmer/web
npm run build -w @farmer/api && npm run build -w @farmer/web
```

Run the app locally (127.0.0.1 only, never LAN):

```sh
export DATABASE_URL="postgres://admin:devpass@app-postgres:5432/app_dev"
export MIGRATIONS_ROOT=$PWD UPLOAD_DIR=$PWD/.tmp-uploads ENABLED_MODULES=vouchers,suppliers AI_PROVIDER=disabled
npm run dev -w @farmer/api            # :3000
# in another shell:
VITE_API_PROXY_TARGET=http://127.0.0.1:3000 npm run dev -w @farmer/web   # :5173
```

## 5. Testbox (LAN test image)

Host config (gitignored; copy from the old machine or create):

- `~/labpc/testbox/.env` — `APP_IMAGE`, `APP_PORT=3000`, `TESTBOX_HOST_PORT=8080`,
  `TESTBOX_HEALTH_PATH=/healthz`, `APP_BUILD_CONTEXT=`, `TEST_DB_*`.
- `~/labpc/testbox/app.env` — non-secret app env + AI mode (`AI_PROVIDER=gemini` +
  test-only `GEMINI_API_KEY`/`GEMINI_MODEL`, or `fake` for deterministic tests).
  `DATABASE_URL` is injected by compose; do not put it here.

Build/push/deploy (details: `docs/operations/testbox-deploy.md`):

```sh
cd /projects/farmer-erp && TAG=$(git rev-parse --short HEAD)
podman-remote build -f Dockerfile.testbox -t "$LOCAL_REGISTRY/farmerapp:$TAG" .
podman-remote push --tls-verify=false "$LOCAL_REGISTRY/farmerapp:$TAG"

# on the host:
cd ~/labpc && bash setup-testbox.sh
# or from devbox, use the podman-remote equivalent in docs/operations/testbox-deploy.md
```

Verify: `http://127.0.0.1:8080/healthz`, `http://<host-lan-ip>:8080/healthz`,
`http://testbox-app:3000/healthz` (from devbox).

## 6. Preserve data/secrets (if migrating an existing setup)

Gitignored files are **not** in git — move them out-of-band:

- `labpc/devbox/.env`, `labpc/testbox/.env`, `labpc/testbox/app.env`
- any `.env` in `farmer-erp` (none by default)
- AI keys, DB passwords, PIN/SESSION_SECRET — never commit.

Data lives in Podman volumes/DBs:

- `app_dev` / `app_test` on `app-postgres`; uploads in the app containers.
- To carry data over: `pg_dump`/`pg_restore` the databases (and archive uploads if needed).
  Fresh machine can start empty; `fixtures/` cover tests.

## 7. Git credentials

The remote is SSH (`git@github.com:adm-recens/farmer-erp.git`) and the devbox commonly has
no key. Configure one of:

- Add an SSH key inside the devbox (or host) and register it on GitHub; `ssh -T git@github.com`.
- Or use HTTPS + a PAT/credential helper on the host.
- Or push from the Fedora host.

Publish: fast-forward `main` to `build/v1` (or merge via PR) and `git push origin main build/v1`.

## 8. Production — HP ProDesk server (Docker)

Not this lab. On the **HP ProDesk server** with Docker + Compose v2.24+:

```sh
git clone git@github.com:adm-recens/farmer-erp.git farmerApp
cd farmerApp && git checkout main
cp .env.example .env      # set DB password, APP_PORT, ENABLED_MODULES, optional PIN/AI
docker compose up -d --build
curl -fsS http://127.0.0.1:${APP_PORT:-8080}/healthz
curl -fsS http://127.0.0.1:${APP_PORT:-8080}/readyz
```

See `deployment-adaptation.md` / `backup-restore.md`. The testbox image/registry is not used
in production.

## 9. Post-setup sanity gate

```sh
cd /projects/farmer-erp
node tools/agent/validate-state.mjs        # 32 tasks done
npm run lint && npm run typecheck
# tests/builds as in §4
podman ps                                   # app-postgres, devbox-agent, devbox-registry
curl -fsS http://127.0.0.1:5000/v2/
curl -fsS http://127.0.0.1:8080/healthz     # testbox
git status                                  # clean; no .env tracked
```

## Notes / pitfalls

- **LAN IP changes** on a new machine: testbox URLs change; ensure firewalld allows `8080`.
- **`!override`** in `docker-compose.dev.yml` needs Compose v2.24+ (dev only).
- **Podman vs Docker:** Podman is for this lab; prod uses Docker. Images are OCI-compatible.
- **ARM64:** the Playwright image is amd64-only; run E2E in CI or with emulation.
- **Registry** must stay `127.0.0.1:5000`; never expose it to LAN.
- **AI model names** change: verify `GEMINI_MODEL`; test keys never promote to prod.
- **Do not copy** `node_modules`, `dist`, or secrets through git; `npm ci` rebuilds deps.
