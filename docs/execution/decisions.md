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

## D-005 — List agent/supplier lookup endpoints (R-01, 2026-12-22, accepted)
- Context: spec §7/§8 require list filtering by agent/supplier; backend supports `agentId`/`supplierId` but no lookup endpoint existed.
- Decision: add `GET /api/v1/vouchers/agents` → `[{id,name,address,phone}]` and `GET /api/v1/vouchers/suppliers` → `[{id,name,phone}]`, sorted by name, registered before `/:id`, behind auth gate. Plan 2 Task 4 service/contracts/routes/tests amended; Plan 4 Task 6 filter selects consume them.
- Impact: requirement FR-03/FR-16; 29 task IDs unchanged.

## D-006 — Gemini live smoke preflight gate (R-02, 2026-12-22, accepted)
- Context: model names/SDK response shapes and real-photo extraction quality cannot be assumed from docs alone.
- Decision: before P3-T02 signoff, verify installed `@google/genai` API + current official docs model choice; human-run env-gated `LIVE_AI_TEST=1` smoke on real fixture(s) recorded in report/journal. Fake/disabled tests remain required and AI-free. If key/network unavailable, task may finish fake tests but must be `DONE_WITH_CONCERNS` with release blocker recorded; final release requires live smoke pass.
- Impact: Plan 3 Task 2/acceptance amended; no CI/network dependency introduced.

## D-007 — Plan 4 packet-depth gate (R-03, 2026-12-22, accepted)
- Context: Plan 4 is behavioral/outline-level in places and must not reach implementers as incomplete packets.
- Decision: immediately before P4 starts, controller packetizes P4 tasks into concrete file-level component/test packets (exact props/state/test cases), splits oversized tasks into ordered sub-packets (state updated, plan scope unchanged), and validates interfaces against completed P2/P3 journals/context-map.
- Impact: P4 packets must not be generated blindly by script without this expansion pass; record resulting sub-packets in state/journal.

## D-008 — Dev ports isolation verification (R-04, 2026-12-22, accepted)
- Context: base prod web publishes `APP_PORT:80`; dev override must publish only dev ports and not merge base 8080.
- Decision: Plan 1 dev compose uses Compose `!override` on `ports` for db/api/web (Compose v2.24+ prerequisite). P1-T02 Step 4 must inspect resolved dev config and confirm web only `DEV_WEB_PORT:5173`, api only `DEV_API_PORT:3000`, db only `DEV_DB_PORT:5432`; fallback to separate prod compose port file if needed. Test stack must publish no host ports.
- Impact: Plan 1 Task 2 code/acceptance amended; packet P1-T02 regenerated.

## D-009 — Dependency/API verification in owning tasks (R-05, 2026-12-22, accepted)
- Context: exact APIs may drift (Express 5, multer 2, image-size named export, `@google/genai`, esbuild workspace bundling, Playwright image tag).
- Decision: owning task verifies against installed types/build/tests/live smoke before signoff; no speculative workarounds; record version/API adjustments in report/journal (and decisions if contract-affecting).
- Impact: prevents hidden assumption failures; no design change.

## D-010 — Requirements traceability baseline (R-06, 2026-12-22, accepted)
- Decision: `docs/execution/REQUIREMENTS.md` is the normative execution requirement index (BR/FR/IR/DR/NR/SR/PR/QR/ER + AC/R + traceability + gates G1–G4). Spec remains normative for behavior; task packets/reviews must reference requirement IDs; no untraceable behavior change.
- Impact: Phase 0.5 baseline; every task completion journal links requirement IDs; plan errata tracked via D-entries.

## D-011 — Devbox runtime adapter for Plan 1 execution (2026-12-26, accepted)
- Context: Plan 1 executes inside the labpc devbox-agent sandbox, not a standard Docker host. Devbox is the sandbox host: Node 24/npm/git are baked in; `podman-remote` talks to host rootless podman; there is no `docker`/`docker compose` inside the agent; a shared Postgres runs as `app-postgres:5432` on the `labpc-net` network; `$DATABASE_URL` points at database `app_dev`; the project lives at `/projects/farmer-erp`.
- Decision (deliverables unchanged): All Dockerfiles, compose files, `nginx.conf`, `.env.example`, and devcontainer files remain required deliverables and must be written exactly as the plans require for portable Docker hosts. Do not rewrite them to hide the environment mismatch.
- Decision (verification adapter): Map packet verification commands inside devbox as follows:
  - `docker compose -f docker-compose.tools.yml run --rm node <args>` → `npm <args>` from repo root.
  - `docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/X.mjs` → `node tools/agent/X.mjs`.
  - Tests: create/use a dedicated database `farmer_test` on `app-postgres` if absent (derive `TEST_DATABASE_URL` from existing `$DATABASE_URL` by replacing the database name; never print/commit credentials; never touch `app_dev` or `app_test`). Run `npm ci --no-audit --no-fund` then `npm test` with `NODE_ENV=test`, `AI_PROVIDER=fake`, `MIGRATIONS_ROOT=$PWD`, `UPLOAD_DIR=$PWD/.tmp-test-uploads`, and `TEST_DATABASE_URL` set.
  - Container proofs: use `podman-remote build` with `Dockerfile.api`/`Dockerfile.web` and targets; local dev containers publish only `127.0.0.1`, join `labpc-net`, use a `DATABASE_URL` pointing to `app-postgres`, and never publish `0.0.0.0`. Agent-local Node/Vite on `127.0.0.1` is allowed for dev checks.
  - Do not claim `docker compose` was executed when it was not. Record unexecuted Compose checks exactly as concerns in reports/journals/final gate.
- Decision (secrets): Secrets stay env-only; never in prompts, reports, logs, state, or commits.
- Impact: Plan 1 verification evidence uses the adapter above; portable Docker deliverables are still authored/validated by build/config where possible. Compose-only checks that cannot run in devbox are reported as explicit concerns, not silently skipped.

## D-012 — P1-T04 erratum: trim unused test imports + declare `zod` in @farmer/core (2026-12-26, accepted)
- Context: P1-T04 review (CHANGES_REQUIRED) found two Important issues originating in the packet/plan text, not implementer error: (1) `packages/core/test/migrations.test.ts` imports `beforeEach`, `afterAll`, and `path` but never uses them, failing `@typescript-eslint/no-unused-vars` and the repo lint gate; (2) `packages/core/src/config.ts` imports `zod` directly while `@farmer/core/package.json` does not declare it, resolving only via npm workspace hoisting (portability risk).
- Decision: Erratum to P1-T04 (non-normative, no behavior/contract change): (a) remove the unused imports from `packages/core/test/migrations.test.ts` (keep all test assertions intact); (b) add `"zod": "^3.24.2"` to `@farmer/core` dependencies and regenerate `package-lock.json`. Authorize the fixer to edit `packages/core/package.json` and the root lockfile for this task only.
- Impact: lint gate passes; core declares its direct dependency; tests/behavior unchanged. No spec addendum required (dependency/lint hygiene only).

## D-013 — P1-T01 erratum: define Node globals for JS/MJS in eslint.config.js (2026-12-26, accepted)
- Context: `npm run lint` (`eslint .`) fails on the Phase 0 helper scripts `tools/agent/*.mjs` with `no-undef` for `process`/`console` because the packet-verbatim `eslint.config.js` (P1-T01) defines no `languageOptions.globals`. This blocks the Plan 1 lint gate (QR-06 / mission gate) independently of P1-T04.
- Decision: Erratum to P1-T01 `eslint.config.js` (non-normative, no behavior change): add a config block for `**/*.{js,mjs,cjs}` setting Node `languageOptions.globals` (`process`, `console`, `__dirname`, `__filename`, `Buffer`, `setTimeout`, `clearTimeout`, `URL`) as readonly. TypeScript files remain handled by typescript-eslint (no-undef off). Authorize the P1-T04 fixer to edit `eslint.config.js` for this task only.
- Impact: `npm run lint` passes; helper scripts and config files lint clean; no source behavior change.

## D-014 — Standing erratum: trim unused imports in packet-verbatim test files (2026-12-26, accepted)
- Context: Several plan/packet test files import vitest helpers they never use (e.g. P1-T05 `services.test.ts` imports `beforeEach`, `afterEach`). These fail `@typescript-eslint/no-unused-vars` and the lint gate, exactly like the P1-T04 case (D-012). They are packet/plan defects, not implementer errors.
- Decision: Standing erratum for Plan 1 packets (non-normative, no behavior change): implementers/fixers MAY remove unused imports from packet-verbatim test files to satisfy ESLint. Test bodies, assertions, and all used imports MUST remain unchanged. Applies to P1-T05 now and any later packet exhibiting the same defect; record each occurrence in the task report/journal.
- Impact: lint gate passes without weakening tests; no spec addendum required.

## D-015 — P1-T05 erratum: idempotency conflict message includes error code (2026-12-26, accepted)
- Context: The P1-T05 packet test asserts `rejects.toThrow(/IDEMPOTENCY_CONFLICT/)`, but the packet-verbatim `AppError('IDEMPOTENCY_CONFLICT', 'Idempotency key reused with different request')` produces a message that does not contain the code (`AppError` uses the supplied message as-is). The packet is internally inconsistent; the test cannot pass against the verbatim source.
- Decision: Erratum to P1-T05 (non-normative, no behavior/contract change): prefix the thrown message with the code, i.e. `'IDEMPOTENCY_CONFLICT: Idempotency key reused with different request'`, so the message contains the code and the packet test passes unchanged. `error.code`/`status` remain `IDEMPOTENCY_CONFLICT`/409. Test assertions are unchanged.
- Impact: test passes; error message now redundantly includes the code (harmless; IR-01 error envelope still carries `code` separately). No spec addendum required.

## D-016 — P1-T01 erratum: ignore underscore-prefixed unused identifiers in ESLint (2026-12-26, accepted)
- Context: P1-T09 `http.ts` needs an Express error handler with four parameters `(err, _req, res, _next)`; the 4th parameter is required for Express to recognize an error handler but is intentionally unused. `@typescript-eslint/no-unused-vars` (default `args: 'after-used'`) flags `_next` because it follows the used `res`. Same class as D-012/D-013 (packet/config defect, not implementer error).
- Decision: Erratum to P1-T01 `eslint.config.js` (non-normative, no behavior change): override `@typescript-eslint/no-unused-vars` with `{ argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }` so underscore-prefixed intentionally-unused identifiers are ignored. Authorize the P1-T09 implementer to edit `eslint.config.js` for this task only.
- Impact: lint passes for Express handlers and other intentional unused params; no source behavior change.

## D-017 — P1-T01 erratum: web tsconfig includes `.tsx`; ignore `.tmp-test-uploads/` (2026-12-26, accepted)
- Context: P1-T10 creates only `.tsx` files under `apps/web/src`, but the P1-T01 `apps/web/tsconfig.json` `include` is `["src/**/*.ts","test/**/*.ts"]`, which does not match `.tsx`; `tsc` then reports TS18003 "No inputs were found" and the root `npm run typecheck` fails. Separately, the D-011 test adapter uses `UPLOAD_DIR=$PWD/.tmp-test-uploads`, creating an untracked dir at repo root not covered by `.gitignore`.
- Decision: Erratum to P1-T01 (non-normative, no behavior change): (a) `apps/web/tsconfig.json` include adds `src/**/*.tsx` and `test/**/*.tsx`; (b) `.gitignore` adds `.tmp-test-uploads/`. Authorize the P1-T10 implementer to edit these two files.
- Impact: web TSX is typechecked; test upload artifacts stay untracked. No source behavior change.

## D-018 — P2-T01 defers module registration to P2-T04B (2026-12-26, accepted)
- Context: P2-T01 Step 3 asks to register the vouchers module in `apps/api/src/moduleRegistry.ts` by importing `createVouchersModule` from `@farmer/module-vouchers/backend`, but that module is created in Plan 2 Task 4 (P2-T04B). Importing it in P2-T01 would break typecheck/build (module not found). The packet itself notes this ordering caveat.
- Decision: P2-T01 creates the module package, migration, and lockfile only; it does NOT modify `apps/api/src/moduleRegistry.ts`. Module registration is moved to P2-T04B (after `backend/index.ts` exists). Non-normative ordering erratum; no behavior change.
- Impact: P2-T01 verification is migration/lockfile-focused; root typecheck is transiently red until P2-T02 adds TS sources (module tsconfig has no inputs at P2-T01).

## D-019 — Split P2-T04 into P2-T04A/P2-T04B (2026-12-26, accepted)
- Context: Generated `P2-T04.md` is 689 lines (> ~400 target). Per PROTOCOL.md §8, split into ordered sub-packets with unchanged plan scope.
- Decision: Split Plan 2 Task 4 into:
  - **P2-T04A** — contracts additions + `backend/repository.ts` + `backend/service.ts` (data/service layer). Depends on P2-T03.
  - **P2-T04B** — `backend/routes.ts` + `backend/index.ts` + register module in `apps/api/src/moduleRegistry.ts` (per D-018) + `test/helpers.ts` + `test/api.test.ts` (integration test). Depends on P2-T04A.
  State `taskOrder` replaces `P2-T04` with `P2-T04A`,`P2-T04B`; `P3-T01.dependsOn` becomes `["P2-T04B"]`. Plan scope unchanged; total task count 29→30.
- Impact: smaller reviewable units; integration test in B exercises A+B; no contract change.

## D-020 — P2-T04 erratum: service import uses `VoucherListItemDto` (2026-12-26, accepted)
- Context: Plan/packet `service.ts` imports `VoucherListResponse` from `../contracts.js`, but contracts defines `VoucherListItemDto` (used by `list`) and never defines `VoucherListResponse`. This is a plan defect that would fail typecheck (missing export) and leave `VoucherListItemDto` undefined.
- Decision: Erratum (non-normative, no behavior change): in `service.ts` import `VoucherListItemDto` instead of `VoucherListResponse`. All other imports/behavior unchanged.
- Impact: typecheck passes; `list` return type resolves; no contract change.

## D-021 — P2-T03 erratum: test uses ≥12-byte non-image buffer (2026-12-26, accepted)
- Context: P2-T03 packet test asserts `sniffImage(Buffer.from('hello world'))` throws `/Unsupported/`, but `'hello world'` is 11 bytes; the packet-verbatim source's `bytes.length < 12` guard throws `'Image too small'` before the `'Unsupported image format'` throw. Test and source are internally inconsistent (D-015 class).
- Decision: Erratum (non-normative, no behavior change): change the test's non-image input to a ≥12-byte buffer (e.g. `Buffer.from('hello world!!')`, 13 bytes) so the "Unsupported image format" path is exercised; keep the `/Unsupported/` assertion and all other assertions unchanged. Source (`images.ts`) unchanged.
- Impact: test passes; both the short-buffer and unsupported-format guards remain in the source; no contract change.

## D-022 — P2-T04A erratum: service import also needs agent/supplier option types (2026-12-26, accepted)
- Context: The P2-T04 `service.ts` `VouchersService` interface references `VoucherAgentOption` and `VoucherSupplierOption` (return types of `listAgents`/`listSuppliers`), but the packet import omits them (same class as D-020). Without them, typecheck fails (undefined names).
- Decision: Extend D-020 (non-normative, no behavior change): the `service.ts` type import from `../contracts.js` must be `VoucherCreateInput, VoucherUpdateInput, VoucherDetailDto, VoucherSummaryResponse, VoucherListItemDto, VoucherAgentOption, VoucherSupplierOption, VoucherWarning, VoucherImageDto` (drop nonexistent `VoucherListResponse`). All other code unchanged.
- Impact: typecheck passes; contracts already define these types (P2-T04A Step 2b).

## D-023 — P2-T04A erratum: remove unused `logger`; underscore `opts` param (2026-12-26, accepted)
- Context: P2-T04 `service.ts` destructures `logger` from `ctx` but never uses it, and the `opts` parameter is unused until Plan 3 (extractor wiring). Both trigger `@typescript-eslint/no-unused-vars`.
- Decision: Erratum (non-normative, no behavior/interface change): (a) remove `logger` from the `const { ... } = ctx` destructure; (b) rename the `opts` parameter to `_opts` (kept for Plan 3 extractor wiring; ignored by the D-016 `^_` rule). Positional signature unchanged.
- Impact: lint passes; Plan 3 may use `_opts.extractor` when scan is added.

## D-024 — Root `.jpeg` sample photos gitignored (2026-12-26, accepted)
- Context: The 7 real receipt photos are present in repo root as `WhatsApp Image *.jpeg`; `.gitignore` only covered `/*.jpg`, so they showed as untracked and broke clean-worktree recovery.
- Decision: Extend `.gitignore` with `/*.jpeg`, `/*.JPG`, `/*.JPEG` (consistent with `/*.jpg`). Keep the photos on disk (needed for live smoke and Plan 5 fixtures); never commit them.
- Impact: clean worktree; sample photos remain untracked project data.

## D-025 — P3-T01 erratum: service.ts re-exports `ReceiptExtractor` (2026-12-26, accepted)
- Context: P3-T01 moves `ReceiptExtractor` to `extraction/types.ts` and removes the local interface from `service.ts`, but `backend/index.ts` (P2-T04B) imports `type ReceiptExtractor` from `./service.js`. Removing the export without re-exporting breaks index.ts typecheck.
- Decision: Erratum (non-normative): `service.ts` imports `ReceiptExtractor` from `./extraction/types.js` and re-exports it (`export type { ReceiptExtractor };`) so `index.ts` keeps working without being modified in P3-T01. No behavior change.
- Impact: typecheck passes; index.ts unchanged until P3-T03.

## D-026 — P3-T03 erratum: scan.ts unused import + export Semaphore (2026-12-26, accepted)
- Context: P3-T03 `extraction/scan.ts` imports `sha256Hex` from `../images.js` but never uses it (it computes `createHash('sha256')` directly) → lint failure. Also `Semaphore` must be exported for `routes.ts`/`index.ts` (plan says "Export Semaphore from scan.ts"), but the snippet declares `class Semaphore` without `export`.
- Decision: Erratum (non-normative): remove the unused `sha256Hex` import; declare `export class Semaphore`. No behavior change.
- Impact: lint passes; Semaphore importable by routes/index.

## D-027 — P3-T03 erratum: routes.ts needs `ReceiptExtractor` type import (2026-12-26, accepted)
- Context: P3-T03 `routes.ts` changes `createVouchersRouter(ctx, service, scan: { extractor: ReceiptExtractor | null; sem: Semaphore | null })`, but the packet's import list omits the `ReceiptExtractor` type → typecheck failure.
- Decision: Erratum (non-normative): `routes.ts` imports `type { ReceiptExtractor } from './extraction/types.js'` (and `Semaphore`/`scanVoucher` from `./extraction/scan.js`). The test helper `modules/vouchers/test/helpers.ts` may be extended to accept `{ env?, extractor? }` while keeping the existing `moduleOpts` option working for P2-T04B's api.test.ts. No behavior change.
- Impact: typecheck passes; scan route typed; existing Plan 2 tests remain green.

## D-028 — P3-T01 erratum: NOT_A_VOUCHER message includes code (2026-12-26, accepted)
- Context: P3-T01 test asserts `toThrow(/NOT_A_VOUCHER/)`, but the packet-verbatim `AppError('NOT_A_VOUCHER', 'Image does not appear to be a purchase voucher')` message does not contain the code (AppError uses the supplied message as-is). Same class as D-015.
- Decision: Erratum (non-normative, no behavior/contract change): prefix the thrown message with `NOT_A_VOUCHER: ` so the message contains the code and the packet test passes unchanged. `error.code`/`status` remain `NOT_A_VOUCHER`/422.
- Impact: test passes; message redundantly includes the code (harmless).

## D-029 — Plan 4 D-007 expansion pass + splits (2026-12-26, accepted)
- Context: Plan 4 tasks are behavioral/outline-level (R-03/D-007). Packets must be concrete file-level component/test specs before dispatch. P4-T05 and P4-T06 are oversized.
- Decision: Rewrite P4 packets with exact files, component props/state, imports, behaviors, and test assertions. Split:
  - **P4-T05 → P4-T05A** (`image.ts`, `VoucherForm`, `VoucherFormFields`, `VoucherWarnings`, `api.ts` form helpers + tests) and **P4-T05B** (`CapturePage` scan/manual/fallback + tests).
  - **P4-T06 → P4-T06A** (`VoucherListPage`, `VoucherDetailPage`, list/detail `api.ts` + tests) and **P4-T06B** (`SettingsPage`, `VoucherEditPage`, `modules/vouchers/frontend/index.tsx`, router wiring + tests).
  State `taskOrder` replaces P4-T05/P4-T06 with the A/B pairs; P4-T07 depends on P4-T06B. Total tasks 30→32; plan scope unchanged.
- Impact: smaller reviewable units; dependency order preserved.

## D-030 — P4-T02 empty frontend registry; P4-T06B populates it (2026-12-26, accepted)
- Context: Plan Task 2 creates `moduleRegistry.tsx` importing `vouchersFrontend` from `@farmer/module-vouchers/frontend`, but that file is created in Task 6 (P4-T06B). Importing it in P4-T02 breaks typecheck/build (same class as D-018).
- Decision: P4-T02 creates `apps/web/src/app/moduleRegistry.tsx` with a typed empty registry `export const frontendModules: Record<string, FrontendModule> = {};` (valid, no placeholder). P4-T06B adds `vouchers: vouchersFrontend`. AppShell/router render Dashboard/Capture/Settings regardless; module routes/nav appear once registered.
- Impact: P4-T02..T05 build with an empty registry; P4-T06B wires the vouchers module.

## D-031 — FrontendModule type + VoucherEditPage gap (2026-12-26, accepted)
- Context: The plan leaves `FrontendModule` placement ambiguous and references `<VoucherEditPage />` in the module manifest without listing the file in Task 6.
- Decision: Define `FrontendModule` in `packages/ui/src/types.ts` (uses `ReactNode` for `element`; fields `id`, `routes: {path,element,title}[]`, `navItem?`, `dashboardWidgets?: {id,title,element,order}[]`, `settingsSection?`), exported from `@farmer/ui`. Create `apps/web/src/features/vouchers/VoucherEditPage.tsx` in P4-T06B (loads detail, renders `VoucherForm`).
- Impact: single shared type; edit route implemented.

## D-032 — Frontend test execution (2026-12-26, accepted)
- Context: Root `vitest.config.ts` includes only `*.test.ts` (not `.test.tsx`), so `packages/ui` and `apps/web` component tests need workspace-level vitest configs.
- Decision: `packages/ui` and `apps/web` each get a `vitest.config.ts` (jsdom) and `test` script; the Plan 4 gate runs `npm run test -w @farmer/ui` and `npm run test -w @farmer/web` in addition to root `npm test`. No host browser required; tests run in jsdom under Node.
- Impact: component tests run in the devbox without a browser.

## D-033 — P4 AppShell/router created in P4-T06B (2026-12-26, accepted)
- Context: Plan Task 2 creates `AppShell.tsx`/`router.tsx`, but the router references Dashboard/Capture/Settings/module pages created in later tasks (forward dependency).
- Decision: P4-T02 delivers deps/API client/PWA/registry; `AppShell.tsx` + `router.tsx` + `main.tsx` wiring are created in P4-T06B after all pages exist. Plan scope unchanged.
- Impact: dependency-correct ordering; no placeholder routes.

## D-034 — Frontend DTOs in `apps/web/src/api/types.ts` (2026-12-26, accepted)
- Context: The plan wants pages to use contracts re-exported from `@farmer/module-vouchers/frontend`, but that manifest is created in P4-T06B (forward dependency).
- Decision: Define frontend DTOs in `apps/web/src/api/types.ts` (mirroring backend contracts) and a local zod form schema in `VoucherForm`; the module frontend manifest may re-export contracts later. Non-normative.
- Impact: pages build without forward deps; DTOs match the API envelope.

## D-035 — Add Vite `resolve.alias` for `@farmer/*` in apps/web (2026-12-26, accepted)
- Context: `apps/web/vite.config.ts` (P1-T10) has no `@farmer/*` aliases; Vite does not read tsconfig paths, so importing `@farmer/shared`/`@farmer/ui`/`@farmer/module-vouchers/frontend` would fail the web build (vitest config has aliases, build config does not).
- Decision: P4-T02 modifies `apps/web/vite.config.ts` to add `resolve.alias` for `@farmer/shared` → `packages/shared/src/index.ts`, `@farmer/ui` → `packages/ui/src/index.ts`, `@farmer/module-vouchers/frontend` → `modules/vouchers/frontend/index.tsx`. Non-normative build config fix.
- Impact: `vite build` resolves workspace packages; no behavior change.

## D-036 — P4-T02 erratum: `apiRequest` body type (avoid BodyInit casts) (2026-12-26, accepted)
- Context: `apps/web/src/api/client.ts` types `init` as `RequestInit & { body?: unknown; headers?: Record<string,string> }`; the intersection keeps `body` as `BodyInit | null`, so callers passing a JSON object (e.g. `{ pin }`) fail typecheck and P4-T03 had to use `as unknown as BodyInit` casts.
- Decision: Erratum (non-normative): change the signature to `Omit<RequestInit, 'body'> & { body?: unknown; headers?: Record<string,string> }` for both `apiRequest` and `apiRequestWithMeta`, and remove the `as unknown as BodyInit` casts in `useAuth.ts`. Authorize the P4-T03 fix loop / P4-T05A implementer to make this change.
- Impact: type-safe JSON bodies; no runtime change (client already JSON.stringify's `body`).

## D-037 — Align `@farmer/module-vouchers/frontend` to `index.tsx` (2026-12-26, accepted)
- Context: `tsconfig.base.json` maps `@farmer/module-vouchers/frontend` → `modules/vouchers/frontend/index.ts` and `modules/vouchers/package.json` exports `./frontend` → `./frontend/index.ts`, but the actual file is `index.tsx` (created in P4-T06B). Importing the alias crashes TS 5.7 ("Debug Failure"); P4-T06B used a relative import workaround. vite/vitest aliases already point to `index.tsx`.
- Decision: Erratum (non-normative): change `tsconfig.base.json` path and `modules/vouchers/package.json` export to `./frontend/index.tsx`; update `apps/web/src/app/moduleRegistry.tsx` to import `vouchersFrontend` from `@farmer/module-vouchers/frontend` (alias) instead of the relative path. No behavior change.
- Impact: consistent resolution across tsc/Vite/vitest/Node; module registry uses the package export.

## D-038 — P5-T02 E2E script name & devbox E2E adapter (2026-12-26, accepted)
- Context: Plan Task 2's file list says add script `e2e:web: "playwright test"`, but the compose `e2e` service command runs `npm run e2e --workspace @farmer/web` and the Plan Task 4 CI invokes the `e2e` profile. Also the devbox has no `docker`/`docker compose` (D-011), though `podman-remote` works and Postgres (`$DATABASE_URL`) is reachable.
- Decision: (a) `apps/web/package.json` adds script `"e2e": "playwright test"` (the name used by compose/CI); the `e2e:web` spelling is treated as a plan typo. (b) Pin `@playwright/test` to the exact version of the Playwright container tag used (`mcr.microsoft.com/playwright:vX.Y.Z-noble`); the default plan tag `v1.50.1-noble` is used (registry manifest returns 200). (c) E2E execution adapter (D-011): attempt real execution via `podman-remote` and/or host-Node servers + Playwright Chromium against `127.0.0.1` only; never expose LAN. If the immutable container profile cannot run here, record the exact blocker and mark `DONE_WITH_CONCERNS`; never fabricate PASS.
- Impact: consistent script name; explicitly bounded E2E evidence with real-exec preference.

## D-039 — P5-T02 E2E assertions aligned to implemented v1 behavior (2026-12-26, accepted)
- Context: Plan Task 2's E2E flow assumes (a) the dashboard can show the scanned voucher under "Today"/current ranges, but the fake extractor returns fixture 214 dated `2024-04-26`; and (b) the duplicate-scan error card offers an "existing voucher link", but `CapturePage` renders only the mapped message + Retry/manual fallback, and `DUPLICATE_IMAGE` carries no existing-voucher id (P4 gap, backlog).
- Decision: Erratum (non-blocking, E2E-only): (a) assert the scanned 214 under a Custom range `2024-04-01..2024-04-30`, and assert "Today" only after the manual voucher dated today; (b) assert the duplicate error text "already attached" and the manual-fallback button, not a link. No application code change in P5-T02 (packet scope is compose + E2E files).
- Impact: deterministic, passing E2E covering the same intents; the missing existing-voucher link is recorded in backlog for a later fix.

## D-040 — Vite dev `server.allowedHosts` for E2E service hostname (2026-12-26, accepted)
- Context: The Plan 5 E2E profile reaches the web dev server at `http://e2e-web:5173`. Vite ≥5.4.12/6 blocks requests whose Host header is not localhost/IP (`Blocked request. This host ("e2e-web") is not allowed.`), so the compose E2E flow cannot load the app without an allow-list.
- Decision: Add `server.allowedHosts: ['e2e-web', 'localhost', '127.0.0.1']` to `apps/web/vite.config.ts` (dev-only; production is nginx). This is within the P5-T02 E2E-enablement scope (`git add ... apps/web`).
- Impact: E2E containers can load the dev app by service name; LAN IP/localhost dev access unaffected.

## D-041 — `crypto.randomUUID` fallback for insecure LAN contexts (2026-12-26, accepted)
- Context: P5 E2E surfaced `crypto.randomUUID is not a function` in the browser. `crypto.randomUUID` only exists in secure contexts (HTTPS or localhost); the v1 production app is served to phones over plain HTTP on a LAN IP (`http://<host-lan-ip>:8080`), and E2E serves it as `http://e2e-web:5173`. Without a fallback, scan/create/confirm throw before calling the API — a release blocker (FR-01/02/04, QR-05).
- Decision: Harden `apps/web/src/api/client.ts` `idempotencyKey()`: use `crypto.randomUUID` when present, else build a UUIDv4 from `crypto.getRandomValues` (fallback `Math.random` only if no Web Crypto). Add unit tests. This minimal fix is authorized within Plan 5 hardening despite the P5-T02 packet file list.
- Impact: idempotency keys work over LAN HTTP; no API contract change.

## D-042 — Invalidate voucher caches after edit/confirm (2026-12-26, accepted)
- Context: E2E showed the detail page displaying `draft` right after Confirm because `VoucherEditPage` navigated using the stale cached `['voucher', id]` query (staleTime 15s) and never invalidated it (or `['vouchers']`/summary).
- Decision: Harden `VoucherEditPage.handleSubmit` to await `invalidateQueries(['voucher', id])` and invalidate `['vouchers']` before navigating (also keeps list/summary fresh). Minimal app fix authorized within Plan 5 hardening.
- Impact: confirmed status/details appear immediately; no API change.

## D-043 — Testbox single-port packaging (post-release) (2026-12-26, accepted)
- Context: The labpc testbox (`setup-testbox.sh` + `testbox/compose.yaml`) runs one image/container exposing one port, injects `DATABASE_URL`, and polls `TESTBOX_HEALTH_PATH=/healthz`. v1 prod separates nginx (web) and api; the devbox has no host `podman`/`podman-compose`, so `setup-testbox.sh` cannot run here directly (podman-remote only).
- Decision: Add an additive testbox artifact, leaving the v1 prod contract untouched (`docker-compose.yml`, `Dockerfile.api`, `Dockerfile.web`, `apps/api/src/server.ts` unchanged):
  - `apps/api/src/server-single-port.ts`: builds the same kernel context (migrations at boot), serves the built web SPA from `WEB_DIST_DIR` and delegates `/api/*` + `/readyz` to the existing app; outer `/healthz` returns 2xx only when DB + storage are ready; listens on `0.0.0.0:${PORT:-3000}`; non-root runtime.
  - `Dockerfile.testbox`: multi-stage build of api + web; runtime copies bundled server, migrations, modules, and web dist; runs `node dist/server-single-port.js` as `node`.
  - `apps/api/build.mjs`: optional `BUILD_ENTRY`/`BUILD_OUTFILE` env (defaults unchanged) to emit `dist/server-single-port.js`.
  - Deploy via podman-remote equivalents (build, push to loopback `localhost:5000`, pull, run on `labpc-net` with `0.0.0.0:8080->3000`); non-secret env in gitignored `testbox/app.env`, test DB creds stay in gitignored `testbox/.env`.
- Impact: testbox can run the app same-origin on one port; v1 prod images/compose behavior unchanged. Registry remains loopback-only.

## D-044 — Testbox AI provider & model selection (post-release) (2026-12-26, accepted)
- Context: testbox initially ran `AI_PROVIDER=disabled`, then `fake` to guarantee scans. With `fake`, every upload returned fixture 214 → extracted text did not match images and repeat uploads hit `DUPLICATE_VOUCHER`. Real Gemini `gemini-helium` was returning 503/timeout; `gemini-4-carbon`/`neon` hit 429 quota. `gemini-3.5-flash-lite` works for text and image extraction.
- Decision: Testbox runs real Gemini with `GEMINI_MODEL=gemini-3.5-flash-lite` (config in gitignored `/workspace/testbox/app.env`; key test-only, never committed/baked). Keep `AI_PROVIDER=fake` available for deterministic E2E only. Production must verify its own current model in Google docs. `AI_CONCURRENCY=1`, 60s timeout.
- Impact: Real extraction on testbox; no source or prod contract change.

## D-045 — Dashboard range UX (post-release) (2026-12-26, accepted)
- Context: range buttons existed but the dashboard default (current month) hid data whose printed dates were older; empty ranges replaced the summary, so clicks looked inert.
- Decision: Ranges ordered **Today · This month · Custom · All time**, default **Today**. Always render the KPI summary (including zeros); show range-specific empty text (“No vouchers today/this month/in this range/yet”). Dedicated **Scan voucher** button in the header. “All time” omits `from`/`to`.
- Impact: Clear feedback per range; no API contract change.

## D-046 — Summary/list date semantics = voucher date (post-release) (2026-12-26, accepted)
- Context: A temporary `dateField=entry|voucher` summary toggle (recorded date vs printed voucher date) was added, then reverted per product decision.
- Decision: Both the summary and the dashboard high-level list filter by **voucher_date** (the printed receipt date). The `dateField` API parameter was removed. “Today” means receipts *dated* today.
- Impact: Accounting semantics preserved; dashboard reflects printed dates.

## D-047 — Dashboard high-level vouchers table (post-release) (2026-12-26, accepted)
- Context: The dashboard showed a deductions-by-label breakdown plus daily/monthly tables; product wants a high-level, actionable list.
- Decision: Remove the deductions breakdown and daily/monthly sections. Add a **sortable + searchable** table below the summary with columns: Voucher date · Voucher number · Supplier name · Total quantity · Gross · Deduction · Grand total (confirmed vouchers for the selected voucher-date range, up to 100). Sorting/search are client-side. The vouchers list DTO now includes `deductionsTotal`.
- Impact: One glanceable table; `VoucherListItemDto`/frontend `VoucherListItem` gained `deductionsTotal`; summary `daily/monthly/deductionsByLabel` remain in the API for compatibility.

## D-048 — Remove Voucher ID column (post-release) (2026-12-26, accepted)
- Context: Full UUIDs dominated the mobile table.
- Decision: Drop the Voucher ID column; search still covers voucher number, supplier name, and voucher date.
- Impact: Cleaner mobile table; no API change.

## D-049 — v1.0.1.0 iteration and product versioning model (2026-12-26, accepted)
- Context: v1.0.0.0 (Plans 1–5) is released to testbox. The next feature iteration is the unified single/bulk receipt scan. The user requested four-part product versioning per iteration.
- Decision: Use `MAJOR.MINOR.PATCH.BUILD` product versions. v1.0.0.0 = initial release; **this iteration = v1.0.1.0**. Represent it in root `VERSION`, `CHANGELOG.md`, README, and execution docs. Task commits continue to end with `[P6-Txx]` per AGENTS.md; no merge/tag/push until the human-approved final gate.
- Impact: One documented version marker per iteration; no npm semver conflict (four-part version is not stored in package.json).

## D-050 — Unified single/bulk scan, client-driven concurrency (2026-12-26, accepted)
- Context: Receipts arrive as multiple WhatsApp images; scanning one at a time is high-friction. A server-side batch/worker was considered and rejected to avoid new tables, a durable queue, and restart semantics for a single-owner LAN app.
- Decision: The existing Scan entry accepts 1–25 receipts. The browser reuses `POST /api/v1/vouchers/scan` with `BULK_CONCURRENCY=2` (server `Semaphore`/`AI_CONCURRENCY` unchanged), creating one draft per success. `BULK_MAX_ITEMS=25` is a client constant to raise later (with `SCAN_RATE_LIMIT_PER_MIN`). Adaptive UX: 1 receipt success auto-opens edit (preserves v1.0.0.0); 2+ stays on `/capture` with per-item progress and a results summary. Explicit Extract CTA, drafts-only, offline pause+manual Resume, per-item stable idempotency key, inline manual fallback, first-25-on-overflow, page copy “Scan receipts”.
- Out of scope (backlog): WhatsApp share-target (needs HTTPS/PWA), zip ingestion, server-persisted batch jobs, cancellation, auto-confirm, dedicated batch history.
- Impact: No API/schema change; one new UI component and pure queue utilities; existing single-scan E2E preserved.

## D-051 — Scan hardening: configurable rate limit + duplicate-image race (2026-12-26, accepted)
- Context: Bulk scanning issues several rapid scan calls (FR-10 expects a scan rate limit), and concurrent identical images can race the `images.sha256` unique index and surface a 500.
- Decision: Add `SCAN_RATE_LIMIT_PER_MIN` (default **120**, env-only) applied to `POST /api/v1/vouchers/scan` with a `RATE_LIMITED` envelope. On `23505` in `storeImage`, re-query by sha, adopt the existing image, and return `DUPLICATE_IMAGE` with `existingVoucherId` only when it is already linked. Include `existingVoucherId` in the scan-path duplicate details.
- Impact: Bulk stays under the limiter; concurrent duplicates are deterministic 200/409, never 500; no migration.

## D-052 — P6-T03 erratum: drop `useBlocker` in-app guard (2026-12-26, accepted)
- Context: Plan 6 Task 3 required `useBlocker` to confirm leaving `/capture` while a batch is running. React Router 6.30 data-router navigation builds a `Request` with a jsdom `AbortSignal`; under vitest/jsdom (undici) this throws `RequestInit: Expected signal to be an instance of AbortSignal`, breaking the component tests. Using `useBlocker` also forces the whole test harness onto `createMemoryRouter`.
- Decision: Erratum (non-normative): keep `beforeunload` protection, the persistent “Keep this screen open” note, and disabled mode switching while processing; do not use `useBlocker`. Bottom-nav SPA navigation is not blocked. Addressed as P6-F7 in backlog.
- Impact: no API/draft behavior change; tests stay on `MemoryRouter`; users leaving mid-batch stop unstarted receipts, while already-created drafts persist in Drafts.

## D-053 — v1.0.2.0 draft list approve/reject actions (2026-12-26, accepted)
- Context: Confirming drafts required opening Edit then “Confirm & Save”, which is slow for reviewing scanned drafts. The list already links to detail/edit and the backend already exposes idempotent confirm and soft delete.
- Decision: Iteration **v1.0.2.0**. Draft cards in the Vouchers list gain one-tap **Approve** (`POST /vouchers/:id/confirm`), confirm-guarded **Reject** (`DELETE /vouchers/:id`), and a **Review** edit link. Actions render only for drafts, sit outside the card’s detail link, and invalidate list/summary/draft-count caches with a toast. No API/DB/schema change.
- Out of scope: bulk approve/reject, reopening confirmed vouchers, inline editing, confirm-rule changes.
- Impact: Faster draft review; destructive reject remains explicit; existing auth/audit/soft-delete behavior unchanged.

## D-054 — v1.0.2.1 testbox upload persistence + missing-image handling (2026-12-26, accepted)
- Context: Redeploying the testbox recreated the container without an uploads volume, so `/data/uploads` was empty while `mod_vouchers.images` rows persisted. Old receipts returned 500 `ENOENT` and the UI showed broken images. Bulk upload itself reproduced correctly (3 receipts → 3 drafts); the visible breakage was missing image files.
- Decision: Patch iteration **v1.0.2.1**. Mount the named `testbox-uploads` volume at `/data/uploads` in `testbox/compose.yaml` (and manual runs). `getImageContent` maps a missing file to `404 NOT_FOUND`; `ImagePreview` renders an “Image unavailable” placeholder on load error. Legacy missing files are not fabricated.
- Impact: New testbox uploads survive redeploys/restarts; old broken images degrade cleanly; no API/database change beyond the 404 status. The app-shell service worker also moves to network-first navigation with cache `farmer-shell-v2` so phones do not keep a stale bundle after a redeploy.

## D-055 — v1.0.2.2 review supplier emphasis + receipt hover preview (2026-12-26, accepted)
- Context: During review, the supplier is the primary accounting party but the form listed agent details first/equally. Users also need to compare extracted values against the original receipt without leaving the page.
- Decision: UI-only iteration **v1.0.2.2**. Supplier is rendered first and emphasized in the review form, voucher cards, and detail header; agent details are secondary/muted but editable. `ImagePreview` shows a larger hover preview on `(hover: hover)` devices and keeps click/tap full-screen; the review form adds a “Hover or tap to enlarge” hint callout.
- Impact: Faster supplier verification; original receipt available while reviewing; no API/DB/schema or security change.

## D-056 — v1.0.2.3 app-wide UI/UX polish (2026-12-26, accepted)
- Context: Visual review of all screens found text-as-icons in the bottom nav, a non-anchored nav, “Farmer App” AppBar titles, duplicate page titles, awkward form rows, inconsistent settings inputs, unstyled draft/empty links, and a table-only mobile dashboard.
- Decision: UI-only iteration **v1.0.2.3**. Fixed/centered bottom nav with SVG icons; route-derived AppBar titles; duplicate H1s removed; footer pinned above the nav; toasts clear the nav; dashboard responsive cards + 2×2 ranges + styled links; capture compact queue + fixed extract bar; review card sections + sticky actions; settings/auth full-width inputs; detail receipt card + outlined delete; global focus/press/link styles.
- Impact: Cohesive mobile-first UI; no API/DB/security change.

## D-057 — v1.0.2.4 mobile summary overflow fix (2026-12-26, accepted)
- Context: On narrow phones, dashboard summary KPI values could exceed their cards when amounts were long.
- Decision: Patch **v1.0.2.4**. The KPI grid is 2 columns on mobile, KPI values scale (`clamp`) and wrap (`overflow-wrap:anywhere`), and detail total rows wrap long amounts. No API/DB change.
- Impact: Summary values remain inside their cards at 360–430px widths.

## D-058 — v1.0.2.5 unlabeled deductions are normal + voucher UX refresh (2026-12-26, accepted)
- Context: Receipts deliberately contain an unlabeled deduction row (spec §1.3, §250, §313); the extractor stores it as `label: ""` and the UI already renders `Unlabeled` on detail. Despite this, `calculateVoucher` emitted an `UNLABELED_DEDUCTION` warning for every such voucher and the review form re-added its own copy, so detail pages printed "Deduction has no label" as if it were an anomaly. Separately, voucher pages (list/detail/review) look dated/clumsy: nested bordered cards, no type hierarchy, duplicated badges, full-size status buttons.
- Decision (normative, UI+contract): iteration **v1.0.2.5**.
  - Unlabeled deduction rows are treated as normal receipt data: remove `UNLABELED_DEDUCTION` from `WarningCode` and stop emitting it from `calculateVoucher`; remove the review-form copy; render empty labels as `Unlabeled` everywhere. No other warning changes.
  - Scope is the voucher screens only: list, detail, review/edit, warnings banner, plus shared `@farmer/ui` primitives/tokens. Dashboard/Capture/Settings untouched this iteration.
  - Visual direction: refine the existing farmer-green tokens (type scale, weights, elevation, subtle surfaces, chip tones) to a clean, minimal, high-whitespace layout; no palette replacement.
- Addendum: `docs/superpowers/specs/2026-12-26-unlabeled-deductions-ui-addendum.md`; requirements resolution R-07.
- Impact: API `VoucherDetailDto.warnings` no longer includes `UNLABELED_DEDUCTION`; domain/scan/api tests updated; unlabeled rows remain stored/edited normally. UI-only redesign otherwise; no schema/security change. Version docs → 1.0.2.5.

## D-059 — v1.0.2.6 remove cross-date duplicate warning, supplier-scoped uniqueness, ledger UI (2026-12-26, accepted)
- Context: On existing vouchers users still saw `UNLABELED_DEDUCTION` because the testbox runs v1.0.2.4 (warnings are computed per read, so deploying v1.0.2.5 clears it). They also saw `POSSIBLE_DUPLICATE_VOUCHER` ("Voucher number found on N other date(s)"): agents legitimately reuse voucher numbers across auction days, so correlating numbers across dates is noise. The vouchers-list/detail/Items/Deductions/Totals still use stacked bordered cards that consume mobile space.
- Decision (normative): iteration **v1.0.2.6**.
  - Remove `POSSIBLE_DUPLICATE_VOUCHER` from the warning vocabulary and delete `findPossibleDuplicates`/`dupWarnings`; no cross-date correlation.
  - Duplicate identity is **supplier + voucher_no + voucher_date**, not agent-based. Same supplier/number/date on an active voucher stays `409 DUPLICATE_VOUCHER`; the same number may be issued to different suppliers on the same date (e.g. ~100 vouchers for ~100 suppliers on one auction day).
  - Detail and review/edit present Items, Deductions, Totals as a flat ledger (hairline sections, no boxes); totals become a compact grid.
- Migration: `modules/vouchers/migrations/m_vouchers_0002_supplier_unique.sql` replaces `vouchers_active_unique_uidx` with `(supplier_id, voucher_no, voucher_date)` where not deleted.
- Addendum: `docs/superpowers/specs/2026-12-26-supplier-uniqueness-ledger-addendum.md`.
- Impact: `WarningCode` no longer includes `POSSIBLE_DUPLICATE_VOUCHER`; `DUPLICATE_VOUCHER` matching changes; one forward-only migration (may fail boot if existing supplier/number/date collisions exist). UI-only layout otherwise.

## D-060 — v1.0.2.7 reviewer workspace + cross-screen design audit (2026-12-26, accepted)
- Context: On Edit voucher, grid fields overflow their columns (inputs lack `min-width:0`, so long agent/address values overlap neighbours); the original receipt is only an 88×112 thumbnail; the sticky Save/Confirm bar competes with the fixed nav; Items/Deductions are tall per-row blocks. A visual audit of Dashboard, Settings and Capture also shows box-heavy layouts (2×2 range buttons, KPI cards, carded settings/capture).
- Decision: iteration **v1.0.2.7**.
  - Fix the layout system: `Field` gets `min-width:0`; grids use `minmax(0,1fr)` so values never overflow.
  - Edit/Review becomes a reviewer workspace: on wide screens the original receipt is a persistent side panel; on phones it is a prominent, larger top card (tap to zoom), never hidden. Header fields group supplier/voucher/agent cleanly; items and deductions are compact; sticky actions sit above the nav with elevation.
  - Consistency pass: Dashboard uses a segmented range control + flat summary grid + flat draft notice + list-style mobile rows; Settings and Capture use flat sections and tokens; remove decorative boxes that consume mobile space.
  - No API/DB/schema/security change.
- Addendum: `docs/superpowers/specs/2026-12-26-reviewer-workspace-addendum.md`.
- Impact: UI-only; version docs → 1.0.2.7.

## D-061 — Unified search: summary alignment, 2-char minimum, date matching (2026-12-27, accepted)
- Context: Dashboard search filtered the list client-side while Summary KPIs kept whole-range totals; date matching was inconsistent (Dashboard matched the displayed date, Vouchers matched only ISO); both searches fired at one character; Vouchers had no search-specific empty guidance.
- Decision: Iteration **v1.0.2.8** (web + vouchers list query):
  - Both free-text searches match only **supplier name**, **voucher number**, and **voucher date** (`DD/MM/YYYY` or `YYYY-MM-DD`). Agent filtering remains in the Vouchers filter sheet; notes/agent are no longer part of `q`.
  - Both require at least **2 trimmed characters**. One character leaves results unfiltered and shows `Type at least 2 characters to search.`
  - Dashboard Summary derives from the filtered rows (`sumMoney`) and shows `Filtered to N of M vouchers · Show all`.
  - No-match `EmptyState` on both screens lists the supported fields and offers `Clear search`.
  - No DB/schema/security change. `GET /vouchers?q` gains date matching and drops notes/agent text matching.
- Impact: Search behavior and hints are consistent across Dashboard and Vouchers; summary and visible list agree during search. Search/summary remain bounded by the dashboard's 100-row client-side set (TB-01).

## D-062 — Global search toggle, enabled by default (2026-12-27, accepted)
- Context: Free-text search exists on Dashboard and Vouchers and is useful by default, but an installation should be able to turn it off (policy or workflow preference) without editing code. Settings is the established global configuration surface.
- Decision: Iteration recorded retroactively as **v1.0.1.1** (no `VERSION` bump, no tag):
  - Add `CoreSettings.searchEnabled` (default **true**), persisted as `core.settings.search_enabled` JSONB, exposed by `GET/PATCH /api/v1/settings`; PATCH validates a boolean.
  - Settings → Preferences gets an accessible `Switch` (`@farmer/ui`) saved with the existing form.
  - When disabled: Dashboard and Vouchers hide their search boxes, Vouchers removes `q` from the URL and omits it from list requests, and `GET /vouchers` ignores `q` server-side.
  - Summary endpoints are unchanged (they have no free-text `q`).
  - Changelog records the change under `[1.0.1.1] — 2026-12-27 (retroactive)` to reflect where it belonged; the deployed image is still built from the current branch and versioned by git SHA.
- Impact: Global search preference default-on; no DB migration, API shape change beyond the settings boolean, or security change. Testbox deployed with the existing uploads volume.
- Addendum: `docs/superpowers/specs/2026-12-27-search-toggle-addendum.md`.

## D-063 — Server-side visual duplicate detection with perceptual hashes (2026-12-27, accepted)
- Context: Multiple people may upload receipts from different devices. The queue fingerprint (`name:size:lastModified`) misses renamed/re-encoded copies, and exact SHA-256 misses visually identical photos with different bytes, so duplicates can consume AI extraction and create noise. The image table is also the natural place to accumulate dedupe metadata.
- Decision: Iteration **v1.0.3.0** (Plan 13):
  - Store a server-computed `dhash64-v1` perceptual hash and four 16-bit bands per image (new migration `m_vouchers_0003_image_phash.sql`), with band indexes for near-match candidates.
  - `storeImage` checks exact SHA first, then visual distance against images on active vouchers: block `≤6`, return `POSSIBLE_DUPLICATE_IMAGE` for `7–10` with explicit override, allow above `10`. Thresholds are env-configurable (`IMAGE_PHASH_BLOCK_DISTANCE`, `IMAGE_PHASH_WARN_DISTANCE`).
  - Duplicate details include the existing voucher summary and match kind/distance; UI links the voucher and offers `Scan anyway` only for the possible band.
  - Hash failures are fail-open with a warning; a one-off idempotent `reindex-phash` job backfills legacy images.
  - No per-user identity or duplicate-attempt analytics in this iteration; see `docs/execution/backlog.md`.
- Calibration: recompressed/resized copies measure distance 1; the minimum distinct-fixture distance is 9, so the default possible band can flag the closest distinct pair and the UI requires an explicit override.
- Impact: New native dependency (`sharp`, ~30 MB image growth), forward-only migration, new error code/details, upload/scan latency increases by hash computation (before AI), testbox backfill required.
- Addendum: `docs/superpowers/specs/2026-12-27-upload-visual-dedupe-addendum.md`.

## D-064 — Voucher upload cap + ERP Application Settings (2026-12-27, accepted)
- Context: The capture queue was hard-capped at 25 receipts, and Settings was a single flat Preferences form with no place for voucher-specific controls. The owner needs a configurable 1–100 batch cap and a denser, ERP-style settings surface.
- Decision: Recorded retroactively as **v1.0.1.2**:
  - `voucherMaxUploadItems` core setting (1–100, default 25, `voucher_max_upload_items`); client-only batch cap; server remains one image/request with the existing scan rate limit.
  - Settings rebuilt as General/Vouchers/Modules/System with a compact sidebar on wide screens and segmented tabs on phones; per-section Save for General and Vouchers; read-only Modules/System.
  - `VERSION`/`APP_VERSION` stay `1.0.3.0`; no tag.
- Follow-up (same iteration): Settings adds an **About** section with a curated feature-history list (`featureNotes.ts`) and a clearer sliders nav icon.
- Impact: No DB migration; Capture reads the setting (fallback 25). Settings UI/JSX and tests change; server limits unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-erp-settings-upload-addendum.md`.

## D-065 — Calibrated AI extraction confidence on voucher meta (2026-12-27, accepted)
- Context: Reviewers see warnings and uncertain fields but no calibrated quality signal. `extraction_runs` keeps raw responses, but vouchers do not retain confidence for review/list/analytics.
- Decision: Recorded retroactively as **v1.0.2.9**:
  - Prompt/schema v2 returns per-field scores; deterministic caps (uncertain ≤0.4, derived total ≤0.6, missing 0) and a deterministic fallback prevent overconfident model output.
  - Store `extraction_confidence` + `field_confidence` on the voucher at extraction; manual/legacy null; edits preserve the snapshot.
  - Review/detail show a confidence panel with low fields; list shows a badge; confidence is advisory only.
- Impact: Migration `m_vouchers_0004_extraction_confidence.sql`; DTO additions; no blocking behavior; `VERSION`/tag unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-confidence-bulk-review-addendum.md`.

## D-066 — Bulk approve/reject for filtered drafts (2026-12-27, accepted)
- Context: Reviewers handle many drafts one card at a time; the list already has per-draft approve/reject and filters, but no batch action.
- Decision: Recorded retroactively as **v1.0.2.9**:
  - `POST /vouchers/bulk-actions` acts on drafts matching the current filters, forces draft status, respects the search-enabled setting, caps at 200 matches, and returns partial per-item results.
  - Each voucher keeps its own transaction/audit/event; reject soft-deletes. Drafts tab shows count-aware Approve all/Reject all with confirmation and failure reporting.
  - No bulk selection semantics; actions apply to all matching filtered drafts.
- Follow-up (same iteration): batch results offer **Remove all issues** for failed/duplicate/possible items, leaving only processed drafts to review/approve; local queue only, no server deletion.
- Impact: New API/service/UI; no schema change; `VERSION`/tag unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-confidence-bulk-review-addendum.md`.

## D-067 — Dashboard server-side pagination + filtered summary (2026-12-27, accepted)
- Context: Dashboard loads up to 100 confirmed vouchers and filters/sorts only that client-side set; there is no pagination and the list silently caps at 100. Search and the filtered summary therefore stop representing the full range as data grows.
- Decision: Recorded retroactively as **v1.0.2.10**:
  - Dashboard fetches confirmed vouchers with `limit`/`page`, default page size **25**, configurable **1–100**, with Previous/Next and page count; page resets on range/search/page-size changes.
  - Dashboard search moves server-side with the existing 2-character rule and search setting.
  - `GET /vouchers/summary` accepts `q`; Dashboard fetches base + filtered summaries so the “Filtered to N of M” status stays range-wide.
  - Deduction breakdown summary query filters via the same subquery.
  - `VERSION`/tags unchanged; no schema migration.
- Follow-up (same iteration): page-size input relabelled/positioned beside search as `Rows … per page`; About feature history updated.
- Impact: Dashboard scope/UX and summary API addition; Vouchers page unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-dashboard-pagination-addendum.md`.

## D-068 — dHash256 visual verification + LSH band lookup (2026-12-27, accepted)
- Context: Live uploads were falsely rejected as “already present” before AI. On 152 active hashed images, 78 distinct-voucher pairs sat within the 64-bit dHash block band (≤6) and hundreds more in the possible band; receipt layouts are too similar for dHash64 to gate.
- Decision: Recorded under **v1.0.2.6** as requested (visual dedupe actually shipped in 1.0.3.0):
  - Add `images.phash256` (`dhash256-v1`) + 16×16-bit `phash256_bands` with a GIN index; candidates are found by band overlap and verified by SQL Hamming distance — no full-table scan.
  - Thresholds: block ≤12, possible ≤15, allow above. 256-bit same-photo variants measure 5–9; minimum distinct live distance is 23. High-confidence blocks remain non-overridable; exact SHA and post-AI voucher identity unchanged.
  - Backfill legacy images through `reindex-phash.js`; images without 256-bit hashes skip the visual gate until filled.
  - `VERSION`/tags unchanged.
- Impact: one forward migration, GIN index, backfill; 64-bit columns retained for compatibility. Visual false positives should disappear without spending extra AI tokens on distinct receipts.
- Addendum: `docs/superpowers/specs/2026-12-27-image-phash256-addendum.md`.

## D-069 — Voucher UI cleanup (2026-12-27, accepted)
- Context: The review UI showed a full bordered “Entered manually — no AI confidence.” / “No AI confidence” panel for every manual and legacy voucher, and the Drafts bulk toolbar duplicated per-card actions when only one draft matched.
- Decision: Under the current `1.0.2.10` line:
  - Manual vouchers render no confidence panel; legacy AI vouchers show one compact muted line instead of an empty card.
  - The Drafts Approve all/Reject all toolbar appears only when more than one draft matches; per-card actions remain for a single draft.
  - No API/schema change.
- Follow-up: `Button` uses `box-sizing:border-box`; Review/Edit links are border-box; Remove item/deduction controls are 44px. This removes stretched 62px action rows and undersized 36px controls.
- Impact: Cleaner voucher list/detail/edit surfaces; `VERSION`/tags unchanged.
- Addendum: none.

## D-070 — Vouchers ledger UI redesign + source-of-truth receipt (2026-12-27, accepted)
- Context: The Vouchers list was a stack of bordered cards with ~6 full-width blocks before content and heavy per-draft action rows; the detail/review surfaces treated the uploaded receipt as a small bottom thumbnail even though the receipt is the module's only source of truth.
- Decision: UI-only redesign under the current `1.0.3.0` line:
  - `/vouchers` becomes a flat ledger: compact title/search/status toolbar, dismissible filter chips, sticky-free date-group headers with hairline dividers, quiet status/confidence, compact draft Review/Approve/Reject cluster (44px targets).
  - Slim totals strip uses existing `GET /vouchers/summary`; shown on All (`includeDrafts`) and Confirmed, hidden on Drafts because the summary query cannot scope drafts-only.
  - Detail and review/edit place the receipt as a structural anchor via a shared `SourceReceipt`: left sticky column on wide screens, hero card on phones, with upload date and pixel dimensions.
  - No API/DB/schema/security change; no search or behavior change.
- Impact: Voucher list/detail/review/edit surfaces; `VERSION`/tags unchanged; test hooks and copy preserved.
- Addendum: `docs/superpowers/specs/2026-12-27-vouchers-ledger-ui-addendum.md`.

## D-071 — Vouchers list: filters-only, count-only header (2026-12-27, accepted)
- Context: the vouchers list carried a money totals strip, a free-text search box with a 2-character rule, a global search setting gate, an agent filter, and a separate filter sheet — more surface than the ledger needs at this stage and the search/filter split felt inconsistent.
- Decision: UI-only, under the current `1.0.3.0` line:
  - The header shows only the voucher count (`N vouchers · Newest first`); the gross/deductions/grand totals strip and its `/summary` query are removed. Per-voucher row amounts remain.
  - Free-text search, the `q` URL param, and the `searchEnabled` gate are removed from this page (Dashboard search is unchanged; the global setting still governs Dashboard).
  - One filter surface (bottom sheet on phones, inline panel on desktop) with a searchable **Supplier** combobox (typeahead + full supplier list + “All suppliers”) and **From/To** date range. The Agent filter is removed.
  - Uses existing `GET /vouchers?supplierId&from&to`; bulk actions send only those filters. No API/schema change.
- Impact: `VoucherListPage`, new `SupplierPicker`, list tests; `VERSION`/tags unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-vouchers-ledger-ui-addendum.md`.

## D-072 — Warm editorial vouchers UI + fluid/container-aware layout (2026-12-27, accepted)
- Context: voucher detail/review still read as boxy, fixed-width screens (720px shell, fixed 280/320px columns and fixed-size receipt thumbnails), which looks dated and does not adapt to different canvases (side panels, ultrawide, phones).
- Decision: UI-only, under the current `1.0.3.0` line:
  - Fluid shell tokens: `--app-content-max: clamp(42rem, 92vw, 96rem)`, `--app-gutter: clamp(1rem, 4vw, 3rem)` applied to AppBar and main (no fixed 720/960).
  - Voucher pages use `container-type: inline-size`; detail/review switch to two columns with `@container (min-width: 44rem)` and `grid-template-columns: minmax(0, 32%) minmax(0, 1fr)`. Receipt column is a percentage, data is `minmax(0,1fr)`.
  - `ImagePreview` gains a `fluid` mode (`width:100%; aspect-ratio:3/4; object-fit:cover`); `SourceReceipt` is fluid and used by detail and review/edit.
  - Scoped `vouchers.css` supplies a warm editorial palette (bone canvas, ink, hairlines, pale green/red), serif display accents for supplier/grand total, `clamp()` type/spacing, and restrained motion. Dashboard/Capture/Settings keep existing global tokens.
- Impact: detail/review surfaces, shared AppBar/ImagePreview, fluid app shell, responsive screenshots; `VERSION`/tags unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-vouchers-ledger-ui-addendum.md`.

## D-073 — App-wide UI structure: global editorial tokens, fluid layout, dark mode (2026-12-27, accepted)
- Context: the voucher rewrap introduced a warm editorial layer, but it was scoped to vouchers. Other routes still used older inline styles, rigid widths (688/380/220/168/720), duplicated input/card styles, and a raw NotFound; the operator also asked for a whole-app rewrap with dark mode in the same build.
- Decision: UI-only, under the current `1.0.3.0` line (no version bump):
  - Promote the warm palette/radii/shadows/display font to `:root` in `packages/ui/src/tokens.css`; make spacing fluid with `clamp()`; add global utilities (`.page`, `.intro`, `.card`, `.input`, `.eyebrow`, `.display`, `.total`, `.meta`, `.workspace`, `.receipt-rail`, `.receipt-media`, `.combobox*`, `.ledger-row`, `.reveal`). Delete `vouchers.css` and the `.vouchers-surface` color overrides.
  - Fluid shell: `--app-content-max: clamp(42rem, 92vw, 96rem)`, `--app-gutter: clamp(1rem, 4vw, 3rem)` applied to AppBar/main; container queries drive the receipt/form split at 44rem; list uses a `100ch` reading measure; inputs/cards stop using per-page fixed widths.
  - Dark mode: `:root[data-theme='dark']` token set; `useTheme` (`system|light|dark`, localStorage `farmer-theme`, system listener) + first-paint script in `index.html` and `theme-color` updates; Settings → General theme segmented control. Hardcoded overlay/shadow colors tokenized; `color-scheme` follows the theme.
  - Route structure: Dashboard gets an editorial summary hero (count + serif grand total) while keeping the `Summary` region/labels/behavior; Capture uses the shared card + sticky `ActionBar` (no fixed 688px bar/spacer); Settings gets one responsive nav, fluid grid, shared inputs, fixed copy, theme control; Auth and NotFound use the shared card/empty-state; serif is limited to identity/money moments.
  - Shared `NumericInput` uses `.input`; duplicated `inputStyle`/`cardStyle`/`searchStyle`/`cellStyle` and unused CSS classes removed.
- Impact: all web routes, `@farmer/ui` tokens/components, `index.html`, manifest, Settings theme; no API/DB/schema/security change.
- Verification: web tests 62/62 (incl. `resolveTheme`), build, eslint; typecheck keeps only the two pre-existing fixture errors. Preview image deployed and screenshots captured light/dark at multiple widths.
- Addendum: `docs/superpowers/specs/2026-12-27-app-wide-ui-rewrap-addendum.md`.

## D-074 — Bulk scan/review/approve UX (2026-12-27, accepted)
- Context: after a bulk upload the progress and done actions sat below the receipt queue; users scrolled down to watch progress, then landed scrolled-down on the Drafts list and had to scroll up for Approve all/Reject all. The approve confirmation also used the destructive red button.
- Decision: UI-only, under the current `1.0.3.0` line:
  - Running/paused progress is a sticky `ActionBar` (status + progress + Resume); done shows a sticky bar with “N to review” + primary **Review N drafts**. The done card keeps Retry / Remove issues / Scan more.
  - `Layout` resets scroll on pathname change so the Drafts list opens at the top with the bulk toolbar visible.
  - `ConfirmDialog` gains `confirmVariant`; **Approve = primary green**, **Reject/Delete = danger red** with confirmation. Single list Approve stays one-tap.
- Impact: Capture/ScanQueue, Layout, ConfirmDialog, list dialogs; no API/DB change; `VERSION`/tags unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-bulk-scan-preview-addendum.md`.

## D-075 — Draft receipt thumbnail preview (2026-12-27, accepted)
- Context: draft rows showed confidence/status but no image, so reviewers could not see whether a low-confidence scan was a legitimate receipt or a bad photo without opening the voucher.
- Decision: UI + additive API, under the current `1.0.3.0` line:
  - `GET /api/v1/images/:id/thumb?w=160` (clamp 80–640) uses existing `sharp` (`rotate`, resize without enlargement, WebP q70) with `Cache-Control: private, max-age=86400, immutable`.
  - Draft rows only (status `draft` + `imageId`) show a 44×56 lazy thumbnail; desktop hover shows a 480px preview, click/tap opens the original full-screen. Confirmed rows and rows without images are unchanged.
  - `ImagePreview` gains `previewSrc`/`fullSrc`/`lazy`; no full image is loaded until hover/click.
- Impact: images route/service, `ImagePreview`, voucher list; no schema change; `VERSION`/tags unchanged.
- Addendum: `docs/superpowers/specs/2026-12-27-bulk-scan-preview-addendum.md`.

## D-076 — Supplier Module v0.1.0.0 (internal insights) (2026-12-28, accepted)
- Context: receipts already carry supplier, agent, items, deductions, totals, dates, status and confidence. Operators need supplier-level visibility without a new capture flow or a supplier-facing portal.
- Decision: Add a thin `modules/suppliers` module (semver `0.1.0`, dependsOn `vouchers`) that owns `mod_suppliers.supplier_profiles` and supplier pages/nav. Vouchers remains the receipt source of truth and exposes `GET /vouchers/suppliers/overview` and `GET /vouchers/suppliers/:id/insights`. Supplier frontend consumes those HTTP contracts; no cross-module table reads, no event read model, no portal in v0.1.0.0.
  - Pages: suppliers list, supplier dashboard, editable details/profile, insights with lightweight SVG charts.
  - Profile fields: phone, address, notes, tags keyed by vouchers supplier id (no FK across schemas).
  - Charts: small SVG primitives in `@farmer/ui`; no new dependency.
  - Product `VERSION` stays `1.0.3.0`; app log entry under retroactive `1.0.1.3`; tags unchanged.
- Impact: new module + additive vouchers endpoints + UI charts; no schema change to vouchers, no security/auth change.
- Addendum: `docs/superpowers/specs/2026-12-28-supplier-module-v0.1.0-addendum.md`.

## D-077 — Supplier UI refinement: ledger-aligned list + income-first interactive charts (2026-12-28, accepted)
- Context: the first supplier module pass exposed a plain list, a dashboard dominated by deductions, and static monthly charts without values or date zoom.
- Decision: UI-only refinement under the current `1.0.3.0` line:
  - Supplier list mirrors the voucher ledger: `All / Active / No receipts` segment, search-with-icon, letter-group headers, monogram avatars, net-income rows and `Active` / `No receipts` chips.
  - Supplier dashboard is income-first: net income hero, avg per voucher, gross/deductions secondary, income-per-voucher chart; the top-deductions chart is removed from the dashboard and remains on Insights.
  - Insights monthly income and income-per-voucher use a `TimeSeriesChart`: year/month labels, hover/tap values, date brush + zoom in/out/reset, auto daily detail for ≤62-day windows, monthly otherwise.
  - `@farmer/ui` adds `SearchInput`; `BarChart` gains group semantics, hover/tap selection, 44px dense bars; `Sparkline`/`Donut` expose hidden data tables; feature-local `TimeSeriesChart` + `RangeBrush`.
  - No API/schema/security change; product `VERSION`/tags unchanged.
- Impact: supplier list/dashboard/insights, shared chart primitives; review P16-T01 approved at `8ef3174`.
- Addendum: `docs/superpowers/specs/2026-12-28-supplier-module-v0.1.0-addendum.md`.
