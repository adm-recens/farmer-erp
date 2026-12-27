# Farmer App — Agent Instructions

Project: Farmer voucher digitization + plug-and-play Farmer ERP. Container-first, host-agnostic.

Normative references (read only what you need):
- Build/operations runbook: `BUILDING.md`
- Testbox maintenance/GC/secret hygiene: `docs/operations/testbox-maintenance.md`
- Requirements baseline: `docs/execution/REQUIREMENTS.md` (requirement IDs, confirmed assumptions, traceability)
- Spec: `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md`
- Plans: `docs/superpowers/plans/`
- Execution protocol: `docs/execution/PROTOCOL.md`

## Boot Order (every new session)

1. Read this file.
2. Read `docs/execution/PROTOCOL.md`.
3. Read `docs/execution/state.json` — canonical task state. Never re-dispatch a `done` task.
4. Read latest 3 entries of `docs/execution/decisions.md`.
5. Read `docs/execution/context-map.md` for ownership/interfaces.
6. Read only your assigned task packet (`docs/execution/tasks/<ID>.md`) and the inputs it names.
7. Check `git status`, current branch, and `git log --oneline -10`. If inconsistent with state, stop and reconcile per protocol.
8. Use `docs/execution/REQUIREMENTS.md` requirement IDs in reports/reviews when applicable.

## Execution Rules

- **Branch:** `main` holds specs/plans/Phase-0 docs only. Implementation happens on `build/v1`. Never implement on `main`.
- **One task per session/agent:** implement only your packet scope. No opportunistic refactors — add ideas to `docs/execution/backlog.md`.
- **Canonical state:** `docs/execution/state.json` + `journal/` + `reviews/` are authoritative. Plan checkboxes and chat history are not.
- **Commands:** host prerequisites are Docker (Compose v2.24+) and git only. Run all commands from repo root via Docker Compose. Never require host Node/npm/Postgres/browsers.
  - Tests: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- <path>"`
  - Tools: `docker compose -f docker-compose.tools.yml run --rm node <npm args>`
  - Node helper: `docker compose -f docker-compose.tools.yml run --rm --entrypoint node node <script> <args>`
- **TDD:** failing test first, minimal implementation, tests pass, lint + typecheck + build per packet.
- **Commits:** one or more conventional commits per task; every commit message ends with `[TASK_ID]` (e.g. `[P1-T01]`). Never commit `.env`, secrets, generated reviews packages, or `node_modules`.
- **Ambiguity/conflict:** precedence is Spec > Plans > Packet. Do not invent behavior. Stop, record in `docs/execution/decisions.md` (or return `NEEDS_CONTEXT`/`BLOCKED` with details). Normative changes require spec addendum + packet erratum before code.
- **Security:** no secrets/keys in prompts, files, logs, reports, or commits. Do not expose ports publicly. Do not run destructive volume commands (`down -v`) without explicit human approval.
- **Fresh context:** implementer reads only packet + consumed interfaces; reviewer reads only packet + report + review package. Never paste prior session history.
- **Product history:** every major/minor improvement must update Settings → About (`apps/web/src/features/settings/featureNotes.ts`) and `CHANGELOG.md` in the same change; retroactive entries state that VERSION/tags are unchanged.

## Testbox Storage & Garbage Collection

- Follow `docs/operations/testbox-maintenance.md`. Run its read-only inventory after every testbox deploy and a full cleanup monthly or after three releases.
- Retain the current image plus the previous two release tags (three total) locally and in the loopback registry; remove obsolete app/E2E/base images and tags only after checking the retention list.
- Registry GC: stop `devbox-registry`, remove obsolete tag directories, run `garbage-collect --dry-run --delete-untagged`, then the real run, then restart. Verify the retained tag list afterwards.
- Never prune volumes: no `podman system prune --volumes`, no `compose down -v`, no deleting `devbox_pgdata`, `testbox-uploads`, or `devbox_registrydata`. Volumes are data, not garbage.
- Never print runtime secrets: do not dump `.Config.Env` or `exec … env`; print variable names only. Keep `.env` files `0600` and gitignored.
- Keep app data by policy: audit orphan images and missing legacy files read-only; do not purge soft-deleted vouchers without an explicit retention decision.
- Record cleanup and deploy evidence (commands, reclaim sizes, retained tags) in `docs/execution/journal/`.

## Role File Ownership

| Role | May edit |
|---|---|
| Implementer | source/tests/docs explicitly in packet, plus `docs/execution/tasks/<ID>.report.md` |
| Reviewer | `docs/execution/reviews/<ID>.md` only |
| Fixer | same as implementer + append report |
| Controller | `state.json`, `journal/<ID>.md`, `decisions.md`, `backlog.md`, `context-map.md` |

## Stop Conditions

Return `NEEDS_CONTEXT` if missing required interface/decision. Return `BLOCKED` if task cannot proceed after 2 attempts or requires plan change. Never bypass tests, skip verification commands, or silently modify contracts.
