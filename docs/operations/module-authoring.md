# Module Authoring Guide

The kernel is a modular monolith. A module owns one Postgres schema and its backend
routers, migrations, and frontend metadata. Modules never import other modules; they
integrate only through the kernel context (`ctx`) and outbox events.

## 1. Folder contract

```text
modules/<id>/
  package.json           # name @farmer/module-<id>; exports ./backend, ./frontend
  contracts.ts           # zod schemas + TS types (backend + shared DTOs)
  migrations/
    m_<id>_0001_*.sql    # lexicographic, one schema per module; never edit applied files
    m_<id>_0002_*.sql
  backend/
    index.ts             # create<Id>Module(opts?) -> ModuleManifest
    routes.ts            # create<Id>Router(ctx, service, ...)
    service.ts           # business logic (only talks to its schema + kernel services)
    repository.ts        # SQL for this module's schema
  frontend/
    index.tsx            # <id>Frontend: FrontendModule (routes, nav, widgets)
  test/                  # vitest: domain, service/API integration, fixtures
```

Module ids/prefixes must be unique. Migrations go in `modules/<id>/migrations/` and are
applied by the kernel runner with a checksum guard (editing an applied file fails boot).

## 2. Manifest

`create<Id>Module(opts?)` returns a `ModuleManifest`:

- `id`, `name`, `version` (semver), `kernelVersion` (kernel API range), `dependsOn` (module ids).
- `routers`: mount prefix(es) and router factory; prefixes must be non-empty and unique.
- `migrations`: module id used by the runner.
- `events`: event names this module emits/handles.
- `ui`: frontend metadata (routes, nav, widgets) surfaced by `GET /api/v1/modules`.

The kernel validates semver, dependencies, duplicate ids/prefixes, and `module_state`
(DB disable). Disabling a module hides its routes/nav but preserves its data.

## 3. Register

Backend — `apps/api/src/moduleRegistry.ts`:

```ts
import { createVouchersModule } from '@farmer/module-vouchers/backend';
export const moduleManifests: ModuleManifest[] = [createVouchersModule()];
```

Frontend — `apps/web/src/app/moduleRegistry.tsx`:

```tsx
import { vouchersFrontend } from '@farmer/module-vouchers/frontend';
export const frontendModules: Record<string, FrontendModule> = { vouchers: vouchersFrontend };
```

Enable at runtime with `ENABLED_MODULES=<id>[,<id>]` (and `module_state` in the DB). The
frontend reads `GET /api/v1/modules` and renders only enabled modules' nav/routes; module
routes for disabled modules are unmounted server-side → `404 NOT_FOUND`.

## 4. Integration rules

- Only import `@farmer/shared` and `@farmer/core` (backend) / `@farmer/ui` (frontend).
  **Never import another module** (enforced by package deps + ESLint `no-restricted-imports`).
- Own your schema (`mod_<id>`); never read another module's tables.
- Emit integration events through the transactional outbox; other modules handle them
  idempotently by `moduleId:handlerId`. v1 event names follow `vouchers.voucher.confirmed`,
  `...updated`, `...deleted`.
- Use kernel services from `ctx`: settings, storage, audit, idempotency, events, db.

## 5. Frontend metadata

`FrontendModule` (from `@farmer/ui`) has:

- `routes: { path, element, title }[]` — mounted under the authenticated layout.
- `navItem?: { label, to, icon, order }` — bottom-nav entry from enabled modules.
- `dashboardWidgets?: { id, title, element, order }[]`.
- `settingsSection?: { id, title, element }`.

Keep pages mobile-first (390×844 target) and reuse `@farmer/ui` tokens/components.

## 6. Tests

- Pure domain: unit tests (no DB).
- Service/API: integration tests against the `test-db` profile (`TEST_DATABASE_URL`).
- Frontend: component tests in jsdom (`npm run test -w @farmer/web`).
- Migrations: apply/drop against `farmer_test`; verify tables/constraints.
- Trace behavior to `docs/execution/REQUIREMENTS.md` IDs in packet/review.

## 7. Disable / remove

- Disable: set `ENABLED_MODULES` (or `module_state`); nav/routes disappear, data stays.
- Re-enable: restore the env/state; data reappears.
- v1 has no uninstall migration path; preserve the schema and decide retention explicitly.
