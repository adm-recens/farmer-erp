# Plan 4 Gate — Frontend PWA (Mobile-First)

- Date: 2026-12-26
- Branch: build/v1
- Controller: devbox-agent (D-011 runtime adapter)
- Scope: P4-T01, P4-T02, P4-T03, P4-T04, P4-T05A, P4-T05B, P4-T06A, P4-T06B, P4-T07 (all `done`)
- Result: **PASS (with documented Compose-only and browser/device limitations)**

## Packetization (D-007 expansion)
- Ran `build-packets.mjs 04`; rewrote packets into concrete file-level component/test specs (D-029).
- Split P4-T05 → P4-T05A/B and P4-T06 → P4-T06A/B; state 30→32 tasks; P4-T07 depends on P4-T06B.
- Errata: D-030 (empty registry → populated in T06B), D-031 (FrontendModule + VoucherEditPage), D-032 (workspace vitest), D-033 (AppShell/router in T06B), D-034 (frontend DTOs), D-035 (vite aliases), D-036 (apiRequest body type), D-037 (module frontend alias → index.tsx).

## Completed tasks and commits

| Task | Title | Implemented | Reviewed |
|---|---|---|---|
| P4-T01 | packages/ui tokens + components | f5642d1 | f5642d1 |
| P4-T02 | Web deps, API client, PWA, registry | 994c1d4 | 994c1d4 |
| P4-T03 | Auth gate, layout, connectivity | af050de | 43c6a55 (fix D-036) |
| P4-T04 | Dashboard | e0fd8a2 | e0fd8a2 |
| P4-T05A | Image prep, VoucherForm, API layer | 5bf8f46 | 5bf8f46 |
| P4-T05B | CapturePage (scan/manual/fallback) | d2b8faf | d2b8faf |
| P4-T06A | Voucher list + detail | c5a6190 | c5a6190 |
| P4-T06B | Settings, edit page, manifest, AppShell/router | 0532719 | 37e0469 (fix D-037) |
| P4-T07 | End-to-end compile verification | ca82312 (no code change) | ca82312 |

All tasks have a fresh-reviewer verdict `APPROVED` in `docs/execution/reviews/<ID>.md`.

## Gate verification evidence (D-011 adapted commands)

All commands from repo root. npm cache `--cache /tmp/npm-cache-farmer`; test DB `farmer_test` on `app-postgres` (derived from `$DATABASE_URL`; credentials never printed).

1. `npm ci --no-audit --no-fund --cache /tmp/npm-cache-farmer` → exit 0.
2. `npm run lint --cache /tmp/npm-cache-farmer` → exit 0.
3. `npm run typecheck --cache /tmp/npm-cache-farmer` → exit 0 (6 workspaces).
4. Root `npm test` (AI-free) → exit 0; **16 files / 48 passed | 1 skipped** (live Gemini gated).
5. `npm run test -w @farmer/ui --cache /tmp/npm-cache-farmer` → exit 0; **4 passed**.
6. `npm run test -w @farmer/web --cache /tmp/npm-cache-farmer` → exit 0; **10 files / 21 passed**.
7. `npm run build -w @farmer/api --cache /tmp/npm-cache-farmer` → exit 0; `apps/api/dist/server.js` 75.4kb.
8. `npm run build -w @farmer/web --cache /tmp/npm-cache-farmer` → exit 0; `apps/web/dist/` with index.html + hashed JS/CSS + `manifest.webmanifest`/`sw.js`/`icon.svg`; no unresolved `@farmer/*` imports.
9. `podman-remote build -f Dockerfile.api --target prod -t farmerapp-api:p4gate .` → exit 0.
10. `podman-remote build -f Dockerfile.web --target prod -t farmerapp-web:p4gate .` → exit 0.

## Compile verification checklist
- `apps/api/dist/server.js` exists (vouchers module + extraction bundled).
- `apps/web/dist/index.html` + JS/CSS assets emitted.
- PWA assets copied to `apps/web/dist/` (`manifest.webmanifest`, `sw.js`, `icon.svg`).
- No unresolved `@farmer/*` imports in the web build (aliases D-035/D-037).

## Browser / device limitations (recorded)
- **No Chrome/Chromium executable in the devbox** (`/opt/google/chrome/chrome` absent; no `chromium`/`google-chrome` on PATH), so the chrome-devtools MCP browser smoke could not run.
- A local API (`127.0.0.1:3100`) + Vite dev server (`127.0.0.1:5173`) were started for the smoke and **stopped cleanly**; no LAN exposure.
- Component tests run in **jsdom** only (no real browser, no real canvas/Image decode — `prepareImage` is mocked in tests).
- Manual 390×844 dev smoke and real PWA service-worker/offline verification are **deferred to a Docker host / human** (`docker compose -f docker-compose.yml -f docker-compose.dev.yml up`, open `http://localhost:5173`).

## Compose checks NOT executed in devbox (D-011 concerns)
- `docker compose config` (base/dev/test) + R-04 port isolation — static only (P1-T02).
- `docker compose build api web` — replaced by `podman-remote build` of both prod targets (both succeeded).
- `docker compose ... api-test` lint/typecheck/test/build — replaced by host-Node equivalents (all green).
- `docker compose up` dev/prod smoke — not run.
- `.github/workflows/ci.yml` — not executed here.

## Plan 4 acceptance checklist → evidence
- All screens reachable on 390×844; bottom nav from enabled modules — router + Layout implemented; jsdom tests; real-viewport check deferred (no browser).
- Scan success / AI disabled / AI failure manual-with-photo — CapturePage tests (P4-T05B).
- Review form live totals/warnings/save draft/confirm/duplicate inline — VoucherForm tests (P4-T05A).
- List tabs/search/date + agent/supplier lookups (R-01)/load more; detail viewer/delete/edit — P4-T06A tests + implementation.
- Settings read/update PATCH — P4-T06B test.
- PWA manifest + static SW; API never cached; offline banner disables actions — P4-T02 SW (static-shell only, skips `/api/`/`/uploads/`) + Layout offline banner.
- Frontend tests + typecheck + build green — gate steps 2–8.

## Known minor findings (non-blocking; `docs/execution/backlog.md`)
P4-T01-M1/M2 (a11y focus-trap, RR warnings), P4-T02-M1 (nav sort test), P4-T04-M1..M3 (drafts states, custom resync, implicit-any), P4-T05A-M1..M3 (uploadImage code, duplicate link, void register), P4-T05B-M1..M3 (offline upload, synthetic ApiError, fallback test), P4-T06A-M1..M5 (cache invalidate, lookup states, supplier filter test, raw qty, StatusBadge), P4-T06B-M1..M3 (settings states, unused App.tsx).

## Blockers
None. Plan 4 is complete; **stop before Plan 5** pending human review of the Compose-only and browser/device limitations above.
