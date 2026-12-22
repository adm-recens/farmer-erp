# Plan 4 — Frontend PWA (Mobile-First)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the complete phone-browser workflow: PWA shell, PIN auth gate, dashboard, scan/manual capture, review/edit with warnings, voucher list/detail, settings — responsive 360–430 px, module-driven navigation.

**Architecture:** Vite + React 18 + TypeScript in `apps/web`; reusable design tokens/components in `packages/ui`; typed API client wrapping kernel error envelope; TanStack Query for server state; react-hook-form + zod resolvers using contracts from `@farmer/module-vouchers/frontend` re-exporting `../contracts.ts`. Module registry from backend `/api/v1/modules` builds nav/widgets; static frontend registry maps module ids to components.

**Tech Stack additions (apps/web):** `react-router-dom@^6`, `@tanstack/react-query@^5`, `react-hook-form@^7`, `@hookform/resolvers@^3`, `zod@^3`, `@farmer/shared`, `@farmer/ui`, `@farmer/module-vouchers/frontend`; dev: `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`.

## Global Constraints

- All Plan 1–3 constraints apply. No host Node; run dev via compose dev stack, builds/tests in test container.
- Every query has loading/error/empty states; every mutation prevents double-submit and maps `error.code` to human message; warnings amber, never block unless blocking error.
- API responses/errors follow §7 envelope; decimals remain strings; display formatted INR and DD/MM/YYYY; date inputs use native `<input type="date">` with ISO values.
- PWA service worker caches static shell only; never API responses.
- Spec normative: §8, §7.
- R-03 packetization gate (before P4 execution): expand these behavioral tasks into concrete file-level component/test packets (exact props/state/test cases) and split oversized tasks; validate interfaces against completed P2/P3 journals/context-map before dispatch. R-01 lookup endpoints are consumed by list filters.

---

### Task 1: `packages/ui` design tokens + components

**Files:**
- Create: `packages/ui/package.json`, `tsconfig.json`, `src/index.ts`, `src/tokens.css`, `src/components.tsx`
- Test: `packages/ui/test/components.test.tsx`

- [ ] **Step 1: Package + tokens + components**

`package.json` name `@farmer/ui`, deps `@farmer/shared`, `react`, `react-dom`, devDeps types; scripts `typecheck`, `test`: `vitest run --config vitest.config.ts` (jsdom environment).
Implement components (full TSX in implementation):
- `AppBar({title, action?})`
- `BottomNav({items})` items `{label,to,icon}` with NavLink active style
- `Button({variant:'primary'|'secondary'|'danger', loading?, ...})`
- `Field({label, error?, children})`
- `NumericInput` (`inputMode="decimal"`, pattern hint, controlled value string)
- `Sheet({open, title, onClose, children})`
- `Banner({tone:'warning'|'error'|'info', children})`
- `Skeleton`, `EmptyState({title, action?})`, `ToastProvider/useToast` (simple stack, auto-dismiss 3.5s)
- `ConfirmDialog({open,title,message,confirmLabel,onConfirm,onCancel,loading})`
- `ImagePreview({src, alt})` expandable full-screen overlay with close.
Tokens `tokens.css`: CSS variables `--color-bg:#f6f7f5; --color-surface:#fff; --color-primary:#156b3a; --color-warning:#9a6700; --color-danger:#b42318; --radius:12px; spacing; tabular nums`; safe-area padding.

Test: render Button loading disables, Banner tone role=status, Toast shows after call. Run compose test for `packages/ui/test/components.test.tsx` after updating root vitest include? Add `packages/ui/vitest.config.ts` jsdom + script; CI command runs `npm test -w @farmer/ui`. Update root package `test` unaffected.

Commit: `git add packages/ui && git commit -m "feat(ui): mobile-first design system components"`

---

### Task 2: Web deps, API client, shell, PWA, module registry

**Files:**
- Modify: `apps/web/package.json`, `apps/web/tsconfig.json`, `vitest.config.ts` (add `@farmer/ui` alias already present)
- Create: `apps/web/src/api/client.ts`, `apps/web/src/api/errors.ts`, `apps/web/src/app/queryClient.ts`, `apps/web/src/app/AppShell.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/app/moduleRegistry.tsx`
- Create: `apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`, `apps/web/public/icon.svg`
- Modify: `apps/web/index.html` (manifest link, theme-color, apple favicon)
- Create: `apps/web/vitest.config.ts`

API client contract:
```ts
export class ApiError extends Error { constructor(public code: string, message: string, public status: number, public details?: unknown, public requestId?: string) { super(message); } }
export async function apiRequest<T>(path: string, init?: RequestInit & { body?: unknown; headers?: Record<string, string> }): Promise<T>
```
- `fetch('/api' + path)`; JSON headers; attaches nothing extra (cookie auth automatic); parses envelope; if `!res.ok` or `body.error` throws ApiError with code/status/requestId; returns `body.data` and optional `meta` via separate `apiRequestWithMeta`. Attach `Idempotency-Key: crypto.randomUUID()` for POST mutations when caller requests.

Error message map:
```ts
export function userMessage(err: unknown): string
```
maps `DUPLICATE_VOUCHER → "This voucher already exists."`, `DUPLICATE_IMAGE → "This photo is already attached to a voucher."`, `AI_DISABLED → "AI is disabled. Enter manually."`, `AI_UNAVAILABLE/AI_RATE_LIMITED → "AI temporarily unavailable. Retry or enter manually."`, `NOT_A_VOUCHER → "Photo does not look like a voucher."`, `UNAUTHORIZED → "Please sign in with PIN."`, `VALIDATION_ERROR → "Please fix highlighted fields."`, else message + requestId suffix.

Module registry:
```ts
// moduleRegistry.tsx
import { vouchersFrontend } from '@farmer/module-vouchers/frontend';
export const frontendModules = { vouchers: vouchersFrontend }; // id -> FrontendModule
```
`FrontendModule` interface exported by `@farmer/module-vouchers/frontend`/or shared: `{ id, routes: {path, element, title}[], navItem?, dashboardWidgets?: {id,title,element,order}[], settingsSection? }`.
App boot: React Query `useQuery(['modules'], () => apiRequest('/v1/modules'))`; build `routes = [...frontendModules[enabled.id].routes]` and nav items filtered by enabled ids; fallback loading/error screen.

PWA:
- `manifest.webmanifest`: name Farmer App, short_name Farmer, start_url `/`, display `standalone`, background/theme `#156b3a`, icons `icon.svg` maskable any.
- `sw.js`: install precache `['/','/manifest.webmanifest','/icon.svg']`; fetch handler only for same-origin GET non-`/api/` (cache-first static assets, network fallback); never cache `/api/` or `/uploads/`.
- main registers service worker if `'serviceWorker' in navigator` and prod build.
- `index.html` links manifest/theme-color.

Tests: API client error envelope mapping with mocked fetch; module registry filtered nav. Run `npm run test -w @farmer/web` (needs scripts test + devDeps added) → PASS; build passes.

Commit: `git add apps/web && git commit -m "feat(web): api client, module shell, PWA manifest"`

---

### Task 3: Auth gate, layout, connectivity state

**Files:**
- Create: `apps/web/src/app/AuthGate.tsx`, `apps/web/src/app/Layout.tsx`, `apps/web/src/hooks/useAuth.ts`, `apps/web/src/hooks/useOnline.ts`
- Test: `apps/web/src/app/AuthGate.test.tsx`

Behavior:
- `useAuth`: query `/v1/auth/me`; mutation `POST /v1/auth/pin` with `{pin}` sets authenticated true and invalidates; logout `POST /v1/auth/logout`.
- `AuthGate`: while loading → full-screen spinner; if `pinRequired && !authenticated` → PIN entry form (numeric password input, submit, error on 401 "Incorrect PIN"); else children. Global QueryClient `onError`: if ApiError UNAUTHORIZED → invalidate auth query (forces gate). 
- `useOnline`: `navigator.onLine`; listeners online/offline; render `Banner tone="error"` "No connection — actions disabled" when offline; disable submit buttons via prop from hooks/forms reading online state.
- `Layout`: AppBar title (per route), offline banner, `<Outlet/>`, BottomNav built from enabled modules navItems plus Dashboard (`/`) always first and Settings last; content max-width 720px centered, safe-area padding; ToastProvider wrapping.

Test: mocked `fetch` `/auth/me` returns `{authenticated:false,pinRequired:true}`, enter 1234 submit → `/auth/pin` called, children visible. Run web tests / typecheck.

Commit: `git add apps/web/src && git commit -m "feat(web): PIN auth gate, layout, offline indicator"`

---

### Task 4: Dashboard

**Files:**
- Create: `apps/web/src/features/dashboard/DashboardPage.tsx`
- Test: `apps/web/src/features/dashboard/DashboardPage.test.tsx`

Behavior:
- Range selector: buttons Today / This month / Custom with two native date inputs (from/to); defaults this month computed in local time; values ISO.
- Query `/v1/vouchers/summary?from=&to=`; KPI cards: Vouchers, Total qty, Gross, Deductions, Grand total; amber notice with draft count link to `/vouchers?status=draft` (fetch list status=draft limit=1 for total, or summary without includeDrafts only confirmed; separate query list `?status=draft&limit=1`).
- Deductions breakdown list (label or "Unlabeled"; formatted INR); daily/monthly compact tables (or bars).
- States: skeleton, error retry button, empty CTA "Scan voucher" → `/capture`.
- Formatting helpers in `apps/web/src/lib/format.ts`: `formatInr(value:string)` using `Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})` on Number(value) for display only; `formatDisplayDate(iso)` → DD/MM/YYYY.

Test: mocked fetch summary → renders totals; offline banner hides? Not here. Run web tests.

Commit: `git add apps/web/src && git commit -m "feat(web): dashboard summary page"`

---

### Task 5: Capture + Review/Edit + Manual entry

**Files:**
- Create: `apps/web/src/features/vouchers/CapturePage.tsx`, `VoucherForm.tsx`, `VoucherFormFields.tsx`, `VoucherWarnings.tsx`, `image.ts` (client compress), `api.ts`
- Test: `apps/web/src/features/vouchers/VoucherForm.test.tsx`, `CapturePage.test.tsx`

Details:
- `image.ts`: `prepareImage(file: File): Promise<{blob: Blob; previewUrl: string}>` — decode via `createImageBitmap`/`Image`, downscale longest edge to 2048 using canvas, export JPEG `0.85`; if decode fails throw user-facing error.
- `CapturePage`:
  - Mode toggle `Scan with AI` / `Manual entry`.
  - Scan: file input `accept="image/*" capture="environment"` + gallery button (second input without capture); preview; button "Upload & Extract" disabled offline/pending; POST multipart `/v1/vouchers/scan` with `Idempotency-Key`; on 201 navigate `/vouchers/${data.id}/edit?created=1`; on error show error card with `userMessage`, Retry button, and "Enter manually with this photo" button → uploads photo via `POST /v1/images` then opens manual form with `imageId` pre-attached (if upload fails continue without photo); on `AI_DISABLED` default shows manual form enabled.
  - Manual: renders `VoucherForm` with default empty header/one blank item row/empty deductions/grandTotal '' and optional uploaded imageId; submit POST `/v1/vouchers` idempotent then navigate edit or directly offer Confirm.
- `VoucherForm` (used create/edit):
  - Props: `initial?: VoucherDetail`, `onSubmit(payload: VoucherUpdateInput)`, `submitLabel`, `submitting`, `online`.
  - react-hook-form + zodResolver using `voucherUpdateInputSchema` variant allowing empty items during editing? Use shared schema exported from module frontend; UI requires at least one item row to confirm but allows saving draft with 1+; simplest always keep at least one row and block empty create.
  - Header fields: agentName, agentAddress, agentPhone, voucherNo, voucherDate (native date input), supplierName, notes.
  - Items table rows: NumericInput qty, NumericInput price, read-only computed amount (`qty*price` preview using decimal helper from shared), add/remove row (min 1).
  - Deductions rows: label text (placeholder "Unlabeled deduction"), optional ratePercent, NumericInput amount, add/remove.
  - Grand total NumericInput; live summary panel showing gross/deduction sum/computed net/delta using shared money helpers and tolerance from `/v1/settings`; delta highlighted when beyond tolerance.
  - Warnings: `VoucherWarnings` amber list with fields; warnings recomputed client-side preview plus server warnings after save.
  - Image preview beside/below form if voucher has image (URL from detail; manual imageId preview via uploaded image URL or local blob).
  - Buttons: "Save draft" (PATCH or POST create if new; for edit always PATCH) and "Confirm & Save" (save then POST confirm); both idempotent keys; on 409 DUPLICATE_VOUCHER show inline error with existingVoucherId link; unsaved-changes guard (`beforeunload` + prompt on nav if dirty).
  - Online false disables submit buttons and shows offline banner.
- Tests: form add/remove rows recompute; warnings displayed; submit disabled offline/pending; capture page mocked scan success navigates; scan failure shows manual fallback button.

Commit: `git add apps/web/src && git commit -m "feat(web): capture flow, review/edit form, manual entry"`

---

### Task 6: Voucher list, detail, settings + module frontend manifest

**Files:**
- Create: `apps/web/src/features/vouchers/VoucherListPage.tsx`, `VoucherDetailPage.tsx`, `apps/web/src/features/settings/SettingsPage.tsx`, `apps/web/src/features/vouchers/api.ts` (list/detail/update/confirm/delete/summary/scan/agents/suppliers functions typed)
- Create: `modules/vouchers/frontend/index.tsx`
- Test: `apps/web/src/features/vouchers/VoucherListPage.test.tsx`, `VoucherDetailPage.test.tsx`

- List page: reads `status` from query params (tabs All/Drafts/Confirmed update URL), search input debounced 300ms, filter Sheet: date from/to, agent select (options from `GET /v1/vouchers/agents`), supplier select (options from `GET /v1/vouchers/suppliers`) per R-01; pass `agentId`/`supplierId` to the list query; clear-filters action. Paginator "Load more" appends pages; card fields date DD/MM, voucherNo, supplier/agent, grandTotal, status badge (list DTO lacks warnings; show draft/confirmed badge only). Tap → detail.
- Detail: query detail; show header, items table, deductions, totals card with computed vs printed and delta, warnings banner, image thumbnail opening `ImagePreview`, buttons Edit → `/vouchers/:id/edit`, Delete → ConfirmDialog → DELETE → toast + navigate list; status badge; timestamps.
- Settings: GET `/v1/settings`; editable timezone (text/select common zones), currency, roundingTolerancePaise numeric; PATCH on submit with toast; show app info (modules from query, AI mode not exposed? show "AI provider configured server-side"); logout button if PIN required.
- Module frontend manifest `modules/vouchers/frontend/index.tsx`:
```tsx
import type { FrontendModule } from '../../contracts?'; // define FrontendModule in packages/shared ui types or local export
export const vouchersFrontend: FrontendModule = {
  id: 'vouchers',
  routes: [
    { path: '/vouchers', element: <VoucherListPage />, title: 'Vouchers' },
    { path: '/vouchers/:id', element: <VoucherDetailPage />, title: 'Voucher' },
    { path: '/vouchers/:id/edit', element: <VoucherEditPage />, title: 'Edit voucher' },
  ],
  navItem: { label: 'Vouchers', icon: 'receipt', to: '/vouchers', order: 20 },
  dashboardWidgets: [{ id: 'voucher-summary', title: 'Voucher summary', element: <DashboardPage />, order: 10 }],
};
```
Define `FrontendModule` type in `packages/shared/src/frontend.ts` exported from shared (no React dependency: `element: unknown`/generic? Better define interface in `@farmer/ui` or apps/web; module frontend imports from `@farmer/ui` type). Add `FrontendModule` to `packages/ui/src/types.ts` importing `ReactNode`; export from ui index.
- App router: `/` → DashboardPage from frontendModules.vouchers dashboard widget; `/capture` → CapturePage; `/vouchers/:id/edit` handled module; `/settings` → SettingsPage; wildcard NotFound. Wrap routes in AuthGate + Layout; beforeLoad? Protected because AuthGate wraps all.

Tests: list renders cards + tabs filter + agent/supplier selects from lookup endpoints applied to query; detail shows image/totals/delete confirm; settings save PATCH. Run `npm run test -w @farmer/web`, typecheck, build → PASS.

Commit: `git add apps/web modules/vouchers/frontend packages/ui packages/shared && git commit -m "feat(web): list, detail, settings and vouchers frontend module"`

---

### Task 7: End-to-end compile verification

Run:
1. `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run test -w @farmer/web --if-present && npm run build -w @farmer/api && npm run build -w @farmer/web"`
Expected: green, `apps/web/dist` produced.
2. Manual dev smoke (documented in README; performed by human on a Docker host): `docker compose -f docker-compose.yml -f docker-compose.dev.yml up`, open `http://localhost:5173`, verify dashboard/capture/manual/list/detail.

Commit if fixes: `git add -A && git commit -m "chore(web): fix build/typecheck issues"`.

---

## Plan 4 Acceptance Checklist

- [ ] All screens reachable on 390×844 viewport; bottom nav built from enabled modules.
- [ ] Scan flow success, AI disabled, AI failure manual-with-photo all handled.
- [ ] Review form recomputes totals live, shows warnings, saves draft, confirms; duplicate errors inline.
- [ ] List tabs/search/date filter + agent/supplier lookups (R-01)/load more; detail viewer/delete/edit.
- [ ] Settings read/update via PATCH.
- [ ] PWA manifest + static service worker; API never cached; offline banner disables actions.
- [ ] Frontend tests + typecheck + build green via compose.
