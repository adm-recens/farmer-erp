# Testbox Deployment (single-port image)

The testbox runs Farmer App as **one image on one port**, against the shared `app-postgres`
database, serving the web PWA and the `/api` on the same origin. It is the post-release
integration path (source → image → registry → testbox). The v1 prod contract (nginx + api
compose) is unchanged.

## 1. Architecture

```
devbox-agent (/projects/farmer-erp)          Fedora host (rootless podman)
  podman-remote build/push  ───────────────▶  devbox-registry (127.0.0.1:5000, loopback only)
                                                     │ pull
  source code (bind mount)                          ▼
                                            testbox-app  (labpc-net)
                                              image: localhost:5000/farmerapp:<tag>
                                              0.0.0.0:8080 -> :3000   (LAN)
                                              DB: app_test @ app-postgres:5432
                                              env: testbox/app.env (gitignored)
```

- **Artifact:** `Dockerfile.testbox` → multi-stage build; runtime runs
  `node dist/server-single-port.js` as user `node` (uid 1000).
- **Entrypoint:** `apps/api/src/server-single-port.ts` builds the normal kernel context
  (including migrations), serves the built SPA from `WEB_DIST_DIR`, delegates `/api/*` and
  `/readyz` to the v1 app, and exposes `/healthz` = **2xx only when DB + storage are ready**.
  Listens on `0.0.0.0:${PORT:-3000}` and honors `DATABASE_URL`.
- **Image tag:** immutable git short SHA (`localhost:5000/farmerapp:<sha>`). Avoid `latest`.
- **Registry:** `devbox-registry` is bound `127.0.0.1:5000` on the host — **never** expose it to LAN.

## 2. Build & push (devbox-agent)

```sh
cd /projects/farmer-erp
TAG=$(git rev-parse --short HEAD)
podman-remote build -f Dockerfile.testbox -t "$LOCAL_REGISTRY/farmerapp:$TAG" .
podman-remote push --tls-verify=false "$LOCAL_REGISTRY/farmerapp:$TAG"
```

`$LOCAL_REGISTRY` is `localhost:5000` (devbox env). The build context is streamed to the
host podman; `.dockerignore` keeps `node_modules`, `.git`, `dist`, and docs out.

## 3. Host configuration (gitignored)

`testbox/.env` (host config used by `setup-testbox.sh`):

```dotenv
APP_IMAGE=localhost:5000/farmerapp:<sha>
APP_BUILD_CONTEXT=
APP_DOCKERFILE=Dockerfile
APP_PORT=3000
TESTBOX_HOST_PORT=8080
TESTBOX_HEALTH_PATH=/healthz
TEST_DB_USER=app_test
TEST_DB_PASSWORD=<test-only>
TEST_DB_NAME=app_test
```

`testbox/app.env` (injected into the container; **no DATABASE_URL** — compose injects it):

```dotenv
NODE_ENV=production
ENABLED_MODULES=vouchers,suppliers
# AI: real Gemini (test-only key; never commit)
AI_PROVIDER=gemini
GEMINI_API_KEY=<test-only key>
GEMINI_MODEL=gemini-3.5-flash-lite
AI_TIMEOUT_MS=60000
AI_MAX_ATTEMPTS=2
AI_CONCURRENCY=1
UPLOAD_DIR=/data/uploads
APP_TIMEZONE=Asia/Kolkata
ROUNDING_TOLERANCE_PAISE=100
LOG_LEVEL=info
```

- Deterministic E2E/tests use `AI_PROVIDER=fake` (returns fixture 214) — do not use fake in
  production. `fake` is rejected when `NODE_ENV=production`.
- Real-Gemini models change/overload: `gemini-helium` was 503 and `gemini-3.8-flash` timed out;
  `gemini-3.5-flash-lite` worked. Verify the current model in Google docs; update
  `GEMINI_MODEL` and recreate the container.
- Secrets stay only in gitignored `testbox/.env` / `testbox/app.env`. The image bakes **no**
  secrets (only `NODE_ENV`, `PORT`, `MIGRATIONS_ROOT`, `WEB_DIST_DIR`).

## 4. Deploy on the Fedora host

```sh
cd ~/labpc
# ensure app-postgres + labpc-net + devbox-registry are up (setup-laptop.sh)
bash setup-testbox.sh
```

`setup-testbox.sh` ensures the `app_test` role/DB, pulls the image (`--tls-verify=false` for
loopback), recreates `testbox-app`, and polls `/healthz`.

**Devbox limitation:** `setup-testbox.sh` requires host `podman`/`podman-compose`, which the
devbox does not have (only `podman-remote`). From the devbox, the equivalent host steps are:

```sh
cd /workspace && set -a; source devbox/.env; source testbox/.env; set +a
TAG=$(cd /projects/farmer-erp && git rev-parse --short HEAD)
podman-remote pull --tls-verify=false "localhost:5000/farmerapp:$TAG"
podman-remote rm -f testbox-app
podman-remote run -d --name testbox-app --hostname testbox-app --network labpc-net \
  -e PORT=3000 \
  -e DATABASE_URL="postgresql://$TEST_DB_USER:$TEST_DB_PASSWORD@app-postgres:5432/$TEST_DB_NAME" \
  --env-file /workspace/testbox/app.env \
  -v testbox-uploads:/data/uploads \
  -p 0.0.0.0:8080:3000 \
  "localhost:5000/farmerapp:$TAG"
```

## 5. Verify (exact URLs)

- Host local: `http://127.0.0.1:8080/healthz` → `{"status":"ok"}`
- LAN: `http://<host-lan-ip>:8080/healthz` (e.g. `http://192.168.2.32:8080/healthz`)
- Devbox (labpc-net): `http://testbox-app:3000/healthz`
- Same-origin: `/` (HTML), `/readyz` (`{"status":"ready"}`), `/api/v1/modules`, `/api/v1/auth/me`.

Sanity checklist:

```sh
# health + readiness
curl -fsS http://127.0.0.1:8080/healthz
curl -fsS http://127.0.0.1:8080/readyz
# migrations applied
podman exec app-postgres psql -U app_test -d app_test -c \
  "select module_id, version from core.schema_migrations;"
# non-root + port
podman exec testbox-app id
podman exec testbox-app sh -c 'netstat -ltn | grep 3000'
# registry exposure must be loopback
podman port devbox-registry          # 5000/tcp -> 127.0.0.1:5000
```

## 6. Data & migrations

- `app_test` lives on the shared `app-postgres`; data persists across redeploys.
- Migrations run at container startup against `DATABASE_URL` (checksum guard fails fast if an
  applied migration changed).
- Uploads are written to `/data/uploads`; the testbox compose/run config mounts the named
  volume `testbox-uploads` there so receipt images survive container recreation and redeploys.
  If you run the container manually, include `-v testbox-uploads:/data/uploads`.
  Missing files (e.g., data created before the volume existed) now return 404 and the UI shows
  an “Image unavailable” placeholder instead of a 500/broken image; re-upload if the photo is
  needed.

### 6.1 Image perceptual-hash backfill

After a deploy that adds the image perceptual-hash migration, run once:

```sh
podman exec testbox-app node dist/reindex-phash.js
podman exec app-postgres psql -U app_test -d app_test -tAc \
  "select count(*) from mod_vouchers.images where phash is null"
```

Idempotent. A non-zero count after a clean run means missing/corrupt upload files; the script
exits non-zero and logs only ids/storage keys. Re-run after restoring files.

## 7. Rollback

Set `APP_IMAGE` in `testbox/.env` back to a previous tag (old tags remain in the registry) and
re-run `setup-testbox.sh` / the podman-remote equivalent. Migrations are forward-only; use a
backward-compatible migration or reset the test DB for iteration.

## 8. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `/healthz` 503 | DB/storage not ready; check `podman logs testbox-app`, `DATABASE_URL`, `app-postgres`, `/data/uploads` writable |
| Scan says "AI is disabled" | `AI_PROVIDER=disabled`; set `AI_PROVIDER=gemini` (+key/model) or `fake` for tests |
| Scan says "AI temporarily unavailable" | Gemini 503/429/timeout; retry, lower `AI_CONCURRENCY`, or switch `GEMINI_MODEL` |
| Every scan returns the same voucher (214) | `AI_PROVIDER=fake`; switch to `gemini` for real extraction |
| “This voucher already exists” after different uploads | With fake provider all scans return 214; use real AI. Same receipt twice is a legitimate duplicate |
| `pull ... HTTPS` error | Local registry is HTTP; use `--tls-verify=false` for `localhost:5000` |
| Registry reachable from LAN | Wrong binding; it must be `127.0.0.1:5000` only |
| Image not found | Tag not pushed or wrong ref; `podman exec devbox-registry wget -qO- http://127.0.0.1:5000/v2/_catalog` |

## 9. Notes

- Test credentials and test AI keys are **test-only** and must never be promoted to prod.
- Never print container environment values (`inspect … .Config.Env`, `exec … env`); see
  `docs/operations/testbox-maintenance.md` for secret-safe inspection, rotation, retention and
  garbage collection.
- Prod uses the same image/env/health contract later, with a TLS+token registry; do not
  rebuild for promotion — promote the tested tag.
