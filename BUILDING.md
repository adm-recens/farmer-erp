# Building Farmer App — Start Here

This repo is **planning + agentic execution setup only** right now. It is **not buildable yet**: no application source, `package.json`, Dockerfiles, or app compose stack exist until Plan 1 is executed. Follow this runbook on a Docker-capable host using OpenCode (or any agent/human following the same file-based protocol).

Normative docs:
- `AGENTS.md` — agent boot contract and rules
- `docs/execution/PROTOCOL.md` — controller/implementer/reviewer loop, gates, recovery
- `docs/execution/REQUIREMENTS.md` — requirement IDs, confirmed assumptions, traceability, gates
- `docs/execution/state.json` — canonical task ledger (29 tasks, starts all `pending`)
- `docs/execution/tasks/` — task packets (`P1-T01`..`P1-T11` already generated)
- `docs/execution/decisions.md` — decisions and errata (`D-001`..`D-010`)
- `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md` — approved spec
- `docs/superpowers/plans/` — 5 phased implementation plans

Host runtime contract: **Docker Engine/Desktop with Compose v2.24+** + **git** only. Never run Node/npm/Postgres/browsers on the host.

---

## 1. Transfer repo to the target host

The repo currently has no git remote. Transport it with a bundle (or push to a git remote of your choice).

On the authoring machine (repo root):

```sh
git bundle create farmerapp.bundle --all
```

Transfer `farmerapp.bundle` **plus the 10 original root `*.jpg` sample photos separately** (they are gitignored; Plan 5 Task 1 needs the 7 unique receipts). Do **not** transfer `.env` or secrets.

On the target host:

```sh
git clone farmerapp.bundle farmerApp
cd farmerApp
git checkout build/v1
# copy the original *.jpg sample photos into this repo root
git status --short   # must be clean (photos are gitignored)
```

If using a remote instead: clone it, `git checkout build/v1`.

## 2. Development host — preflight

Required on the dev host:
- Docker Engine/Desktop, Compose **v2.24+** (`!override` in dev compose requires it)
- git
- OpenCode installed (`opencode --version`) with a configured model provider
- Outbound network for Docker Hub + npm (`node:20-alpine`, `postgres:16-alpine`, `nginx:alpine`)
- Before Plan 3: `GEMINI_API_KEY` and outbound access to Google Gemini; verify current official model name into `GEMINI_MODEL`
- No host Node/npm/Postgres/browsers

Verify repo state:

```sh
docker compose version          # v2.24+
git status && git branch        # clean, build/v1
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/validate-state.mjs
```

Expected: `validate-state: OK (29 tasks: pending=29)`.

`docker-compose.tools.yml` provides `node:20-alpine` for helpers (`install`, scripts, etc.) with the repo bind-mounted at `/workspace`. Never install npm packages on the host.

## 3. Start OpenCode as Controller

```sh
cd farmerApp
opencode
```

Project `AGENTS.md` is loaded automatically. The **Controller never implements app code**. It dispatches fresh implementer/reviewer contexts per `docs/execution/PROTOCOL.md`.

### Controller first prompt

```text
You are Controller for farmerApp on branch build/v1. Read AGENTS.md, docs/execution/PROTOCOL.md,
docs/execution/state.json, docs/execution/decisions.md, docs/execution/context-map.md, and
docs/execution/REQUIREMENTS.md. Do not implement code yourself. Follow PROTOCOL.md exactly.
Execute only task P1-T01: confirm packet docs/execution/tasks/P1-T01.md, record BASE=git rev-parse HEAD,
dispatch a fresh implementer subagent (or fresh OpenCode session if subagents unavailable) with only
AGENTS.md + packet path + report path docs/execution/tasks/P1-T01.report.md + BASE + branch rule.
After implementer returns, generate the review package with the container helper, dispatch a fresh
reviewer, resolve the fix loop, then update state/journal and commit execution docs. Stop when P1-T01
is done or you must return NEEDS_CONTEXT/BLOCKED.
```

### Implementer dispatch prompt (fresh context only)

```text
Read AGENTS.md and docs/execution/tasks/P1-T01.md first. The packet is your requirements; use exact
values verbatim. Implement test-first, run verification commands via Docker Compose, commit with
message ending [P1-T01], write docs/execution/tasks/P1-T01.report.md per PROTOCOL.md. Do not edit
state.json, plans, spec, reviews, or other tasks. Return only status, commits, one-line test summary,
concerns.
```

If OpenCode subagents are unavailable/inappropriate, open a fresh OpenCode session per role and paste the same prompt. Protocol outputs are identical.

### Review package and reviewer

After the implementer commits:

```sh
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/review-package.mjs <BASE> HEAD
```

This prints `docs/execution/reviews/packages/<base7>..<head7>.md` (gitignored; regenerate from commit hashes if missing). Dispatch a **fresh** reviewer with only:
- packet path
- report path
- printed package path
- verbatim constraints from packet

Reviewer writes `docs/execution/reviews/<ID>.md` with both verdicts: **Spec compliance PASS/FAIL** and **Code quality APPROVED/CHANGES** (`PROTOCOL.md` §4). Fixes loop until clean. Controller then updates `state.json`, writes `journal/<ID>.md`, commits `docs(exec): complete <ID>` and selects the next task.

### Repeat per task

- One task at a time; strict serial by default; fresh implementer + fresh reviewer.
- Never re-dispatch tasks marked `done`; recovery/compaction procedure is `PROTOCOL.md` §9.
- Tasks are ordered in `state.json.taskOrder`; dependencies must be `done` first.
- `append [TASK_ID]` to every task commit message (even where plan examples omit it).

## 4. Plan milestones and gates

### Plan 1 — Foundation & Kernel (`P1-T01..P1-T11`)

Packets already exist in `docs/execution/tasks/`. Run sequentially. Milestones:
- **P1-T02**: compose stack + Dockerfiles exist; dev compose uses `!override` for ports. Verify resolved dev config publishes only `5173` (web), `3000` (api), `5432` (db optional); **no** base `8080` in dev. Test stack publishes no host ports.
- **P1-T10**: API bootstrap + minimal web shell; production build proof.
- **P1-T11**: baseline CI + README + Plan 1 acceptance checks. Do not start Plan 2 until Plan 1 acceptance is green and controller marks P1-T11 `done`.

### Plan 2 — Vouchers Domain & API (`P2-T01..P2-T04`)

Before starting Plan 2, packetize just-in-time (controller):

```sh
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/build-packets.mjs 02
```

- Validate packet interfaces against completed P1 journals/context-map before dispatch.
- **P2-T04 is large**; if packet exceeds ~400 lines, controller splits into ordered sub-packets (`P2-T04A`, `P2-T04B`, ...) recorded in state (scope unchanged; protocol §8).
- P2-T04 includes R-01 lookup endpoints `GET /api/v1/vouchers/agents` and `/suppliers`.
- Run Plan 2 acceptance before Plan 3.

### Plan 3 — AI Extraction (`P3-T01..P3-T03`)

Before starting:

```sh
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/build-packets.mjs 03
```

Preflight (D-006 / R-02, required before P3 signoff):
1. Obtain `GEMINI_API_KEY`; set it only in container env/.env (never repo/commits/prompts/logs).
2. Verify installed `@google/genai` API shapes against its type definitions; choose `GEMINI_MODEL` from current official Google docs.
3. Human-run env-gated live smoke on real fixture (`LIVE_AI_TEST=1`, `LIVE_AI_IMAGE=...`) and record command/result in report/journal. Fake/disabled tests always run without network; live tests never in CI.
4. If key/network unavailable, task may finish fake tests but must be `DONE_WITH_CONCERNS` with release blocker recorded; final release requires live smoke pass.

### Plan 4 — Frontend PWA (`P4-T01..P4-T07`)

Before starting Plan 4:
- Packetize `04` then perform the **mandatory D-007 expansion pass**: expand behavioral tasks into concrete file-level component/test packets (exact props/state/test cases, imports, test assertions) and split oversized tasks into ordered sub-packets (`P4-T05A/B` etc.) recorded in state. Plan scope unchanged.
- Validate interfaces against completed P2/P3 journals/context-map before dispatch.
- List filters consume R-01 lookup endpoints.

### Plan 5 — Hardening & Release (`P5-T01..P5-T04`)

Before starting:
- Packetize `05`.
- Ensure 7 unique sample receipt photos are available (copied into repo root from transfer, or `fixtures/receipts/`); fixtures contract tests need them. Do not commit raw root photos if ignored; fixtures under `fixtures/receipts/` are trackable.
- Run fixture contract tests, Playwright E2E container profile, ops/backup/deploy docs, final CI, final whole-branch review (`BASE=$(git merge-base main HEAD)`), then human approves merge to `main`.

### Post-release — Testbox (single-port image)

After the v1 release, the lab testbox can run a **single-port image** (PWA + `/api` on one
port) against the shared `app-postgres` test DB. This is additive; the v1 prod compose
contract is unchanged.

- Build artifact: `Dockerfile.testbox` (entrypoint `apps/api/src/server-single-port.ts`:
  migrations at boot, web SPA + `/api` same origin, `/healthz` = DB+storage readiness,
  `0.0.0.0:${PORT:-3000}`, non-root).
- Tag by git short SHA and push to the loopback registry:
  `podman-remote build -f Dockerfile.testbox -t "$LOCAL_REGISTRY/farmerapp:<sha>" .` then
  `podman-remote push --tls-verify=false ...`.
- Host deploy uses gitignored `testbox/.env` + `testbox/app.env` and `bash setup-testbox.sh`
  (or the podman-remote equivalent from devbox). See `docs/operations/testbox-deploy.md`.
- Testbox AI is env-only: real Gemini for extraction (verify current `GEMINI_MODEL`), or
  `AI_PROVIDER=fake` for deterministic tests. Test keys/credentials never promote to prod.

## 5. Dev smoke check (after P1-T10/T11 and during later UI plans)

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
docker compose -f docker-compose.yml -f docker-compose.dev.yml config   # inspect resolved ports: only 5173/3000/5432
```

Open `http://localhost:5173`. Dev command loops run `npm ci` inside containers; source bind-mounted; named volumes hold `node_modules`; do not commit `node_modules` or `.env`.

Stop with Ctrl+C or `docker compose ... down` (never `down -v` without explicit human approval — volumes hold data).

## 6. Test environment (fresh QA/CI host)

After Plan 1 tests exist; after P5 E2E exists. Test host should not hold production secrets/volumes.

```sh
git clone <remote/bundle> farmerApp
cd farmerApp
git checkout build/v1          # or main after merge
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/validate-state.mjs
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test \
  sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run test -w @farmer/web && npm run build -w @farmer/api && npm run build -w @farmer/web"
```

- `test-db` is ephemeral (tmpfs); `AI_PROVIDER=fake`; no Gemini key/network for AI; no host Node/browsers.
- After P5:

```sh
docker compose -f docker-compose.yml -f docker-compose.test.yml --profile e2e run --rm e2e
```

- Playwright mobile viewport 390×844 inside container. ARM64 hosts: Playwright image may need amd64 emulation or run E2E in CI (documented in P5 ops docs).
- OpenCode on test host is optional operator/controller only; record evidence in journal; do not modify source outside a task packet.

## 7. Production environment — HP ProDesk server (Docker; ONLY after Plan 5 + human merge approval)

Production runs on the **HP ProDesk server** (Linux + Docker Compose v2.24+; no Proxmox). Deploy from `main` after final whole-branch review. Never deploy mid-build `build/v1`; never run build agents against production.

1. Prereqs: Docker Compose v2.24+, git; LAN/private network only. For off-LAN access place behind external TLS reverse proxy (Caddy/Traefik/nginx) with auth; do not expose port publicly.
2. Deploy:

```sh
git clone <remote> farmerApp
cd farmerApp
git checkout main
cp .env.example .env
```

Edit `.env` (never commit it):
- `POSTGRES_PASSWORD` strong unique; `POSTGRES_USER`, `POSTGRES_DB`
- Optional `APP_PIN` (strong PIN) — if set, `SESSION_SECRET` must be random ≥32 chars; if no PIN leave both empty (LAN trust mode)
- `APP_PORT` (default 8080), `APP_TIMEZONE`, `ROUNDING_TOLERANCE_PAISE`
- `ENABLED_MODULES=vouchers,suppliers`
- `AI_PROVIDER=gemini` + `GEMINI_API_KEY` + verified `GEMINI_MODEL`; or `AI_PROVIDER=disabled` for manual-only
- Logs redact secrets; never paste `.env` into prompts/reports.

3. Build/start:

```sh
docker compose up -d --build
docker compose ps            # db healthy, api healthy, web running
curl http://127.0.0.1:${APP_PORT:-8080}/healthz   # {"status":"ok"}
curl http://127.0.0.1:${APP_PORT:-8080}/readyz    # {"status":"ready"}
```

Phone accesses `http://<host-lan-ip>:$APP_PORT` (default 8080). Migrations run automatically at API boot (checksum guard, fail-fast). DB/uploads persist in `pgdata`/`uploads` volumes across rebuilds.

4. Backups: follow `docs/operations/backup-restore.md` created in P5 (pg_dump + uploads archive; restore tested).
5. Updates: backup → `git pull` on `main` → `docker compose up -d --build` → verify `/readyz`. Rollback: checkout prior commit/tag and rebuild; migrations are forward-only, restore DB backup if needed. Never `down -v` without explicit approval.
6. OpenCode on production: operator only, read-only/approved commands; never agent implementation; never destructive volume deletion.

## 8. Guardrails (must hold everywhere)

- Spec > Plans > Task packet. Ambiguity/conflict → stop, record in `docs/execution/decisions.md`; normative changes need spec addendum + plan/packet erratum before code.
- `docs/execution/state.json` + `journal/` + `reviews/` are canonical; chat history and plan checkboxes are not.
- Never commit `.env`, secrets, keys, generated review packages, `node_modules`. No secrets in prompts/logs/reports.
- All container commands run from repo root via `docker compose`; no host Node/npm.
- Requirement traceability: packets/reviews reference `docs/execution/REQUIREMENTS.md` IDs (BR/FR/IR/DR/NR/SR/PR/QR/ER).
- Stop conditions: `NEEDS_CONTEXT`, `BLOCKED` (after 2 failed attempts), plan conflict → escalate to human.
- Final merge to `main` only after Plan 5 acceptance + fresh final whole-branch review + human approval.

## 9. Troubleshooting

| Symptom | Check / fix |
|---|---|
| `docker compose` complains `!override` | Upgrade Docker Compose to v2.24+ |
| `validate-state` says non-pending packet missing | Packetize that plan before dispatching its first task |
| Review package missing after new host | Regenerate from commit hashes: `review-package.mjs <BASE> <HEAD>` |
| `npm ci` fails on host | You ran npm on host; use `docker compose` commands per this runbook only |
| Port conflict on 8080/5173/3000/5432 | Override env ports (`APP_PORT`, `DEV_WEB_PORT`, `DEV_API_PORT`, `DEV_DB_PORT`); verify `docker compose config` |
| Plan 5 fixture photo missing | Copy original root sample JPGs from transfer; keep in repo root (gitignored) or place fixtures in `fixtures/receipts/` per packet |
| Agent wants to guess missing interface | Return `NEEDS_CONTEXT`; controller checks packet/journal/context-map or records decision |
| Existing applied migration changed | Boot intentionally fails checksum guard; add new migration + decision, never edit applied SQL |
| Gemini live smoke unavailable | Finish fake/disabled tests; record `DONE_WITH_CONCERNS` + release blocker; live smoke required before release |
