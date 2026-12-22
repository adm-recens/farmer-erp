# Agentic Execution Protocol

Host-agnostic, file-based execution of the plans in `docs/superpowers/plans/`. Any agent platform or human with file read/write, shell, git, and Docker Compose can execute it.

## 1. Roles (logical, not platform-bound)

- **Controller / Orchestrator:** selects next task, keeps ledger/journal, prepares dispatch, generates review packages, enforces gates, escalates blockers. Never implements code.
- **Implementer:** fresh context per task; implements packet test-first, verifies, commits, writes report.
- **Reviewer:** fresh context; checks spec compliance + code quality from packet + report + diff package; writes verdict. Does not implement fixes.
- **Fixer:** fresh context (or same implementer session when available) applies reviewer findings, re-runs covering tests, appends report.
- **Final Reviewer:** fresh context at end of all tasks; whole-branch review using `git merge-base main HEAD..HEAD`.

If a platform supports subagents, dispatch a fresh subagent per role. If not, start a fresh session/thread per role. If neither, a human follows the same inputs/outputs. No platform memory or MCP is assumed.

## 2. Task Lifecycle

`pending → in_progress → implemented → done`; exceptions `changes_requested`, `blocked`.

1. **Select task:** first in `state.taskOrder` whose deps are `done` and status is `pending`. Only one `in_progress` at a time.
2. **Preflight:** confirm packet exists (`docs/execution/tasks/<ID>.md`). If missing, packetize the plan task first (section 8). Record `BASE=$(git rev-parse HEAD)`.
3. **Dispatch implementer** with only:
   - one-line project context (from `AGENTS.md`)
   - packet path
   - report path (`docs/execution/tasks/<ID>.report.md`)
   - `BASE` hash and branch (`build/v1`)
   - message: "Read AGENTS.md and the packet first. It is your requirements; use exact values verbatim. Implement, test, self-review, commit with `[ID]`, write the report."
4. **Implementer work:** follow packet TDD steps; run verification commands; self-review diff; commit; write report with status `DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED`. State → `implemented` (controller records; implementer does not edit state).
5. **Generate review package:** helper command (section 6) from `BASE` to current `HEAD`; path is printed.
6. **Dispatch reviewer** fresh with: packet path, report path, review package path, verbatim global constraints from packet. Reviewer outputs `reviews/<ID>.md` with both verdicts: **Spec compliance** and **Quality**. No pre-judging; no asking reviewer to ignore findings.
7. **Fix loop:** findings `Critical`/`Important` or spec fail → dispatch fixer with complete findings list + covering test names; append report; re-review. `Minor` → controller records in `backlog.md`/journal; not blocking. If a finding conflicts with the packet/plan text, escalate to human — do not override plan silently.
8. **Complete:** only after clean review. Controller:
   - updates `state.json` (`done`, `implementedCommit`, `reviewedCommit`, `review`, `verification`, `attempts`)
   - writes `journal/<ID>.md` (section 7)
   - commits execution docs: `docs(exec): complete <ID>` (never mix source code in this commit)
   - selects next task. State updates and review files are git-tracked.

Limits: max 2 review cycles per task, then escalate (split task, stronger model, or human). Same for `BLOCKED` retries. No parallel implementers by default (strict serial). Parallelism requires explicit controller plan and disjoint files/interfaces.

## 3. Implementer Contract

- Read `AGENTS.md`, packet, only files named in packet; request missing context instead of guessing.
- Do not read whole plan docs; packet is self-contained.
- Allowed edits: files listed in packet + `docs/execution/tasks/<ID>.report.md`.
- TDD as specified; do not weaken/delete tests to pass; no skipped tests without documented reason.
- Commit messages end with `[TASK_ID]`; commit source/tests only (not report/state/review).
- Report file template:

```markdown
# Report <ID>
- Status: DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED
- Base: <hash>
- Commits: <hash list>
- Files changed: <paths>
- Commands and results:
  - `<command>` → exit <n>; `<concise evidence / PASS counts>`
- Self-review: <1-5 lines; concerns; minor observations>
- Open questions/blockers: <none or details>
```

Return to controller only: status, commit hashes, one-line test summary, concerns. Do not paste full logs.

## 4. Reviewer Contract

Inputs: packet, report, review package, global constraints. Do not read other tasks or plan docs unless packet references a spec section.

Write `docs/execution/reviews/<ID>.md`:

```markdown
# Review <ID>
- Spec compliance: PASS | FAIL — <bullet per packet requirement / missing / extra>
- Code quality: APPROVED | CHANGES — Critical/Important/Minor findings with file:line + fix
- Tests/evidence reviewed: <commands + counts; flag gaps>
- Notes: <only if needed>
- Verdict: APPROVED | CHANGES_REQUIRED
```

Rules: no scope creep; flag missing requirements, extra features, weak/absent tests, contract/type mismatches, security issues, ignored constraints; don't demand re-running tests already evidenced unless evidence is doubtful. Reviewer verdict required for both axes.

## 5. Fixer Contract

- Read packet + latest review + report; apply all Critical/Important findings.
- Re-run covering tests named in review dispatch; append fix section to report file (commit hashes, commands/results).
- Commit with `[ID]`; controller re-runs review package and reviewer.

## 6. Portable Commands (no host Node)

All from repo root:

```text
# npm in container (tools service entrypoint npm)
docker compose -f docker-compose.tools.yml run --rm node install --package-lock-only --no-audit --no-fund
docker compose -f docker-compose.tools.yml run --rm node run typecheck

# Node helper scripts (override entrypoint)
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/validate-state.mjs
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/review-package.mjs <BASE> <HEAD>
docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/build-packets.mjs 01

# Tests (Plan 1+ files; add -f docker-compose.yml -f docker-compose.test.yml)
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- <path>"
```

Helper scripts write files via Node fs directly (`history`/report/review files) — never rely on shell redirection/encoding. LF endings enforced by `.gitattributes`.

## 7. Journal Template (`journal/<ID>.md`)

```markdown
# <ID> — <title>
- Completed: YYYY-MM-DD
- Commits: <implemented>..<reviewed>
- Verification: `<command>` → exit 0; <details>
- Summary: <2-4 lines of what changed>
- Interfaces produced/changed: <exact names/signatures for later tasks>
- Decisions/errata: <links to decisions.md entries or none>
- Minor findings/backlog: <IDs or none>
- Next: <next task ID>
```

## 8. Packetization & Errata

- Packets generated from plan task sections. Helper `tools/agent/build-packets.mjs [planNumber]` extracts tasks (from `### Task N:` to next heading) and wraps each with: ID, plan ref, dependencies, shared plan constraints/interfaces block, report contract.
- Generate packets per plan just-in-time before starting that plan (P1 generated in Phase 0). Validate interfaces against completed journals/context-map; update stale interfaces via packet addendum (`tasks/<ID>.addendum.md`, recorded in `decisions.md`) before dispatch.
- Target packet ≤ ~400 lines. If larger, split into ordered sub-packets (`P2-T04A`, `P2-T04B`) recorded in state with same plan ref; scope unchanged.
- Never silently edit approved plan/spec. Record erratum/decision in `decisions.md`, update spec addendum if normative, then packet addendum.

## 9. Context Recovery (compaction / new host / new session)

1. `git clone` / checkout `build/v1`; `git status` must be clean.
2. Read `AGENTS.md`, `docs/execution/state.json`, last 5 `decisions.md` entries, latest journal, current task packet if any.
3. Compare `HEAD` with last done task's `reviewedCommit`. If mismatch, inspect `git log --grep '\[P[1-5]-T' --oneline` and task reports; reconcile state before proceeding. Never re-dispatch tasks marked `done`.
4. If task is `implemented` without `done`: regenerate review package from its `implementedCommit`/report `BASE` and dispatch reviewer (do not re-implement).
5. If task `blocked`/`changes_requested`: read blocker/review; resolve or escalate. Do not blindly retry.
6. Update `state.json` via controller with a `docs(exec)` commit after reconciliation.

## 10. Branching / Git

- `main`: approved spec/plans + Phase-0 execution setup.
- `build/v1`: implementation branch. No implementation on main without explicit human consent.
- Worktrees optional; branch checkout is sufficient and portable. Do not force-push.
- Task commits: conventional messages ending `[TASK_ID]`. Execution docs commit: `docs(exec): complete <ID>`.
- At final completion: fresh final reviewer package from `git merge-base main HEAD` to `HEAD` (`BASE=$(git merge-base main HEAD)`); human approves merge to `main`.

## 11. Model / Host Selection (non-normative)

Use platform capabilities: cheap model for mechanical transcription packets with complete code; standard model for multi-file integration; strongest for architecture/final review. Protocol gates do not depend on model choice. Always record model/session identity only if useful in report header (optional).

## 12. Security & Safety

- Never read/print `.env` secrets; never include keys in reports/commits/state/logs.
- Live Gemini tests only with human-set env and `LIVE_AI_TEST=1`; never in CI/agent defaults.
- Do not publish ports publicly; do not run `docker compose down -v` or delete volumes without explicit approval.
- Treat fixture images/receipt contents as project data; do not exfiltrate.
- Tool scripts run only from repo via compose; no host-level package installs.
