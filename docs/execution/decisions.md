# Execution Decisions Log

Append-only. Each entry: ID, date, status, context, decision, impact. Normative contract changes require updating the spec addendum and affected packet addendum before code. Resolve ambiguity here; never silently deviate.

## Locked Execution Defaults (2026-12-22)
- Strict serial execution: one implementer task at a time; no parallel implementers without controller plan + disjoint file/interface proof.
- Two-stage gate per task: fresh implementer (or fresh session) → fresh reviewer; both spec compliance and code quality verdicts required.
- `docs/execution/state.json` is canonical; plan checkboxes and chat history are not. Plans/spec remain reference docs, amended only via decisions/errata.
- Implementation branch `build/v1`; `main` holds approved specs/plans + Phase-0 setup. Merge to `main` only after Plan 5 final whole-branch review + human approval.
- Every task commit message ends with `[TASK_ID]` even where plan examples show shorter messages; controller records completion in a separate `docs(exec): complete <ID>` commit.
- Fresh role context reads only AGENTS.md + packet (+ report/review package for reviewer); never whole plans or prior chat history.
- Host-agnostic commands only via Docker Compose; helper scripts run inside `node:20-alpine` tools container; no host Node/npm; no shell output redirection for generated artifacts.

## D-001 — Phase 0 pre-creates tools compose, gitignore, gitattributes (2026-12-22, accepted)
- Context: Phase 0 needs `docker-compose.tools.yml` for portable helper commands, `.gitignore` to keep raw root sample photos untracked, and `.gitattributes` to enforce LF from the first commit; Plan 1 Task 1 originally created them.
- Decision: Phase 0 creates `docker-compose.tools.yml`, `.gitignore` (with `/*.jpg` so original root photos stay untracked; `fixtures/receipts/*.jpg` remains trackable), and `.gitattributes` (`* text=auto eol=lf`, binary image rules). Plan 1 Task 1 verifies/modifies them instead of creating from scratch.
- Erratum applied to `docs/superpowers/plans/2026-12-22-01-foundation-kernel.md` Task 1 Files/Step 1/Step 2.
- Impact: no scope/contract change; Task 1 must preserve existing entries and add missing ones.

## D-002 — Tools helper invocation (2026-12-22, accepted)
- Context: tools compose service uses entrypoint `npm` for npm commands; Node helpers need a different entrypoint.
- Decision: invoke helpers as `docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/<script>.mjs <args>`. Helpers use Node fs/git child_process and write files directly (no shell redirection, no encoding drift).
- Impact: all hosts with Docker Compose + git can run them; no host Node needed. Review packages under `docs/execution/reviews/packages/` are gitignored and regenerable from commits.

## D-003 — Review packages regenerable, not committed (2026-12-22, accepted)
- Decision: `review-package.mjs` writes `docs/execution/reviews/packages/<base7>..<head7>.md`; excluded by `.gitignore`. Review files (`reviews/<ID>.md`) are committed and reference base/head hashes so packages can be regenerated after clone/recovery.
- Impact: no large diffs in git; host-agnostic recovery still possible from git history.

## D-004 — Initial packet generation scope (2026-12-22, accepted)
- Decision: Phase 0 generates packets for Plan 1 only (`P1-T01`..`P1-T11`) via `tools/agent/build-packets.mjs 01`. Later plans are packetized just-in-time before each plan starts (validate interfaces against completed journals/context-map; record packet addenda if stale).
- Impact: packets stay fresh; state marks other task packets `null` until generated.
