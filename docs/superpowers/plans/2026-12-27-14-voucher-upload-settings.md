# Plan 14 — Voucher upload count + ERP Application Settings (v1.0.1.2 retroactive)

- Date: 2026-12-27
- Branch: `build/v1`
- Recorded as: **v1.0.1.2 (retroactive)**; `VERSION` remains `1.0.3.0`; no new tag
- Decisions: D-064 (upload cap + settings UI)
- Spec addendum: `docs/superpowers/specs/2026-12-27-erp-settings-upload-addendum.md`

**Goal:** Let the owner choose how many receipts one capture batch accepts (1–100, default 25), and rebuild the Settings page as a compact ERP-style workspace with General/Vouchers/Modules/System sections.

**Architecture:** Store `voucherMaxUploadItems` in `core.settings` (no generic module-settings framework yet). Settings becomes a sidebar/tabbed page with per-section forms; Capture reads the setting and passes a dynamic `maxItems` into the client-side scan queue. The server remains one-image-per-request with the existing scan rate limit.

**Tech Stack:** React, TanStack Query, `@farmer/ui`, Zod, Express settings API.

## Global Constraints

- **No version bump/tag:** changelog entry `1.0.1.2 (retroactive)`; `VERSION`/`APP_VERSION` stay `1.0.3.0`.
- **Core setting:** `voucherMaxUploadItems`, integer `1..100`, default `25`, key `voucher_max_upload_items`; no migration.
- **Client-only batch cap:** the server keeps one scan per request and the 120/min rate limit; the setting controls selection/queue size only.
- **Settings UX:** compact sidebar (≈168px) on wide screens inside the existing 720px shell; phones use a 4-option segmented control; per-section Save (General, Vouchers); Modules/System read-only.
- **Responsive/accessibility:** 390px no horizontal scroll, 44px controls, visible labels, keyboard/focus behavior, existing `data-testid`/accessible names where practical.
- **D-011 adapter:** host npm tests against `farmer_test`; exact Compose checks remain a recorded concern.
- **Commits** end `[P14-Txx]`; version docs only in the final task.

## Review Focus

1. Invalid upload counts (0, 101, non-integer) are rejected and never reach Capture.
2. Capture respects the configured cap, including truncation copy and the 1-item single-scan flow; settings load failure falls back to 25.
3. General and Vouchers saves patch only their own fields and do not lose unsaved values in the other panel.
4. Settings navigation works with keyboard/screen readers and does not overflow at 390px.
5. Read-only Modules/System panels never render fake server/AI status; logout remains available only when PIN is required.

---

### Task 1: Core voucher upload-count setting

**Files**
- Modify: `packages/core/src/settings.ts`
- Modify: `packages/core/test/services.test.ts`, `packages/core/test/http.test.ts`
- Modify: `apps/web/src/api/types.ts`

**Interfaces**
- Produces: `CoreSettings.voucherMaxUploadItems: number`; PATCH accepts integer 1–100 only.

**Requirements**
1. Default `25`; persisted key `voucher_max_upload_items` in `core.settings`.
2. `getAll` returns stored number or default; malformed stored values fall back to default.
3. PATCH validation rejects `0`, `101`, and non-integers; other fields keep existing behavior.
4. Tests: default, update to `100`, persisted read, invalid values 400, web type updated.

**Verification**
- `npm test -- packages/core/test/services.test.ts packages/core/test/http.test.ts`
- `npm run typecheck`, `npm run lint`

---

### Task 2: ERP-style Application Settings page

**Files**
- Modify: `packages/ui/src/components.tsx`, `packages/ui/test/components.test.tsx`
- Modify: `apps/web/src/features/settings/SettingsPage.tsx`,
  `apps/web/src/features/settings/SettingsPage.test.tsx`
- Modify: `apps/web/src/features/vouchers/api.ts` only if a settings type helper is needed

**Interfaces**
- Produces: `SettingRow({ label, description?, htmlFor?, control, stacked? })` in `@farmer/ui`.
- Settings sections: `general | vouchers | modules | system`, reflected in `?section=` (default `general`).

**Requirements**
1. Header “Application Settings” with a short description. Wide layout: 168px section rail + content panel; narrow (`max-width: 720px`): 4-option `SegmentedControl`.
2. General panel: timezone, currency, rounding tolerance, search switch; its own Save settings button, mutation and error banner.
3. Vouchers panel: module name/version, `Max receipts per upload` numeric field 1–100 with helper copy, its own Save button; PATCH only `{ voucherMaxUploadItems }`.
4. Modules panel: read-only rows from `/v1/modules` (name, version, enabled status chip); loading/error states.
5. System panel: app version (`APP_VERSION`), auth mode from `/v1/auth/me` (`PIN required` / `LAN trust`), enabled module count; logout only when PIN is required.
6. Dense rows use hairline separators and label/description left, control right; stacked on phones for long inputs. Keep loading skeleton and page error/retry.
7. Tests: default General; navigate each section; save General and Vouchers separately; modules/system content; auth logout only with PIN.

**Verification**
- `npm test -w @farmer/ui`
- `npm test -w @farmer/web -- src/features/settings/SettingsPage.test.tsx`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 3: Dynamic capture batch limit

**Files**
- Modify: `apps/web/src/features/vouchers/bulkConfig.ts`, `ScanQueue.tsx`,
  `apps/web/src/features/vouchers/CapturePage.tsx`
- Modify tests: `apps/web/src/features/vouchers/CapturePage.test.tsx`,
  `apps/web/src/features/vouchers/bulkQueue.test.ts`

**Interfaces**
- Produces: `DEFAULT_BULK_MAX_ITEMS = 25`; `ScanQueue` prop `maxItems?: number`.
- Capture loads settings (`getSettings`) and passes `maxItems = settings.voucherMaxUploadItems ?? DEFAULT_BULK_MAX_ITEMS`.

**Requirements**
1. Replace `BULK_MAX_ITEMS` usage in `ScanQueue` with the prop (default 25) for selection truncation, labels, queue header, notices and process limits.
2. Copy stays dynamic: `up to N per batch`, `Receipts (X of N)`, `N over the limit`.
3. Keep single-receipt flow and offline/pause/retry behavior unchanged.
4. Tests: default 25; configured 3 truncates 4th and reports; configured 100 accepts large selection; settings error falls back to 25.
5. `bulkQueue` tests keep the default constant or use explicit max arguments.

**Verification**
- `npm test -w @farmer/web -- src/features/vouchers/CapturePage.test.tsx src/features/vouchers/bulkQueue.test.ts`
- `npm run typecheck`, `npm run lint`, `npm run build -w @farmer/web`

---

### Task 4: Docs, verification and settings screenshots

**Files**
- `CHANGELOG.md`, `docs/execution/context-map.md`, `docs/execution/decisions.md`,
  `docs/execution/journal/erp-settings-upload.md`
- `docs/execution/tasks/P14-T04.report.md`
- Evidence under `docs/execution/journal/` (screenshot paths/commands, not binaries if large)

**Requirements**
1. Changelog `## [1.0.1.2] — 2026-12-27 (retroactive)` describing the 1–100 upload cap and ERP settings page.
2. Record D-064 and context-map line; `VERSION` unchanged; no tag.
3. Full gates: root, ui, web tests; typecheck/lint; api/web builds.
4. Verify settings at 390×844 and 1280×720 via screenshots/trace: no overflow, nav usable, Vouchers Save works, Capture shows configured limit.
5. Journal: verification counts, screenshots, concerns, next (P15).

**Verification**
- `npm test`; `npm test -w @farmer/ui`; `npm test -w @farmer/web`
- `npm run typecheck`; `npm run lint`; `npm run build -w @farmer/api`; `npm run build -w @farmer/web`
- Browser screenshots 390/1280

---

## Plan 14 Acceptance Checklist

- [ ] Owner can set 1–100 max receipts; invalid values rejected; default 25.
- [ ] Settings uses the compact ERP sidebar/segmented layout with General/Vouchers/Modules/System and per-section saves.
- [ ] Capture selection, labels and truncation honor the setting; settings failure falls back to 25.
- [ ] 390px layout has no overflow; Modules/System are truthful read-only info.
- [ ] Changelog `1.0.1.2` recorded; VERSION/tag unchanged; tests/builds green.
