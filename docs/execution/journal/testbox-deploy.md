# Testbox Deploy — single-port image (post-release)

- Date: 2026-12-26
- Branch: `build/v1`
- Commits: 3cedd3b (D-043 decision), 1dd2fe0 (testbox packaging)
- Image: `localhost:5000/farmerapp:1dd2fe0` (digest `sha256:a962d6b7…b3b4e`), pushed to loopback registry.
- Decision: D-043 (additive single-port packaging; v1 prod compose/Dockerfiles/server.ts unchanged).

## Build & push (devbox-agent → host podman)
```
podman-remote build -f Dockerfile.testbox -t localhost:5000/farmerapp:1dd2fe0 .        # exit 0
podman-remote push --tls-verify=false localhost:5000/farmerapp:1dd2fe0                # exit 0
# registry catalog: {"repositories":["farmerapp"]}; devbox-registry bound 127.0.0.1:5000 only
```

## Deploy (host script limitation + podman-remote equivalent)
- `bash setup-testbox.sh` on the Fedora host was attempted from devbox: blocked with
  `[ERR] podman missing` (devbox has only `podman-remote`; no host `podman`/`podman-compose`).
- Equivalent host steps executed via `podman-remote`:
  - Ensured `app_test` role/db on `app-postgres` (idempotent SQL from `setup-testbox.sh`).
  - `podman-remote pull --tls-verify=false localhost:5000/farmerapp:1dd2fe0`.
  - Recreated `testbox-app` on `labpc-net`, `0.0.0.0:8080->3000`, env:
    `PORT=3000`, `DATABASE_URL=…@app-postgres:5432/app_test`, `--env-file /workspace/testbox/app.env`.
  - Container runs as uid/gid `1000(node)`; listens `0.0.0.0:3000`.
  - Startup logs: `migration applied` (core `0001_core`, vouchers `m_vouchers_0001_init`),
    then `testbox app listening` with `webDist=/app/web hasWeb=true`.

## Config (gitignored, /workspace/labpc repo)
- `testbox/.env`: `APP_IMAGE=localhost:5000/farmerapp:1dd2fe0`, `APP_PORT=3000`,
  `TESTBOX_HOST_PORT=8080`, `TESTBOX_HEALTH_PATH=/healthz`, `APP_BUILD_CONTEXT=`, test DB creds.
- `testbox/app.env` (non-secret): `NODE_ENV=production`, `ENABLED_MODULES=vouchers`,
  `AI_PROVIDER=disabled`, `UPLOAD_DIR=/data/uploads`, `APP_TIMEZONE`, `ROUNDING_TOLERANCE_PAISE`, `LOG_LEVEL`.
- No secrets are baked into the image (image ENV: NODE_ENV/PORT/MIGRATIONS_ROOT/WEB_DIST_DIR only).

## Verification URLs (exact)
- Host local: `http://127.0.0.1:8080/healthz` → 200 `{"status":"ok"}`
- LAN: `http://192.168.2.32:8080/healthz` → 200 `{"status":"ok"}`
- Devbox (shared labpc-net): `http://testbox-app:3000/healthz` → 200 `{"status":"ok"}`
- Same-origin UI/API: `/` → 200 HTML; `/api/v1/modules` → 200 (vouchers); `/readyz` → 200 `{"status":"ready"}`.

## Basic flow smoke
- `GET /api/v1/auth/me` → 200 `{authenticated:true,pinRequired:false}` (LAN trust mode, no PIN).
- `POST /api/v1/vouchers` → 201 (manual draft); `GET /api/v1/vouchers?limit=5` → total 1; `DELETE /api/v1/vouchers/:id` → 200.

## Notes
- Registry exposure: `5000/tcp -> 127.0.0.1:5000` only (not LAN).
- Test creds/APP_PIN are test-only and must not be promoted to prod.
- Requirements: FR-08, NR-02, NR-06, PR-01, PR-07 (testbox packaging/integration).

## Update (2026-12-26, post-release iteration)

- Current deployed image: `localhost:5000/farmerapp:d3ed1e6`.
- Testbox AI: real Gemini `gemini-3.5-flash-lite` (config in gitignored `testbox/app.env`).
  `AI_PROVIDER=fake` is deterministic for tests only; `gemini-helium` was 503 / `gemini-3.8-flash` timed out.
- Dashboard: voucher-date ranges (`Today` default, `All time` last), dedicated Scan button, and a
  sortable/searchable high-level table (Voucher date · Voucher number · Supplier name · Total quantity ·
  Gross · Deduction · Grand total). Deductions breakdown and daily/monthly sections removed.
- Durable runbook: `docs/operations/testbox-deploy.md`.
- Full sanity evidence: `docs/execution/journal/post-release-sanity.md`.
