# Global search toggle (retroactive v1.0.1.1)

- Date: 2026-12-27
- Scope: global `searchEnabled` setting (default on), Settings switch, Dashboard/Vouchers gating,
  server-side `q` suppression, retroactive changelog entry, testbox deploy.
- Decision: D-062; addendum `docs/superpowers/specs/2026-12-27-search-toggle-addendum.md`.
- Status: implemented and verified locally; deploy recorded below.

## Changes

- Core: `CoreSettings.searchEnabled` (default true), `search_enabled` JSONB key, boolean PATCH
  validation.
- Vouchers API: `GET /vouchers?q=` is ignored when the setting is off.
- `@farmer/ui`: accessible `Switch` (`role="switch"`, 44px target).
- Settings: `Enable search` switch under Preferences, saved with timezone/currency/tolerance.
- Dashboard: hides search and forces unfiltered rows/summary while disabled.
- Vouchers: hides search, removes `q` from the URL, and omits `q` from requests while disabled;
  waits for settings before enabling search to avoid a transient filtered request.
- Version docs: `CHANGELOG` `[1.0.1.1] (retroactive)`; `VERSION` stays `1.0.2.8`; no tag.

## Interfaces produced/changed

- `CoreSettings.searchEnabled: boolean` (core + web types).
- `PATCH /api/v1/settings` accepts `searchEnabled`.
- `GET /api/v1/vouchers?q=` no longer filters when `searchEnabled=false`.
- `@farmer/ui` exports `Switch`.

## Verification (host npm, D-011 adapter)

- `npm test -- packages/core/test/services.test.ts packages/core/test/http.test.ts` → 5 passed.
- `npm test -- modules/vouchers/test/api.test.ts` → 12 passed (includes disabled-search case).
- `npm test -w @farmer/ui` → 18 passed.
- `npm test -w @farmer/web` → 11 files / 47 passed.
- root `npm test` → 19 files / 65 passed | 1 live-AI skipped.
- `npm run typecheck` → 0 (6 workspaces); `npm run lint` → 0.
- `npm run build -w @farmer/api` and `npm run build -w @farmer/web` → 0.
- E2E (podman-remote adapter, fresh Postgres + fake AI + Vite + Chromium) → **8/8 passed**
  (Playwright 1.50.1). Also fixed `apps/web/e2e/flow.spec.ts` to read the version from `VERSION`
  instead of hard-coding `v1.0.2.7`.

## Testbox deploy

Pending.
