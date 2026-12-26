# Post-Release Sanity & Context Capture

- Date: 2026-12-26
- Branch: `build/v1` (HEAD `d3ed1e6`; `main` same tree)
- Scope: post-release testbox packaging, dashboard UX, AI model, and a full build/deploy sanity pass.
- Decisions: D-043..D-048. Ops runbook: `docs/operations/testbox-deploy.md`.

## Builds (podman-remote)

| Artifact | Tag | Result |
|---|---|---|
| Testbox single-port | `localhost:5000/farmerapp:d3ed1e6` (digest `sha256:c3fd1fe8…`) | build + push exit 0 |
| Prod API | `localhost/farmerapp-api:sanity` (digest `sha256:6aea5370…`) | build exit 0 |
| Prod Web | `localhost/farmerapp-web:sanity` (digest `sha256:07cef756…`) | build exit 0 |

The testbox tree at `d3ed1e6` is identical to `b00a064` (same image digest); the tag tracks the
current commit.

## Test / static gate (all exit 0)

- `npm run lint` → 0; `npm run typecheck` → 0 (6 workspaces).
- Root suite (`NODE_ENV=test AI_PROVIDER=fake`, `farmer_test`) → **17 files / 56 passed | 1 skipped**.
- `@farmer/ui` → **4 passed**; `@farmer/web` → **10 files / 26 passed**.
- Builds: `apps/api/dist/server.js` + `server-single-port.js`; `apps/web/dist/` with
  `manifest.webmanifest`, `sw.js`, `icon.svg`.

## Deployment (testbox)

- Image `localhost:5000/farmerapp:d3ed1e6`, container `testbox-app`, `labpc-net`,
  `0.0.0.0:8080→3000`, runs as `uid=1000(node)`.
- Migrations applied at boot: `core 0001_core`, `vouchers m_vouchers_0001_init`.
- Endpoints: `/healthz` 200 `{"status":"ok"}`; `/readyz` 200 `{"status":"ready"}`;
  `/` 200 HTML; `/api/v1/modules` 200 (vouchers); `/api/v1/auth/me` 200 (LAN trust mode).
- URLs: host `http://127.0.0.1:8080/healthz`; LAN `http://192.168.2.32:8080/healthz` (200);
  devbox `http://testbox-app:3000/healthz`.
- Registry exposure: `5000/tcp -> 127.0.0.1:5000` only.

## Functional smoke

- Real Gemini (`gemini-3.5-flash-lite`) scan of fixture 181 → **201 in 1.69s**, `voucherNo 181`,
  `deductionsTotal 991.50`; confirm 200; cleanup delete 200.
- List `/api/v1/vouchers?status=confirmed&limit=100` → total 2; rows include `deductionsTotal`.
- Dashboard (390×844): ranges Today/This month/Custom/All time (voucher date), sortable/searchable
  high-level table (Voucher date · Voucher number · Supplier name · Total quantity · Gross ·
  Deduction · Grand total), no Voucher ID column; Scan voucher → `/capture`.

## Security / hygiene

- No `.env` tracked; `git grep` finds no key material (`AIza…`, private keys).
- Image bakes no secrets (only `NODE_ENV`, `PORT`, `MIGRATIONS_ROOT`, `WEB_DIST_DIR`).
- Registry loopback-only; app LAN-exposed on `:8080` by design; non-root runtime.

## Known open items (see `backlog.md`)

- Agent `git push` blocked (SSH remote, no key in devbox) — TB-04.
- Dashboard table caps at 100 vouchers; add pagination/server search — TB-01.
- Testbox uploads ephemeral; add a volume if needed — TB-05.
- Single-port image health smoke not yet in CI — TB-03.
- Literal `docker compose` E2E/backup/manual browser smoke still to be re-run on a Docker host — P5-T04-M1.

## Docker-compatibility check (prod artifacts)

- Ran the built prod artifacts with `postgres:16-alpine` on a private network mirroring the
  compose service names (`db`, `api`, `web`):
  - `farmerapp-api:sanity` (Dockerfile.api prod) reached `/readyz`; ran as `uid 1000(node)`.
  - `farmerapp-web:sanity` (Dockerfile.web prod → nginx) served `/` (HTML) and proxied
    `/healthz` 200, `/readyz` 200, `/api/v1/modules` 200, `/api/v1/auth/me` 200.
- Confirms the artifacts are Docker/OCI-native; Podman was only the devbox/testbox runtime.
  Prod builds/tags on Docker need no Podman-specific steps.
