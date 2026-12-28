# Labpc Devbox Execution — Farmer ERP (historical record)

Status: complete / historical. Canonical state lives in
`docs/execution/state.json`, `docs/execution/journal/`, and
`docs/execution/reviews/`. This file records how the app was built on the
reusable `labpc` host harness; it is not a live tracker.

## Outcome

- Repo `adm-recens/farmer-erp` built on branch `build/v1`, merged to `main`
  (`a1b8938`, "Supplier review fixes and execution context into main").
- Plans P1–P16; 67/67 tasks done (`state.json` `currentTask: null`).
- `VERSION` 1.0.3.0 (plus retroactive supplier module `1.0.1.3`).
- Testbox image `localhost:5000/farmerapp:suppliers-8ef3174-6`,
  `ENABLED_MODULES=vouchers,suppliers`, `/healthz` ok.

## Harness (labpc) used

- `devbox-agent`: Node 24/npm/git + `podman-remote` to the host rootless podman
  socket (`security_opt: label=disable`; host SELinux stays Enforcing).
- `app-postgres` (shared Postgres; dev `app_dev`, tests `farmer_test`, testbox
  `app_test`), `devbox-registry` (`registry:2`, loopback only
  `127.0.0.1:5000`), `testbox-app` (LAN `:8080`).
- Shared network `labpc-net`; project bind mount `~/Projects/farmer-erp` →
  `/projects/farmer-erp`.

## Operating conventions

- Provider keys via gitignored `labpc/devbox/.env` env vars (e.g.
  `GEMINI_API_KEY` forwarded into the agent); never commit secrets.
- Prompts delivered as files under `~/Projects/_prompts/*.md`
  (`/projects/_prompts/*.md` in the agent) to avoid TUI paste issues.
- Runtime adapter D-011: `docker compose ... run --rm node <args>` →
  `npm <args>`; entrypoint `node tools/agent/<script>.mjs` → `node ...`;
  container proofs via `podman-remote build`. See
  `docs/execution/decisions.md` (D-011).

## Guardrails

- Registry loopback-only; only `testbox-app` is LAN-exposed.
- No destructive volume commands without explicit approval.
- Test credentials and the smoke app never promote to prod.
