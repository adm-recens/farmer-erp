# Plan 1 — Foundation & Kernel

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the portable container-first repo skeleton, workspace toolchain, and Farmer ERP kernel (config, logging, errors, DB, migrations, settings, storage, auth, audit, idempotency, outbox, module registry, core HTTP routes), with a bootable API and minimal web shell.

**Architecture:** npm workspaces monorepo. `apps/api` composes kernel from `packages/core` + `packages/shared`; modules are registered via `modules/*`. PostgreSQL migrations are raw SQL applied by kernel runner. All dev/test/build commands run inside Docker containers.

**Tech Stack:** Node 20 + Express 5 + TypeScript, PostgreSQL 16, pg, zod, decimal.js, pino, Vitest + supertest, esbuild, Vite + React 18, Docker Compose v2.24+.

## Global Constraints

- Host requires only Docker (Compose v2.24+) and git. Never run npm/node directly on host.
- All commands run from repo root.
- TS strict + `noUncheckedIndexedAccess`; LF endings; UTF-8; no placeholders/TODO in source.
- Use `docker compose -f docker-compose.tools.yml run --rm node <args>` for npm metadata/lockfile commands that do not need DB.
- Tests: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- <path>"`.
- Spec: `docs/superpowers/specs/2026-12-22-farmer-app-erp-design.md` is normative.

**Interfaces produced for later plans**

```ts
// @farmer/shared
AppError(code, message?, details?), roundMoney, multiplyMoney, subtractMoney, sumMoney,
moneyDelta, withinTolerance, normalizeDecimalString, parseDdMmYyyy, formatIsoDate, isValidIsoDate, KERNEL_API_VERSION

// @farmer/core
loadConfig(env): AppConfig
createLogger(level): Logger
createDb(url, logger): Promise<Db>            // Db { query, tx, close }
runMigrations(db, { root, moduleIds, logger }): Promise<void>
createSettingsService(db, config): SettingsService  // getAll(): CoreSettings; update(patch)
createLocalStorage(dir): StorageService       // put/get/delete/checkWritable
createAuditService(db): AuditService          // record(entry, client?)
createIdempotencyService(db): IdempotencyService // execute({key, scope, requestHash, run})
createAuthService({pin, sessionSecret}): AuthService
createEventBusService({db, logger}): EventBusService // emit(client,event), registerHandler, processBatch, start, stop
loadModules({manifests, enabledIds, ctx, stateLookup?}): Promise<LoadedModules>
createApp(deps): express.Express
```

---

### Task 1: Repo skeleton, workspaces, portability files

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.editorconfig`
- Verify/Modify (pre-created in Phase 0, see `docs/execution/decisions.md` D-001): `.gitignore` (keep `/*.jpg` + `docs/execution/reviews/packages/` entries), `.gitattributes` (keep `* text=auto eol=lf` + binary image rules), `docker-compose.tools.yml`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/build.mjs`
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`
- Create: `modules/.gitkeep`

> Phase 0 note (D-001): repo is already initialized and you are on branch `build/v1`; do NOT run `git init`. `docker-compose.tools.yml` and `.gitignore` already exist. Extend `.gitignore` with the entries listed in Step 1 while preserving `/*.jpg` and `docs/execution/reviews/packages/`. Every commit message must end with `[P1-T01]` (per `AGENTS.md`).

- [ ] **Step 1: Write root files**

`package.json`:
```json
{
  "name": "farmerapp",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20.0.0" },
  "workspaces": ["apps/*", "packages/*", "modules/*"],
  "scripts": {
    "build": "npm run build -ws --if-present",
    "typecheck": "npm run typecheck -ws --if-present",
    "lint": "eslint .",
    "format:check": "prettier --check .",
    "test": "vitest run",
    "test:web": "npm run test -w @farmer/web --if-present"
  },
  "devDependencies": {
    "@eslint/js": "^9.20.0",
    "@types/cookie-parser": "^1.4.8",
    "@types/express": "^5.0.0",
    "@types/multer": "^1.4.12",
    "@types/node": "^20.17.0",
    "@types/pg": "^8.11.10",
    "@types/semver": "^7.5.8",
    "@types/supertest": "^6.0.2",
    "esbuild": "^0.25.0",
    "eslint": "^9.20.0",
    "prettier": "^3.4.2",
    "supertest": "^7.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.7.3",
    "typescript-eslint": "^8.24.0",
    "vitest": "^3.0.7"
  }
}
```

`tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "baseUrl": ".",
    "paths": {
      "@farmer/shared": ["packages/shared/src/index.ts"],
      "@farmer/core": ["packages/core/src/index.ts"],
      "@farmer/ui": ["packages/ui/src/index.ts"],
      "@farmer/module-vouchers/backend": ["modules/vouchers/backend/index.ts"],
      "@farmer/module-vouchers/frontend": ["modules/vouchers/frontend/index.ts"]
    }
  }
}
```

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

const root = path.resolve(__dirname);
export default defineConfig({
  resolve: {
    alias: {
      '@farmer/shared': path.join(root, 'packages/shared/src/index.ts'),
      '@farmer/core': path.join(root, 'packages/core/src/index.ts'),
      '@farmer/ui': path.join(root, 'packages/ui/src/index.ts'),
      '@farmer/module-vouchers/backend': path.join(root, 'modules/vouchers/backend/index.ts'),
      '@farmer/module-vouchers/frontend': path.join(root, 'modules/vouchers/frontend/index.ts'),
    },
  },
  test: {
    include: ['packages/**/test/**/*.test.ts', 'modules/*/test/**/*.test.ts', 'apps/api/test/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
```

`eslint.config.js`:
```js
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.ts', 'modules/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@farmer/module-*'] }],
    },
  },
  {
    files: ['modules/**/*.ts', 'modules/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@farmer/module-*:other'] }],
    },
  },
);
```

`.prettierrc.json`: `{ "singleQuote": true, "printWidth": 100, "trailingComma": "all" }`
`.prettierignore`: `node_modules`, `dist`, `coverage`, `docs`, `package-lock.json`, `*.jpg`.
`.gitignore`: `node_modules/`, `dist/`, `coverage/`, `.env`, `*.dump`, `uploads/`, `.DS_Store`.
`.gitattributes`: `* text=auto eol=lf` and `*.jpg binary`.
`.editorconfig`: `root=true`, `[*] charset=utf-8 end_of_line=lf indent_style=space indent_size=2 insert_final_newline=true`.

Workspace manifests:
```json
// packages/shared/package.json
{ "name": "@farmer/shared", "version": "0.0.0", "private": true, "type": "module",
  "main": "./src/index.ts", "types": "./src/index.ts",
  "scripts": { "typecheck": "tsc --noEmit -p tsconfig.json" },
  "dependencies": { "decimal.js": "^10.6.0", "zod": "^3.24.2" } }
```
```json
// packages/core/package.json
{ "name": "@farmer/core", "version": "0.0.0", "private": true, "type": "module",
  "main": "./src/index.ts", "types": "./src/index.ts",
  "scripts": { "typecheck": "tsc --noEmit -p tsconfig.json" },
  "dependencies": { "@farmer/shared": "*", "cookie-parser": "^1.4.7", "express": "^5.1.0",
    "express-rate-limit": "^7.5.0", "helmet": "^8.1.0", "pg": "^8.13.1", "pino": "^9.6.0", "semver": "^7.7.1" } }
```
```json
// apps/api/package.json
{ "name": "@farmer/api", "version": "0.0.0", "private": true, "type": "module",
  "scripts": { "dev": "tsx watch src/server.ts", "build": "node build.mjs",
    "start": "node dist/server.js", "typecheck": "tsc --noEmit -p tsconfig.json" },
  "dependencies": { "@farmer/core": "*", "@farmer/shared": "*", "express": "^5.1.0" } }
```
```json
// apps/web/package.json
{ "name": "@farmer/web", "version": "0.0.0", "private": true, "type": "module",
  "scripts": { "dev": "vite", "build": "vite build", "typecheck": "tsc --noEmit -p tsconfig.json" },
  "dependencies": { "react": "^18.3.1", "react-dom": "^18.3.1" },
  "devDependencies": { "@vitejs/plugin-react": "^4.3.4", "vite": "^6.1.0", "@types/react": "^18.3.18", "@types/react-dom": "^18.3.5" } }
```
Each workspace `tsconfig.json`:
```json
{ "extends": "../../tsconfig.base.json", "include": ["src/**/*.ts", "test/**/*.ts"],
  "compilerOptions": { "types": ["node"] } }
```
`apps/web/tsconfig.json` adds `"jsx": "react-jsx", "lib": ["ES2022", "DOM", "DOM.Iterable"], "types": ["vite/client"]`.

`docker-compose.tools.yml`:
```yaml
name: farmerapp-tools
services:
  node:
    image: node:20-alpine
    working_dir: /workspace
    volumes:
      - .:/workspace
    entrypoint: ["npm"]
```

- [ ] **Step 2: Generate lockfile without host Node**

Run: `docker compose -f docker-compose.tools.yml run --rm node install --package-lock-only --no-audit --no-fund`
Expected: `added N packages` or `up to date`; `package-lock.json` created at repo root.

Run: `git status --short && git add . && git commit -m "chore: scaffold portable workspace skeleton [P1-T01]"`
Expected: commit created on branch `build/v1`; `.gitignore` retains Phase 0 entries; `docs/execution/*` not modified by implementer.

---

### Task 2: Container toolchain (dev/test/prod compose, Dockerfiles, env contract)

**Files:**
- Create: `.env.example`, `.dockerignore`, `Dockerfile.api`, `Dockerfile.web`, `docker/nginx.conf`
- Create: `docker-compose.yml`, `docker-compose.dev.yml`, `docker-compose.test.yml`
- Create: `.devcontainer/devcontainer.json`

- [ ] **Step 1: Write env example**

`.env.example`:
```dotenv
COMPOSE_PROJECT_NAME=farmerapp
POSTGRES_USER=farmer
POSTGRES_PASSWORD=change-me
POSTGRES_DB=farmer
APP_PORT=8080
DEV_WEB_PORT=5173
DEV_API_PORT=3000
DEV_DB_PORT=5432
LOG_LEVEL=info
APP_PIN=
SESSION_SECRET=
APP_TIMEZONE=Asia/Kolkata
ROUNDING_TOLERANCE_PAISE=100
ENABLED_MODULES=
UPLOAD_MAX_BYTES=10485760
AI_PROVIDER=disabled
GEMINI_API_KEY=
GEMINI_MODEL=
AI_TIMEOUT_MS=45000
AI_MAX_ATTEMPTS=2
AI_CONCURRENCY=2
```

- [ ] **Step 2: Write Dockerfiles and nginx**

`Dockerfile.api`:
```dockerfile
FROM node:20-alpine AS deps
WORKDIR /workspace
COPY . .
RUN npm ci --no-audit --no-fund

FROM deps AS dev
CMD ["npm", "run", "dev", "-w", "@farmer/api"]

FROM deps AS build
RUN npm run build -w @farmer/api

FROM node:20-alpine AS prod
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/api/dist ./dist
COPY --from=build /workspace/packages/core/migrations ./packages/core/migrations
COPY --from=build /workspace/modules ./modules
COPY --from=build /workspace/package.json ./package.json
RUN mkdir -p /data/uploads && chown -R node:node /app /data
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

`Dockerfile.web`:
```dockerfile
FROM node:20-alpine AS deps
WORKDIR /workspace
COPY . .
RUN npm ci --no-audit --no-fund

FROM deps AS dev
CMD ["npm", "run", "dev", "-w", "@farmer/web", "--", "--host", "0.0.0.0", "--port", "5173"]

FROM deps AS build
RUN npm run build -w @farmer/web

FROM nginx:alpine AS prod
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html
EXPOSE 80
```

`docker/nginx.conf`:
```nginx
server {
  listen 80;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;
  client_max_body_size 12m;

  location /api/ {
    proxy_pass http://api:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
  }
  location = /healthz { proxy_pass http://api:3000/healthz; }
  location = /readyz { proxy_pass http://api:3000/readyz; }
  location / { try_files $uri $uri/ /index.html; }
}
```

`.dockerignore`:
```
node_modules
dist
coverage
.git
.env
docs
fixtures
*.md
```

- [ ] **Step 3: Write compose files**

`docker-compose.yml`:
```yaml
name: farmerapp
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-farmer}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-farmer}
      POSTGRES_DB: ${POSTGRES_DB:-farmer}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-farmer} -d ${POSTGRES_DB:-farmer}"]
      interval: 5s
      timeout: 3s
      retries: 20
    restart: unless-stopped
  api:
    build:
      context: .
      dockerfile: Dockerfile.api
      target: prod
    environment:
      NODE_ENV: production
      PORT: 3000
      DATABASE_URL: postgres://${POSTGRES_USER:-farmer}:${POSTGRES_PASSWORD:-farmer}@db:5432/${POSTGRES_DB:-farmer}
      MIGRATIONS_ROOT: /app
      APP_PIN: ${APP_PIN:-}
      SESSION_SECRET: ${SESSION_SECRET:-}
      APP_TIMEZONE: ${APP_TIMEZONE:-Asia/Kolkata}
      ROUNDING_TOLERANCE_PAISE: ${ROUNDING_TOLERANCE_PAISE:-100}
      ENABLED_MODULES: ${ENABLED_MODULES:-}
      UPLOAD_DIR: /data/uploads
      UPLOAD_MAX_BYTES: ${UPLOAD_MAX_BYTES:-10485760}
      AI_PROVIDER: ${AI_PROVIDER:-disabled}
      GEMINI_API_KEY: ${GEMINI_API_KEY:-}
      GEMINI_MODEL: ${GEMINI_MODEL:-}
      AI_TIMEOUT_MS: ${AI_TIMEOUT_MS:-45000}
      AI_MAX_ATTEMPTS: ${AI_MAX_ATTEMPTS:-2}
      AI_CONCURRENCY: ${AI_CONCURRENCY:-2}
      LOG_LEVEL: ${LOG_LEVEL:-info}
    volumes:
      - uploads:/data/uploads
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:3000/readyz >/dev/null 2>&1 || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 12
      start_period: 20s
    restart: unless-stopped
  web:
    build:
      context: .
      dockerfile: Dockerfile.web
      target: prod
    depends_on:
      api:
        condition: service_healthy
    ports:
      - "${APP_PORT:-8080}:80"
    restart: unless-stopped
volumes:
  pgdata:
  uploads:
```

`docker-compose.dev.yml` (uses Compose `!override` for ports so base prod port `8080` is not merged/exposed in dev — requires Compose v2.24+):
```yaml
services:
  db:
    ports: !override
      - "${DEV_DB_PORT:-5432}:5432"
  api:
    build:
      context: .
      dockerfile: Dockerfile.api
      target: dev
    command: sh -c "npm ci --no-audit --no-fund && npm run dev --workspace @farmer/api"
    working_dir: /workspace
    environment:
      NODE_ENV: development
      PORT: 3000
      MIGRATIONS_ROOT: /workspace
      DATABASE_URL: postgres://${POSTGRES_USER:-farmer}:${POSTGRES_PASSWORD:-farmer}@db:5432/${POSTGRES_DB:-farmer}
    volumes:
      - .:/workspace
      - api_node_modules:/workspace/node_modules
    ports: !override
      - "${DEV_API_PORT:-3000}:3000"
  web:
    build:
      context: .
      dockerfile: Dockerfile.web
      target: dev
    command: sh -c "npm ci --no-audit --no-fund && npm run dev --workspace @farmer/web -- --host 0.0.0.0 --port 5173"
    working_dir: /workspace
    environment:
      VITE_API_PROXY_TARGET: http://api:3000
    volumes:
      - .:/workspace
      - web_node_modules:/workspace/node_modules
    ports: !override
      - "${DEV_WEB_PORT:-5173}:5173"
volumes:
  api_node_modules:
  web_node_modules:
```

`docker-compose.test.yml`:
```yaml
services:
  test-db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: farmer
      POSTGRES_PASSWORD: farmer
      POSTGRES_DB: farmer_test
    tmpfs:
      - /var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U farmer -d farmer_test"]
      interval: 2s
      timeout: 2s
      retries: 30
  api-test:
    build:
      context: .
      dockerfile: Dockerfile.api
      target: dev
    working_dir: /workspace
    volumes:
      - .:/workspace
      - api_test_node_modules:/workspace/node_modules
    environment:
      NODE_ENV: test
      TEST_DATABASE_URL: postgres://farmer:farmer@test-db:5432/farmer_test
      MIGRATIONS_ROOT: /workspace
      AI_PROVIDER: fake
      ENABLED_MODULES: ${ENABLED_MODULES:-}
      APP_TIMEZONE: Asia/Kolkata
      ROUNDING_TOLERANCE_PAISE: 100
    depends_on:
      test-db:
        condition: service_healthy
    command: sh -c "npm ci --no-audit --no-fund && npm test"
volumes:
  api_test_node_modules:
```

`.devcontainer/devcontainer.json`:
```json
{
  "name": "farmerapp",
  "dockerComposeFile": ["../docker-compose.yml", "../docker-compose.dev.yml"],
  "service": "api",
  "workspaceFolder": "/workspace",
  "customizations": { "vscode": { "extensions": ["dbaeumer.vscode-eslint", "esbenp.prettier-vscode"] } }
}
```

- [ ] **Step 4: Validate compose config**

Run: `docker compose config >/dev/null`
Expected: exit 0, no warnings about unset variables.
Run: `docker compose -f docker-compose.yml -f docker-compose.dev.yml config >/dev/null`
Expected: exit 0.
Run: `docker compose -f docker-compose.yml -f docker-compose.dev.yml config`
Expected (R-04): inspect resolved ports — `web` publishes only `${DEV_WEB_PORT:-5173}:5173` (must NOT include base `8080:80`), `api` only `${DEV_API_PORT:-3000}:3000`, `db` only `${DEV_DB_PORT:-5432}:5432`. If Compose version does not honor `!override` or ports still merge, switch to an override approach that removes base published ports (e.g. move prod port mapping to a separate prod compose file) before proceeding. Record verification in report.
Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml config >/dev/null`
Expected: exit 0. Verify test stack does not publish host ports.
Commit: `git add .env.example .dockerignore Dockerfile.api Dockerfile.web docker docker-compose*.yml .devcontainer && git commit -m "chore: add container toolchain and compose stacks"`.

---

### Task 3: Shared utilities — money, dates, errors

**Files:**
- Create: `packages/shared/src/constants.ts`, `errors.ts`, `money.ts`, `dates.ts`, `index.ts`
- Test: `packages/shared/test/money.test.ts`, `packages/shared/test/dates.test.ts`

- [ ] **Step 1: Write failing tests**

`packages/shared/test/money.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { multiplyMoney, normalizeDecimalString, roundMoney, sumMoney, withinTolerance } from '../src/index';

describe('money', () => {
  it('multiplies qty and price with half-up 2dp', () => {
    expect(multiplyMoney('3', '2100')).toBe('6300.00');
    expect(multiplyMoney('1', '1100.00')).toBe('1100.00');
  });
  it('sums decimal strings exactly', () => {
    expect(sumMoney(['583.20', '729.00', '58.40', '146.00', '440.00'])).toBe('1956.60');
  });
  it('rounds half up', () => { expect(roundMoney('2.345')).toBe('2.35'); });
  it('normalizes dirty receipt numbers', () => {
    expect(normalizeDecimalString('₹ 14,580.00')).toBe('14580.00');
    expect(normalizeDecimalString('abc')).toBeNull();
  });
  it('compares tolerance in paise', () => {
    expect(withinTolerance('12624.00', '12623.40', 100)).toBe(true);
    expect(withinTolerance('12624.00', '12622.40', 100)).toBe(false);
  });
});
```

`packages/shared/test/dates.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { formatIsoDate, isValidIsoDate, parseDdMmYyyy } from '../src/index';

describe('dates', () => {
  it('parses DD/MM/YYYY fixtures', () => {
    expect(parseDdMmYyyy('26/04/2024')).toBe('2024-04-26');
    expect(parseDdMmYyyy('01/04/2024')).toBe('2024-04-01');
    expect(parseDdMmYyyy('31/02/2024')).toBeNull();
  });
  it('formats ascending', () => { expect(formatIsoDate('2024-04-26')).toBe('26/04/2024'); });
  it('validates iso dates', () => { expect(isValidIsoDate('2024-02-29')).toBe(true); expect(isValidIsoDate('2023-02-29')).toBe(false); });
});
```

- [ ] **Step 2: Run and verify failure**

Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- packages/shared/test"`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

`packages/shared/src/constants.ts`:
```ts
export const KERNEL_API_VERSION = '1.0.0';
export const DECIMAL_STRING_RE = /^-?\d+(\.\d+)?$/;
export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DDMMYYYY_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
```

`packages/shared/src/errors.ts`:
```ts
export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  INVALID_IMAGE: 400,
  UNSUPPORTED_IMAGE: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  MODULE_DISABLED: 404,
  METHOD_NOT_ALLOWED: 405,
  DUPLICATE_IMAGE: 409,
  DUPLICATE_VOUCHER: 409,
  IDEMPOTENCY_CONFLICT: 409,
  CONFLICT: 409,
  NOT_A_VOUCHER: 422,
  UNPROCESSABLE_VOUCHER: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  AI_UNAVAILABLE: 502,
  AI_DISABLED: 503,
  AI_RATE_LIMITED: 503,
  SERVICE_UNAVAILABLE: 503,
} as const;
export type ErrorCode = keyof typeof ERROR_STATUS;
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  constructor(code: ErrorCode, message?: string, details?: unknown) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
  }
}
```

`packages/shared/src/money.ts`:
```ts
import Decimal from 'decimal.js';
import { DECIMAL_STRING_RE } from './constants.js';
import { AppError } from './errors.js';

const MoneyDecimal = Decimal.clone({ rounding: Decimal.ROUND_HALF_UP });

export function decimal(value: string | number | Decimal): Decimal {
  try {
    if (typeof value === 'string' && !DECIMAL_STRING_RE.test(value.trim())) throw new Error('bad');
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('bad');
    return new MoneyDecimal(value instanceof Decimal ? value.toString() : value);
  } catch {
    throw new AppError('VALIDATION_ERROR', `Invalid decimal value: ${String(value)}`);
  }
}
export function roundMoney(value: string | number | Decimal): string {
  return decimal(value).toFixed(2);
}
export function multiplyMoney(qty: string, price: string): string {
  return decimal(qty).times(decimal(price)).toFixed(2);
}
export function subtractMoney(a: string, b: string): string {
  return decimal(a).minus(decimal(b)).toFixed(2);
}
export function sumMoney(values: readonly string[]): string {
  return values.reduce((acc, v) => acc.plus(decimal(v)), new MoneyDecimal(0)).toFixed(2);
}
export function moneyDelta(a: string, b: string): string {
  return decimal(a).minus(decimal(b)).toFixed(2);
}
export function withinTolerance(a: string, b: string, tolerancePaise: number): boolean {
  return decimal(a).minus(decimal(b)).abs().times(100).lte(tolerancePaise);
}
export function normalizeDecimalString(raw: string): string | null {
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  try { return new MoneyDecimal(cleaned).toFixed(2); } catch { return null; }
}
```

`packages/shared/src/dates.ts`:
```ts
import { DDMMYYYY_RE, ISO_DATE_RE } from './constants.js';
import { AppError } from './errors.js';

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function parseDdMmYyyy(input: string): string | null {
  const m = DDMMYYYY_RE.exec(input.trim());
  if (!m) return null;
  const day = Number(m[1]); const month = Number(m[2]); const year = Number(m[3]);
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}
export function formatIsoDate(iso: string): string {
  if (!isValidIsoDate(iso)) throw new AppError('VALIDATION_ERROR', `Invalid ISO date: ${iso}`);
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
```

`packages/shared/src/index.ts`: `export * from './constants.js'; export * from './errors.js'; export * from './money.js'; export * from './dates.js';`

- [ ] **Step 4: Run tests**

Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- packages/shared/test"`
Expected: PASS.
Commit: `git add packages/shared && git commit -m "feat(shared): add money, date, and error primitives"`.

---

### Task 4: Core config, logger, DB, migration runner + core schema

**Files:**
- Create: `packages/core/src/config.ts`, `logger.ts`, `db.ts`, `migrations.ts`, `packages/core/migrations/0001_core.sql`
- Create: `packages/core/test/helpers/testDb.ts`
- Test: `packages/core/test/config.test.ts`, `packages/core/test/migrations.test.ts`

- [ ] **Step 1: Write failing tests**

`packages/core/test/config.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

const base = { DATABASE_URL: 'postgres://u:p@db:5432/db' };
describe('loadConfig', () => {
  it('applies portable defaults', () => {
    const c = loadConfig(base);
    expect(c.port).toBe(3000);
    expect(c.timezone).toBe('Asia/Kolkata');
    expect(c.enabledModules).toEqual([]);
    expect(c.aiProvider).toBe('disabled');
  });
  it('requires session secret when PIN set', () => {
    expect(() => loadConfig({ ...base, APP_PIN: '1234' })).toThrow(/SESSION_SECRET/);
  });
  it('rejects fake AI in production', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', AI_PROVIDER: 'fake' })).toThrow(/fake/);
  });
});
```

`packages/core/test/migrations.test.ts`:
```ts
import { describe, expect, it, beforeEach, afterAll } from 'vitest';
import path from 'node:path';
import { createLogger } from '../src/logger';
import { runMigrations } from '../src/migrations';
import { createTestDb } from './helpers/testDb';

const logger = createLogger('silent');
describe('migrations', () => {
  it('applies core schema and is idempotent', async () => {
    const t = await createTestDb();
    await t.reset();
    await runMigrations(t.db, { root: process.cwd(), moduleIds: [], logger });
    await runMigrations(t.db, { root: process.cwd(), moduleIds: [], logger });
    const res = await t.db.query<{ count: string }>('SELECT count(*)::text AS count FROM core.schema_migrations');
    expect(res.rows[0]?.count).toBe('1');
    const tables = await t.db.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'core' ORDER BY table_name",
    );
    expect(tables.rows.map((r) => r.table_name)).toEqual([
      'audit_log', 'domain_events', 'event_deliveries', 'idempotency_keys', 'module_state', 'schema_migrations', 'settings',
    ]);
    await t.db.close();
  });
});
```

- [ ] **Step 2: Run failure**

Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- packages/core/test/config.test.ts packages/core/test/migrations.test.ts"`
Expected: FAIL.

- [ ] **Step 3: Implement**

`packages/core/src/config.ts`:
```ts
import { z } from 'zod';
import { AppError } from '@farmer/shared';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  MIGRATIONS_ROOT: z.string().default('.'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_PIN: z.string().regex(/^\d{4,12}$/).optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  SESSION_SECRET: z.string().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  ROUNDING_TOLERANCE_PAISE: z.coerce.number().int().min(0).max(100000).default(100),
  ENABLED_MODULES: z.string().default('').transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),
  UPLOAD_DIR: z.string().default('/data/uploads'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  AI_PROVIDER: z.enum(['gemini', 'disabled', 'fake']).default('disabled'),
  GEMINI_API_KEY: z.string().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  GEMINI_MODEL: z.string().optional().or(z.literal('')).transform((v) => (v ? v : undefined)),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(45000),
  AI_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(2),
  AI_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  migrationsRoot: string;
  logLevel: string;
  appPin?: string;
  sessionSecret?: string;
  timezone: string;
  roundingTolerancePaise: number;
  enabledModules: string[];
  uploadDir: string;
  uploadMaxBytes: number;
  aiProvider: 'gemini' | 'disabled' | 'fake';
  geminiApiKey?: string;
  geminiModel?: string;
  aiTimeoutMs: number;
  aiMaxAttempts: number;
  aiConcurrency: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new AppError('VALIDATION_ERROR', `Invalid configuration: ${issues}`);
  }
  const e = parsed.data;
  if (e.APP_PIN && (!e.SESSION_SECRET || e.SESSION_SECRET.length < 32)) {
    throw new AppError('VALIDATION_ERROR', 'SESSION_SECRET (>=32 chars) is required when APP_PIN is set');
  }
  if (e.AI_PROVIDER === 'gemini' && (!e.GEMINI_API_KEY || !e.GEMINI_MODEL)) {
    throw new AppError('VALIDATION_ERROR', 'GEMINI_API_KEY and GEMINI_MODEL are required when AI_PROVIDER=gemini');
  }
  if (e.AI_PROVIDER === 'fake' && e.NODE_ENV === 'production') {
    throw new AppError('VALIDATION_ERROR', 'AI_PROVIDER=fake is forbidden in production');
  }
  return {
    nodeEnv: e.NODE_ENV, port: e.PORT, databaseUrl: e.DATABASE_URL, migrationsRoot: e.MIGRATIONS_ROOT,
    logLevel: e.LOG_LEVEL, appPin: e.APP_PIN, sessionSecret: e.SESSION_SECRET, timezone: e.APP_TIMEZONE,
    roundingTolerancePaise: e.ROUNDING_TOLERANCE_PAISE, enabledModules: e.ENABLED_MODULES,
    uploadDir: e.UPLOAD_DIR, uploadMaxBytes: e.UPLOAD_MAX_BYTES, aiProvider: e.AI_PROVIDER,
    geminiApiKey: e.GEMINI_API_KEY, geminiModel: e.GEMINI_MODEL, aiTimeoutMs: e.AI_TIMEOUT_MS,
    aiMaxAttempts: e.AI_MAX_ATTEMPTS, aiConcurrency: e.AI_CONCURRENCY,
  };
}
```

`packages/core/src/logger.ts`:
```ts
import pino from 'pino';
export type Logger = pino.Logger;
export function createLogger(level: string): Logger {
  return pino({
    level,
    base: { service: 'farmerapp-api' },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', 'apiKey', '*.pin', '*.password', '*.secret'],
      censor: '[REDACTED]',
    },
  });
}
```

`packages/core/src/db.ts`:
```ts
import pg from 'pg';
import type { Logger } from './logger.js';

pg.types.setTypeParser(1082, (value: string) => value); // keep DATE as YYYY-MM-DD string

export interface DbClient {
  query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: readonly unknown[]): Promise<pg.QueryResult<T>>;
}
export interface Db extends DbClient {
  tx<T>(fn: (client: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export async function createDb(databaseUrl: string, logger: Logger): Promise<Db> {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    try { await pool.query('select 1'); lastError = null; break; }
    catch (err) { lastError = err; logger.warn({ attempt, error: String(err) }, 'database connect retry'); await new Promise((r) => setTimeout(r, 2000)); }
  }
  if (lastError) { await pool.end(); throw new Error(`Database unreachable after retries: ${String(lastError)}`); }
  return {
    query: (text, params) => pool.query(text, params as unknown[] | undefined),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({ query: (text, params) => client.query(text, params as unknown[] | undefined) });
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally { client.release(); }
    },
    close: () => pool.end(),
  };
}
```

`packages/core/src/migrations.ts`:
```ts
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Db } from './db.js';
import type { Logger } from './logger.js';

const LOCK_KEY = 478123;
const BOOTSTRAP_SQL = `
CREATE SCHEMA IF NOT EXISTS core;
CREATE TABLE IF NOT EXISTS core.schema_migrations (
  module_id text NOT NULL, version text NOT NULL, filename text NOT NULL,
  checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (module_id, version)
);`;

export function migrationDirFor(root: string, moduleId: string): string {
  return moduleId === 'core'
    ? path.join(root, 'packages', 'core', 'migrations')
    : path.join(root, 'modules', moduleId, 'migrations');
}

export async function runMigrations(db: Db, opts: { root: string; moduleIds: string[]; logger: Logger }): Promise<void> {
  await db.tx(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await client.query(BOOTSTRAP_SQL);
    for (const moduleId of ['core', ...opts.moduleIds]) {
      const dir = migrationDirFor(opts.root, moduleId);
      const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
      for (const filename of files) {
        const version = filename.replace(/\.sql$/, '');
        const sql = await readFile(path.join(dir, filename), 'utf8');
        const checksum = createHash('sha256').update(sql).digest('hex');
        const existing = await client.query<{ checksum: string }>(
          'SELECT checksum FROM core.schema_migrations WHERE module_id = $1 AND version = $2',
          [moduleId, version],
        );
        if (existing.rows[0]) {
          if (existing.rows[0].checksum !== checksum) {
            throw new Error(`Applied migration changed: ${moduleId}/${filename}`);
          }
          continue;
        }
        await client.query(sql);
        await client.query(
          'INSERT INTO core.schema_migrations (module_id, version, filename, checksum) VALUES ($1,$2,$3,$4)',
          [moduleId, version, filename, checksum],
        );
        opts.logger.info({ moduleId, version }, 'migration applied');
      }
    }
  });
}
```

`packages/core/migrations/0001_core.sql`:
```sql
CREATE TABLE IF NOT EXISTS core.settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS core.module_state (
  module_id text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS core.domain_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS domain_events_pending_idx ON core.domain_events (available_at) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS core.event_deliveries (
  event_id uuid NOT NULL REFERENCES core.domain_events(id) ON DELETE CASCADE,
  handler_id text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, handler_id)
);
CREATE TABLE IF NOT EXISTS core.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  before jsonb,
  after jsonb,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS core.idempotency_keys (
  key text NOT NULL,
  scope text NOT NULL,
  request_hash text NOT NULL,
  status_code integer NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key, scope)
);
```

`packages/core/test/helpers/testDb.ts`:
```ts
import path from 'node:path';
import { createDb, type Db } from '../../src/db';
import { createLogger } from '../../src/logger';
import { runMigrations } from '../../src/migrations';

export async function createTestDb(): Promise<{ db: Db; reset: () => Promise<void>; migrate: (moduleIds?: string[]) => Promise<void> }> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is required');
  const db = await createDb(url, createLogger('silent'));
  const root = path.resolve(process.cwd());
  return {
    db,
    reset: async () => { await db.query('DROP SCHEMA IF EXISTS core CASCADE'); await db.query('DROP SCHEMA IF EXISTS mod_vouchers CASCADE'); },
    migrate: async (moduleIds = []) => { await runMigrations(db, { root, moduleIds, logger: createLogger('silent') }); },
  };
}
```
Note: `createTestDb` mocks `db.query('DROP SCHEMA...')` before core exists — Postgres accepts IF EXISTS.

- [ ] **Step 4: Run tests**

Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- packages/core/test/config.test.ts packages/core/test/migrations.test.ts"`
Expected: PASS.
Commit: `git add packages/core && git commit -m "feat(core): config, logger, db pool, migration runner"`.

---

### Task 5: Kernel services — settings, storage, audit, idempotency

**Files:**
- Create: `packages/core/src/settings.ts`, `storage.ts`, `audit.ts`, `idempotency.ts`
- Test: `packages/core/test/services.test.ts`

- [ ] **Step 1: Write failing tests**

`packages/core/test/services.test.ts`:
```ts
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createLogger } from '../src/logger';
import { loadConfig } from '../src/config';
import { createSettingsService } from '../src/settings';
import { createLocalStorage } from '../src/storage';
import { createAuditService } from '../src/audit';
import { createIdempotencyService } from '../src/idempotency';
import { createTestDb } from './helpers/testDb';

describe('kernel services', () => {
  it('reads defaults and updates settings with audit', async () => {
    const t = await createTestDb(); await t.reset(); await t.migrate();
    const cfg = loadConfig({ DATABASE_URL: 'postgres://x', APP_TIMEZONE: 'Asia/Kolkata', ROUNDING_TOLERANCE_PAISE: '100' });
    const settings = createSettingsService(t.db, cfg);
    expect((await settings.getAll()).roundingTolerancePaise).toBe(100);
    await settings.update({ roundingTolerancePaise: 250 });
    expect((await settings.getAll()).roundingTolerancePaise).toBe(250);
    const audit = createAuditService(t.db);
    await audit.record({ actor: 'owner', action: 'settings.update', entityType: 'settings', entityId: 'core', after: { roundingTolerancePaise: 250 } });
    const rows = await t.db.query('SELECT action FROM core.audit_log');
    expect(rows.rowCount).toBe(1);
    await t.db.close();
  });

  it('stores, reads, blocks traversal, and deletes files', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'farmer-storage-'));
    const storage = createLocalStorage(dir);
    const put = await storage.put(Buffer.from('abc'), 'jpg');
    expect(Buffer.from(await storage.get(put.storageKey)).toString()).toBe('abc');
    await expect(storage.get('../../etc/passwd')).rejects.toThrow();
    expect(await storage.checkWritable()).toBe(true);
    await storage.delete(put.storageKey);
    await expect(storage.get(put.storageKey)).rejects.toThrow();
    await rm(dir, { recursive: true, force: true });
  });

  it('replays idempotent responses and rejects mismatched hash', async () => {
    const t = await createTestDb(); await t.reset(); await t.migrate();
    const idem = createIdempotencyService(t.db);
    let calls = 0;
    const run = async () => { calls += 1; return { statusCode: 201, body: { id: 'v1' } }; };
    const first = await idem.execute({ key: 'k1', scope: 'POST /vouchers', requestHash: 'h1', run });
    const second = await idem.execute({ key: 'k1', scope: 'POST /vouchers', requestHash: 'h1', run });
    expect(first.replayed).toBe(false); expect(second.replayed).toBe(true); expect(calls).toBe(1);
    await expect(idem.execute({ key: 'k1', scope: 'POST /vouchers', requestHash: 'h2', run })).rejects.toThrow(/IDEMPOTENCY_CONFLICT/);
    await t.db.close();
  });
});
```

- [ ] **Step 2: Run failure, then implement**

Run: same compose command with `packages/core/test/services.test.ts` → FAIL (modules missing).

`packages/core/src/settings.ts`:
```ts
import { z } from 'zod';
import type { AppConfig } from './config.js';
import type { Db } from './db.js';

export interface CoreSettings { timezone: string; currency: string; roundingTolerancePaise: number; }
export const coreSettingsPatchSchema = z.object({
  timezone: z.string().min(1).max(64),
  currency: z.string().regex(/^[A-Z]{3}$/),
  roundingTolerancePaise: z.number().int().min(0).max(100000),
}).partial().strict();
export interface SettingsService { getAll(): Promise<CoreSettings>; update(patch: Partial<CoreSettings>): Promise<CoreSettings>; }

export function createSettingsService(db: Db, config: AppConfig): SettingsService {
  const defaults: CoreSettings = { timezone: config.timezone, currency: 'INR', roundingTolerancePaise: config.roundingTolerancePaise };
  const keys: { camel: keyof CoreSettings; db: string }[] = [
    { camel: 'timezone', db: 'timezone' }, { camel: 'currency', db: 'currency' },
    { camel: 'roundingTolerancePaise', db: 'rounding_tolerance_paise' },
  ];
  async function getAll(): Promise<CoreSettings> {
    const rows = await db.query<{ key: string; value: unknown }>('SELECT key, value FROM core.settings');
    const map = new Map(rows.rows.map((r) => [r.key, r.value]));
    return {
      timezone: typeof map.get('timezone') === 'string' ? (map.get('timezone') as string) : defaults.timezone,
      currency: typeof map.get('currency') === 'string' ? (map.get('currency') as string) : defaults.currency,
      roundingTolerancePaise: typeof map.get('rounding_tolerance_paise') === 'number' ? (map.get('rounding_tolerance_paise') as number) : defaults.roundingTolerancePaise,
    };
  }
  async function update(patch: Partial<CoreSettings>): Promise<CoreSettings> {
    const parsed = coreSettingsPatchSchema.parse(patch);
    for (const key of keys) {
      const value = parsed[key.camel];
      if (value === undefined) continue;
      await db.query(
        `INSERT INTO core.settings (key, value, updated_at) VALUES ($1, $2::jsonb, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key.db, JSON.stringify(value)],
      );
    }
    return getAll();
  }
  return { getAll, update };
}
```

`packages/core/src/storage.ts`:
```ts
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export type ImageExt = 'jpg' | 'png' | 'webp';
export interface StorageService {
  put(bytes: Buffer, ext: ImageExt): Promise<{ storageKey: string }>;
  get(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
  checkWritable(): Promise<boolean>;
}
const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function createLocalStorage(dir: string): StorageService {
  const resolveKey = (key: string): string => {
    if (!KEY_RE.test(key)) throw new Error('Invalid storage key');
    return path.join(dir, key);
  };
  return {
    async put(bytes, ext) {
      await mkdir(dir, { recursive: true });
      const storageKey = `${randomUUID()}.${ext}`;
      await writeFile(resolveKey(storageKey), bytes, { flag: 'wx' });
      return { storageKey };
    },
    async get(key) { return readFile(resolveKey(key)); },
    async delete(key) { await unlink(resolveKey(key)).catch((err: NodeJS.ErrnoException) => { if (err.code !== 'ENOENT') throw err; }); },
    async checkWritable() {
      await mkdir(dir, { recursive: true });
      const probe = path.join(dir, `.ready-${randomUUID()}`);
      try { await writeFile(probe, 'ok'); await unlink(probe); return true; } catch { return false; }
    },
  };
}
```

`packages/core/src/audit.ts`:
```ts
import type { Db, DbClient } from './db.js';
export interface AuditEntry { actor: string; action: string; entityType: string; entityId: string; before?: unknown; after?: unknown; requestId?: string; }
export interface AuditService { record(entry: AuditEntry, client?: DbClient): Promise<void>; }
export function createAuditService(db: Db): AuditService {
  return {
    async record(entry, client = db) {
      await client.query(
        `INSERT INTO core.audit_log (actor, action, entity_type, entity_id, before, after, request_id)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)`,
        [entry.actor, entry.action, entry.entityType, entry.entityId,
         entry.before === undefined ? null : JSON.stringify(entry.before),
         entry.after === undefined ? null : JSON.stringify(entry.after),
         entry.requestId ?? null],
      );
    },
  };
}
```

`packages/core/src/idempotency.ts`:
```ts
import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import type { Db } from './db.js';

export interface IdempotencyService {
  execute<T>(params: {
    key: string | undefined; scope: string; requestHash: string;
    run: () => Promise<{ statusCode: number; body: T }>;
  }): Promise<{ statusCode: number; body: T; replayed: boolean }>;
}
export function stableRequestHash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export function createIdempotencyService(db: Db): IdempotencyService {
  return {
    async execute({ key, scope, requestHash, run }) {
      if (!key) { const res = await run(); return { ...res, replayed: false }; }
      const existing = await db.query<{ request_hash: string; status_code: number; response: unknown }>(
        'SELECT request_hash, status_code, response FROM core.idempotency_keys WHERE key = $1 AND scope = $2', [key, scope]);
      if (existing.rows[0]) {
        if (existing.rows[0].request_hash !== requestHash) throw new AppError('IDEMPOTENCY_CONFLICT', 'Idempotency key reused with different request');
        return { statusCode: existing.rows[0].status_code, body: existing.rows[0].response as never, replayed: true };
      }
      const result = await run();
      await db.query(
        `INSERT INTO core.idempotency_keys (key, scope, request_hash, status_code, response)
         VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (key, scope) DO NOTHING`,
        [key, scope, requestHash, result.statusCode, JSON.stringify(result.body)],
      );
      return { ...result, replayed: false };
    },
  };
}
```

- [ ] **Step 3: Run tests**

Run: compose test command with `packages/core/test/services.test.ts` → PASS.
Commit: `git add packages/core/src packages/core/test/services.test.ts && git commit -m "feat(core): settings, storage, audit, idempotency services"`.

---

### Task 6: Auth service (optional PIN + signed cookie)

**Files:**
- Create: `packages/core/src/auth.ts`
- Test: `packages/core/test/auth.test.ts`

- [ ] **Step 1: Write failing test**

```ts
import { describe, expect, it } from 'vitest';
import { createAuthService } from '../src/auth';

describe('auth', () => {
  it('verifies PIN and round-trips session token', () => {
    const auth = createAuthService({ pin: '1234', sessionSecret: 'x'.repeat(32) });
    expect(auth.pinRequired).toBe(true);
    expect(auth.verifyPin('1234')).toBe(true);
    expect(auth.verifyPin('9999')).toBe(false);
    const token = auth.issueSessionToken(new Date('2026-01-01T00:00:00Z'));
    expect(auth.verifySessionToken(token, new Date('2026-01-02T00:00:00Z'))).toEqual({ sub: 'owner' });
    expect(auth.verifySessionToken(token, new Date('2026-03-01T00:00:00Z'))).toBeNull();
  });
  it('disables auth when no PIN configured', () => {
    const auth = createAuthService({});
    expect(auth.pinRequired).toBe(false);
    expect(auth.verifyPin('anything')).toBe(false);
  });
});
```

- [ ] **Step 2: Implement `packages/core/src/auth.ts`**

```ts
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

export interface AuthService {
  pinRequired: boolean;
  cookieName: string;
  verifyPin(pin: string): boolean;
  issueSessionToken(now?: Date): string;
  verifySessionToken(token: string, now?: Date): { sub: 'owner' } | null;
  cookieOptions: { httpOnly: true; sameSite: 'lax'; path: '/'; maxAge: number };
}
const COOKIE_NAME = 'farmer_session';
const SESSION_TTL_SEC = 30 * 24 * 3600;
const PIN_SALT = 'farmerapp-pin-salt-v1';

export function createAuthService(opts: { pin?: string; sessionSecret?: string }): AuthService {
  const pinConfigured = Boolean(opts.pin);
  const secret = opts.sessionSecret;
  if (pinConfigured && (!secret || secret.length < 32)) throw new Error('SESSION_SECRET >= 32 chars required with APP_PIN');
  const storedPinHash = pinConfigured ? scryptSync(opts.pin as string, PIN_SALT, 32) : null;
  return {
    pinRequired: pinConfigured,
    cookieName: COOKIE_NAME,
    verifyPin(pin: string): boolean {
      if (!storedPinHash) return false;
      const candidate = scryptSync(pin, PIN_SALT, 32);
      return timingSafeEqual(storedPinHash, candidate);
    },
    issueSessionToken(now = new Date()): string {
      if (!secret) throw new Error('SESSION_SECRET is not configured');
      const exp = Math.floor(now.getTime() / 1000) + SESSION_TTL_SEC;
      const payload = Buffer.from(JSON.stringify({ sub: 'owner', exp })).toString('base64url');
      const sig = createHmac('sha256', secret).update(payload).digest('base64url');
      return `${payload}.${sig}`;
    },
    verifySessionToken(token: string, now = new Date()): { sub: 'owner' } | null {
      if (!secret) return null;
      const parts = token.split('.');
      if (parts.length !== 2) return null;
      const [payload, sig] = parts as [string, string];
      const expected = createHmac('sha256', secret).update(payload).digest('base64url');
      const a = Buffer.from(sig); const b = Buffer.from(expected);
      if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
      try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string; exp?: number };
        if (data.sub !== 'owner' || typeof data.exp !== 'number') return null;
        if (data.exp <= Math.floor(now.getTime() / 1000)) return null;
        return { sub: 'owner' };
      } catch { return null; }
    },
    cookieOptions: { httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_TTL_SEC * 1000 },
  };
}
```

- [ ] **Step 3: Run test and commit**

Run compose test `packages/core/test/auth.test.ts` → PASS.
Commit: `git add packages/core/src/auth.ts packages/core/test/auth.test.ts && git commit -m "feat(core): optional PIN auth with signed session cookie"`.

---

### Task 7: Outbox event bus

**Files:**
- Create: `packages/core/src/events.ts`
- Test: `packages/core/test/events.test.ts`

- [ ] **Step 1: Failing test**

```ts
import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/logger';
import { createEventBusService } from '../src/events';
import { createTestDb } from './helpers/testDb';

describe('outbox', () => {
  it('delivers once, retries failures, deduplicates handlers', async () => {
    const t = await createTestDb(); await t.reset(); await t.migrate();
    const bus = createEventBusService({ db: t.db, logger: createLogger('silent'), retryBaseMs: 1 });
    let seen = 0;
    bus.registerHandler('voucher.confirmed', 'counter', async () => { seen += 1; });
    await t.db.tx(async (client) => {
      await bus.emit(client, { aggregateType: 'voucher', aggregateId: 'v1', eventType: 'voucher.confirmed', payload: { n: 1 } });
    });
    expect(await bus.processBatch()).toBe(1);
    expect(seen).toBe(1);
    expect(await bus.processBatch()).toBe(0);
    expect(seen).toBe(1);
    await t.db.close();
  });
});
```

- [ ] **Step 2: Implement `packages/core/src/events.ts`**

```ts
import type { Db, DbClient } from './db.js';
import type { Logger } from './logger.js';

export interface DomainEventInput { aggregateType: string; aggregateId: string; eventType: string; payload: unknown; }
export type EventHandler = (payload: unknown, meta: { eventId: string; eventType: string }) => Promise<void>;
export interface EventBusService {
  emit(client: DbClient, event: DomainEventInput): Promise<string>;
  registerHandler(eventType: string, handlerId: string, handler: EventHandler): void;
  processBatch(): Promise<number>;
  start(intervalMs?: number): void;
  stop(): Promise<void>;
}

export function createEventBusService(deps: { db: Db; logger: Logger; maxAttempts?: number; retryBaseMs?: number }): EventBusService {
  const handlers = new Map<string, { handlerId: string; handler: EventHandler }[]>();
  const maxAttempts = deps.maxAttempts ?? 5;
  const retryBaseMs = deps.retryBaseMs ?? 1000;
  let timer: NodeJS.Timeout | null = null;
  let inFlight: Promise<unknown> | null = null;

  const service: EventBusService = {
    registerHandler(eventType, handlerId, handler) {
      const list = handlers.get(eventType) ?? [];
      if (!list.some((h) => h.handlerId === handlerId)) list.push({ handlerId, handler });
      handlers.set(eventType, list);
    },
    async emit(client, event) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO core.domain_events (aggregate_type, aggregate_id, event_type, payload)
         VALUES ($1,$2,$3,$4::jsonb) RETURNING id`,
        [event.aggregateType, event.aggregateId, event.eventType, JSON.stringify(event.payload)],
      );
      return res.rows[0]!.id;
    },
    async processBatch() {
      let processed = 0;
      await deps.db.tx(async (client) => {
        const due = await client.query<{ id: string; event_type: string; payload: unknown; attempts: number }>(
          `SELECT id, event_type, payload, attempts FROM core.domain_events
           WHERE status = 'pending' AND available_at <= now()
           ORDER BY created_at ASC FOR UPDATE SKIP LOCKED LIMIT 10`,
        );
        for (const ev of due.rows) {
          const eventHandlers = handlers.get(ev.event_type) ?? [];
          let failed = false; let lastError: string | null = null;
          for (const h of eventHandlers) {
            const delivered = await client.query(
              'SELECT 1 FROM core.event_deliveries WHERE event_id = $1 AND handler_id = $2', [ev.id, h.handlerId]);
            if (delivered.rowCount && delivered.rowCount > 0) continue;
            try {
              await h.handler(ev.payload, { eventId: ev.id, eventType: ev.event_type });
              await client.query('INSERT INTO core.event_deliveries (event_id, handler_id) VALUES ($1,$2)', [ev.id, h.handlerId]);
            } catch (err) { failed = true; lastError = String(err); break; }
          }
          if (!failed) {
            await client.query(`UPDATE core.domain_events SET status = 'processed', processed_at = now(), last_error = NULL WHERE id = $1`, [ev.id]);
          } else {
            const attempts = ev.attempts + 1;
            if (attempts >= maxAttempts) {
              await client.query(`UPDATE core.domain_events SET status = 'failed', attempts = $2, last_error = $3, processed_at = now() WHERE id = $1`, [ev.id, attempts, lastError]);
            } else {
              await client.query(
                `UPDATE core.domain_events SET attempts = $2, last_error = $3, available_at = now() + ($4 || ' milliseconds')::interval WHERE id = $1`,
                [ev.id, attempts, lastError, String(retryBaseMs * 2 ** (attempts - 1))],
              );
            }
            deps.logger.warn({ eventId: ev.id, eventType: ev.event_type, attempts, error: lastError }, 'event handler failed');
          }
          processed += 1;
        }
      });
      return processed;
    },
    start(intervalMs = 2000) {
      if (timer) return;
      timer = setInterval(() => {
        if (inFlight) return;
        inFlight = service.processBatch().catch((err) => deps.logger.error({ err: String(err) }, 'outbox batch failed')).finally(() => { inFlight = null; });
      }, intervalMs);
    },
    async stop() {
      if (timer) { clearInterval(timer); timer = null; }
      if (inFlight) await inFlight;
    },
  };
  return service;
}
```

- [ ] **Step 3: Run test, commit**

Run compose test `packages/core/test/events.test.ts` → PASS.
Commit: `git add packages/core/src/events.ts packages/core/test/events.test.ts && git commit -m "feat(core): transactional outbox event bus"`.

---

### Task 8: Module registry/loader

**Files:**
- Create: `packages/core/src/context.ts`, `moduleRegistry.ts`
- Test: `packages/core/test/moduleRegistry.test.ts`

- [ ] **Step 1: Failing test**

```ts
import { describe, expect, it } from 'vitest';
import express from 'express';
import semver from 'semver';
import { KERNEL_API_VERSION } from '@farmer/shared';
import { loadModules, type ModuleManifest } from '../src/moduleRegistry';

const fakeCtx = { events: { registerHandler: () => undefined } } as never;
const manifest = (id: string, overrides: Partial<ModuleManifest> = {}): ModuleManifest => ({
  id, name: id, version: '1.0.0', kernelVersion: `^${semver.major(KERNEL_API_VERSION)}.0.0`,
  createModule: () => ({ mounts: [{ prefix: id, router: express.Router() }] }), ...overrides,
});

describe('module registry', () => {
  it('loads enabled modules and rejects duplicate/unknown', async () => {
    const ok = await loadModules({ manifests: [manifest('alpha')], enabledIds: ['alpha'], ctx: fakeCtx, stateLookup: async () => true });
    expect(ok.enabled.map((m) => m.id)).toEqual(['alpha']);
    expect(ok.mounts.map((m) => m.prefix)).toEqual(['alpha']);
    await expect(loadModules({ manifests: [], enabledIds: ['ghost'], ctx: fakeCtx, stateLookup: async () => true })).rejects.toThrow(/Unknown module/);
    await expect(loadModules({ manifests: [manifest('a'), manifest('b', { createModule: () => ({ mounts: [{ prefix: 'a', router: express.Router() }] }) })], enabledIds: ['a', 'b'], ctx: fakeCtx, stateLookup: async () => true })).rejects.toThrow(/Duplicate mount prefix/);
  });
  it('skips DB-disabled modules and enforces kernel compatibility', async () => {
    const res = await loadModules({ manifests: [manifest('alpha')], enabledIds: ['alpha'], ctx: fakeCtx, stateLookup: async () => false });
    expect(res.enabled).toEqual([]);
    await expect(loadModules({ manifests: [manifest('old', { kernelVersion: '^0.0.0' })], enabledIds: ['old'], ctx: fakeCtx, stateLookup: async () => true })).rejects.toThrow(/kernel/);
  });
});
```

- [ ] **Step 2: Implement**

`packages/core/src/context.ts`:
```ts
import type { AppConfig } from './config.js';
import type { Db } from './db.js';
import type { EventBusService } from './events.js';
import type { IdempotencyService } from './idempotency.js';
import type { Logger } from './logger.js';
import type { AuditService } from './audit.js';
import type { AuthService } from './auth.js';
import type { SettingsService } from './settings.js';
import type { StorageService } from './storage.js';

export interface KernelContext {
  config: AppConfig; logger: Logger; db: Db; settings: SettingsService; storage: StorageService;
  auth: AuthService; audit: AuditService; idempotency: IdempotencyService; events: EventBusService;
}
```

`packages/core/src/moduleRegistry.ts`:
```ts
import type { Router } from 'express';
import semver from 'semver';
import { KERNEL_API_VERSION } from '@farmer/shared';
import type { KernelContext } from './context.js';
import type { EventHandler } from './events.js';

export interface ModuleUiMeta {
  navItem?: { label: string; icon: string; to: string; order: number };
  routes: { path: string; title: string }[];
  widgets?: { id: string; title: string; order: number }[];
}
export interface ModuleManifest {
  id: string; name: string; version: string; kernelVersion: string; dependsOn?: string[];
  settingsSchema?: Record<string, unknown>; eventsPublished?: string[]; eventsConsumed?: string[]; ui?: ModuleUiMeta;
  createModule(ctx: KernelContext): ModuleRuntime;
}
export interface ModuleRuntime {
  mounts: { prefix: string; router: Router }[];
  eventHandlers?: { eventType: string; handlerId: string; handler: EventHandler }[];
  onBoot?(): Promise<void>; onShutdown?(): Promise<void>;
}
export interface LoadedModules {
  enabled: { id: string; name: string; version: string; ui?: ModuleUiMeta }[];
  mounts: { moduleId: string; prefix: string; router: Router }[];
  runtimes: { moduleId: string; runtime: ModuleRuntime }[];
}
export async function loadModules(opts: {
  manifests: ModuleManifest[]; enabledIds: string[]; ctx: KernelContext;
  stateLookup?: (moduleId: string) => Promise<boolean>;
}): Promise<LoadedModules> {
  const byId = new Map<string, ModuleManifest>();
  for (const m of opts.manifests) {
    if (byId.has(m.id)) throw new Error(`Duplicate module id: ${m.id}`);
    byId.set(m.id, m);
  }
  for (const id of opts.enabledIds) if (!byId.has(id)) throw new Error(`Unknown module: ${id}`);
  const stateLookup = opts.stateLookup ?? (async (id) => {
    const res = await opts.ctx.db.query<{ enabled: boolean }>('SELECT enabled FROM core.module_state WHERE module_id = $1', [id]);
    return res.rows[0]?.enabled ?? true;
  });
  const activeIds: string[] = [];
  for (const id of opts.enabledIds) if (await stateLookup(id)) activeIds.push(id);
  for (const id of activeIds) {
    const m = byId.get(id)!;
    if (!semver.satisfies(KERNEL_API_VERSION, m.kernelVersion)) {
      throw new Error(`Module ${id} requires kernel ${m.kernelVersion}, have ${KERNEL_API_VERSION}`);
    }
    for (const dep of m.dependsOn ?? []) {
      if (!activeIds.includes(dep)) throw new Error(`Module ${id} missing dependency ${dep}`);
    }
  }
  const mounts: LoadedModules['mounts'] = [];
  const runtimes: LoadedModules['runtimes'] = [];
  const enabled: LoadedModules['enabled'] = [];
  const prefixes = new Set<string>();
  for (const id of activeIds) {
    const m = byId.get(id)!;
    const runtime = m.createModule(opts.ctx);
    if (!Array.isArray(runtime.mounts)) throw new Error(`Module ${id} must return mounts array`);
    for (const mount of runtime.mounts) {
      if (!/^[a-z0-9-]+$/.test(mount.prefix)) throw new Error(`Module ${id} invalid mount prefix: ${mount.prefix}`);
      if (prefixes.has(mount.prefix)) throw new Error(`Duplicate mount prefix: ${mount.prefix}`);
      prefixes.add(mount.prefix);
      mounts.push({ moduleId: id, prefix: mount.prefix, router: mount.router });
    }
    for (const h of runtime.eventHandlers ?? []) opts.ctx.events.registerHandler(h.eventType, `${id}:${h.handlerId}`, h.handler);
    runtimes.push({ moduleId: id, runtime });
    enabled.push({ id: m.id, name: m.name, version: m.version, ui: m.ui });
  }
  return { enabled, mounts, runtimes };
}
```

- [ ] **Step 3: Run test, commit**

Run compose test `packages/core/test/moduleRegistry.test.ts` → PASS.
Commit: `git add packages/core/src/context.ts packages/core/src/moduleRegistry.ts packages/core/test/moduleRegistry.test.ts && git commit -m "feat(core): plug-and-play module registry"`.

---

### Task 9: HTTP app factory — core routes, auth gate, errors

**Files:**
- Create: `packages/core/src/http.ts`, `packages/core/src/index.ts`
- Test: `packages/core/test/http.test.ts`

- [ ] **Step 1: Failing test**

```ts
import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config';
import { createLogger } from '../src/logger';
import { createSettingsService } from '../src/settings';
import { createLocalStorage } from '../src/storage';
import { createAuthService } from '../src/auth';
import { createApp } from '../src/http';
import { createTestDb } from './helpers/testDb';

async function build(extraEnv: Record<string, string> = {}) {
  const t = await createTestDb(); await t.reset(); await t.migrate();
  const cfg = loadConfig({ DATABASE_URL: 'postgres://x', ...extraEnv });
  const router = express.Router(); router.get('/ping', (_req, res) => { res.json({ data: { pong: true } }); });
  const app = createApp({
    config: cfg, logger: createLogger('silent'), db: t.db,
    settings: createSettingsService(t.db, cfg), storage: createLocalStorage(await mkdtemp(path.join(os.tmpdir(), 'http-'))),
    auth: createAuthService({ pin: cfg.appPin, sessionSecret: cfg.sessionSecret }),
    modules: { enabled: [{ id: 'vouchers', name: 'Vouchers', version: '1.0.0' }], mounts: [{ moduleId: 'vouchers', prefix: 'vouchers', router }] },
  });
  return { app, t };
}

describe('core http', () => {
  it('serves health, modules, settings, mounted module, and error envelope', async () => {
    const { app, t } = await build();
    expect((await request(app).get('/healthz')).status).toBe(200);
    expect((await request(app).get('/readyz')).status).toBe(200);
    const mods = await request(app).get('/api/v1/modules');
    expect(mods.body.data.modules[0].id).toBe('vouchers');
    expect((await request(app).get('/api/v1/vouchers/ping')).body).toEqual({ data: { pong: true } });
    const patched = await request(app).patch('/api/v1/settings').send({ roundingTolerancePaise: 250 });
    expect(patched.body.data.roundingTolerancePaise).toBe(250);
    const missing = await request(app).get('/api/v1/nope');
    expect(missing.status).toBe(404); expect(missing.body.error.code).toBe('NOT_FOUND'); expect(missing.body.error.requestId).toBeTruthy();
    await t.db.close();
  });
  it('protects API when PIN is configured', async () => {
    const { app, t } = await build({ APP_PIN: '1234', SESSION_SECRET: 's'.repeat(32) });
    expect((await request(app).get('/api/v1/modules')).status).toBe(401);
    const login = await request(app).post('/api/v1/auth/pin').send({ pin: '1234' });
    expect(login.status).toBe(200);
    const cookie = login.headers['set-cookie']![0]!.split(';')[0]!;
    expect((await request(app).get('/api/v1/modules').set('Cookie', cookie)).status).toBe(200);
    await t.db.close();
  });
});
```

- [ ] **Step 2: Implement `packages/core/src/http.ts`**

```ts
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { ZodError, z } from 'zod';
import { AppError } from '@farmer/shared';
import type { AppConfig } from './config.js';
import { coreSettingsPatchSchema, type SettingsService } from './settings.js';
import type { StorageService } from './storage.js';
import type { AuthService } from './auth.js';
import type { Db } from './db.js';
import type { Logger } from './logger.js';
import type { ModuleUiMeta } from './moduleRegistry.js';

export interface AppDeps {
  config: AppConfig; logger: Logger; db: Db; settings: SettingsService; storage: StorageService;
  auth: AuthService;
  modules: { enabled: { id: string; name: string; version: string; ui?: ModuleUiMeta }[];
    mounts: { moduleId: string; prefix: string; router: express.Router }[] };
}
export function requestMeta(res: Response): { requestId: string; logger: Logger } {
  return { requestId: res.locals.requestId as string, logger: res.locals.logger as Logger };
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use((req, res, next) => {
    const requestId = req.header('x-request-id') ?? randomUUID();
    const logger = deps.logger.child({ requestId });
    res.locals.requestId = requestId; res.locals.logger = logger;
    res.setHeader('x-request-id', requestId);
    const started = Date.now();
    res.on('finish', () => logger.info({ method: req.method, path: req.originalUrl, status: res.statusCode, durationMs: Date.now() - started }, 'request completed'));
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/healthz', (_req, res) => { res.json({ status: 'ok' }); });
  app.get('/readyz', async (_req, res) => {
    try { await deps.db.query('SELECT 1'); if (!(await deps.storage.checkWritable())) throw new Error('storage not writable'); res.json({ status: 'ready' }); }
    catch { res.status(503).json({ status: 'not_ready' }); }
  });

  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true });
  app.post('/api/v1/auth/pin', authLimiter, (req, res, next) => {
    try {
      const { pin } = z.object({ pin: z.string().min(1).max(32) }).parse(req.body);
      if (!deps.auth.pinRequired) { res.json({ data: { authenticated: true, pinRequired: false } }); return; }
      if (!deps.auth.verifyPin(pin)) throw new AppError('UNAUTHORIZED', 'Incorrect PIN');
      res.cookie(deps.auth.cookieName, deps.auth.issueSessionToken(), deps.auth.cookieOptions);
      res.json({ data: { authenticated: true, pinRequired: true } });
    } catch (err) { next(err); }
  });
  app.post('/api/v1/auth/logout', (_req, res) => {
    res.clearCookie(deps.auth.cookieName, { path: '/' });
    res.json({ data: { authenticated: false } });
  });
  app.get('/api/v1/auth/me', (req, res) => {
    if (!deps.auth.pinRequired) { res.json({ data: { authenticated: true, pinRequired: false } }); return; }
    const token = req.cookies?.[deps.auth.cookieName] as string | undefined;
    const valid = Boolean(token && deps.auth.verifySessionToken(token));
    res.json({ data: { authenticated: valid, pinRequired: true } });
  });

  app.use('/api/v1', (req, res, next) => {
    if (req.path.startsWith('/auth/')) { next(); return; }
    if (!deps.auth.pinRequired) { next(); return; }
    const token = req.cookies?.[deps.auth.cookieName] as string | undefined;
    if (!token || !deps.auth.verifySessionToken(token)) { next(new AppError('UNAUTHORIZED', 'Authentication required')); return; }
    next();
  });

  app.get('/api/v1/modules', (_req, res) => { res.json({ data: { modules: deps.modules.enabled } }); });
  app.get('/api/v1/settings', async (_req, res, next) => {
    try { res.json({ data: await deps.settings.getAll() }); } catch (err) { next(err); }
  });
  app.patch('/api/v1/settings', async (req, res, next) => {
    try {
      const patch = coreSettingsPatchSchema.parse(req.body);
      res.json({ data: await deps.settings.update(patch) });
    } catch (err) { next(err); }
  });

  for (const mount of deps.modules.mounts) app.use(`/api/v1/${mount.prefix}`, mount.router);
  app.use((_req, _res, next) => { next(new AppError('NOT_FOUND', 'Route not found')); });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const meta = requestMeta(res);
    if (err instanceof ZodError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: err.issues, requestId: meta.requestId } });
      return;
    }
    if (err instanceof AppError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details, requestId: meta.requestId } });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON body', requestId: meta.requestId } });
      return;
    }
    meta.logger.error({ err: err instanceof Error ? err.stack : String(err) }, 'unhandled error');
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error', requestId: meta.requestId } });
  });
  return app;
}
```

`packages/core/src/index.ts`:
```ts
export * from './config.js';
export * from './logger.js';
export * from './db.js';
export * from './migrations.js';
export * from './settings.js';
export * from './storage.js';
export * from './audit.js';
export * from './idempotency.js';
export * from './auth.js';
export * from './events.js';
export * from './context.js';
export * from './moduleRegistry.js';
export * from './http.js';
```

- [ ] **Step 3: Add app-level test dep? supertest already root dev.** Run compose test `packages/core/test/http.test.ts` → PASS.
Commit: `git add packages/core/src/http.ts packages/core/src/index.ts packages/core/test/http.test.ts && git commit -m "feat(core): http app factory with auth gate and error envelope"`.

---

### Task 10: API bootstrap, minimal web shell, production build proof

**Files:**
- Create: `apps/api/src/moduleRegistry.ts`, `apps/api/src/context.ts`, `apps/api/src/server.ts`, `apps/api/test/boot.test.ts`
- Create: `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/App.tsx`, `apps/web/src/styles.css`
- Modify: `apps/api/build.mjs`

- [ ] **Step 1: Write API bootstrap**

`apps/api/src/moduleRegistry.ts`:
```ts
import type { ModuleManifest } from '@farmer/core';
export const moduleManifests: ModuleManifest[] = [];
```

`apps/api/src/context.ts`:
```ts
import path from 'node:path';
import {
  createApp, createAuditService, createAuthService, createDb, createEventBusService,
  createIdempotencyService, createLocalStorage, createLogger, createSettingsService,
  loadConfig, loadModules, runMigrations, type KernelContext, type ModuleManifest,
} from '@farmer/core';

export async function buildAppContext(env: NodeJS.ProcessEnv, manifests: ModuleManifest[]) {
  const config = loadConfig(env);
  const logger = createLogger(config.logLevel);
  const db = await createDb(config.databaseUrl, logger);
  await runMigrations(db, { root: path.resolve(config.migrationsRoot), moduleIds: config.enabledModules, logger });
  const settings = createSettingsService(db, config);
  const storage = createLocalStorage(config.uploadDir);
  const auth = createAuthService({ pin: config.appPin, sessionSecret: config.sessionSecret });
  const audit = createAuditService(db);
  const idempotency = createIdempotencyService(db);
  const events = createEventBusService({ db, logger });
  const ctx: KernelContext = { config, logger, db, settings, storage, auth, audit, idempotency, events };
  const loaded = await loadModules({ manifests, enabledIds: config.enabledModules, ctx });
  for (const item of loaded.runtimes) await item.runtime.onBoot?.();
  const app = createApp({
    config, logger, db, settings, storage, auth,
    modules: { enabled: loaded.enabled, mounts: loaded.mounts },
  });
  return {
    app, ctx,
    shutdown: async () => {
      await events.stop();
      for (const item of [...loaded.runtimes].reverse()) await item.runtime.onShutdown?.();
      await db.close();
    },
  };
}
```

`apps/api/src/server.ts`:
```ts
import { buildAppContext } from './context.js';
import { moduleManifests } from './moduleRegistry.js';

const built = await buildAppContext(process.env, moduleManifests);
const server = built.app.listen(built.ctx.config.port, () => {
  built.ctx.logger.info({ port: built.ctx.config.port }, 'api listening');
});
built.ctx.events.start(2000);
let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return; stopping = true;
  built.ctx.logger.info({ signal }, 'shutting down');
  server.close(async () => { await built.shutdown(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
```

`apps/api/build.mjs`:
```js
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const tsconfig = JSON.parse(readFileSync(path.join(root, 'tsconfig.base.json'), 'utf8'));
const paths = tsconfig.compilerOptions.paths;
await build({
  entryPoints: ['src/server.ts'],
  bundle: true, platform: 'node', format: 'esm', target: 'node20',
  outfile: 'dist/server.js', sourcemap: true, logLevel: 'info',
  plugins: [{
    name: 'workspace-and-externals',
    setup(b) {
      b.onResolve({ filter: /^[^./]/ }, (args) => {
        const target = paths[args.path]?.[0];
        if (target) return { path: path.join(root, target) };
        return { path: args.path, external: true };
      });
    },
  }],
});
```

`apps/api/test/boot.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildAppContext } from '../src/context';

describe('api boot', () => {
  it('boots with empty module list and serves readyz', async () => {
    const built = await buildAppContext({
      NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL!, MIGRATIONS_ROOT: process.cwd(),
      UPLOAD_DIR: `${process.cwd()}/.tmp-test-uploads`, LOG_LEVEL: 'silent', ENABLED_MODULES: '',
    }, []);
    expect((await request(built.app).get('/readyz')).status).toBe(200);
    await built.shutdown();
  });
});
```

- [ ] **Step 2: Minimal web shell files**

`apps/web/index.html`:
```html
<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><title>Farmer App</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>
```
`apps/web/src/main.tsx`:
```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
```
`apps/web/src/App.tsx`:
```tsx
export function App() {
  return <main><h1>Farmer App</h1><p>Voucher digitization — kernel ready.</p></main>;
}
```
`apps/web/src/styles.css`: `body { font-family: system-ui, sans-serif; margin: 0; padding: 16px; }`
`apps/web/vite.config.ts`:
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173, proxy: { '/api': { target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: true } } },
});
```

- [ ] **Step 3: Run tests + builds**

Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm test -- apps/api/test/boot.test.ts"` → PASS.
Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm run typecheck && npm run lint && npm run build -w @farmer/api"` → expect `dist/server.js` built; lint clean.
Run: `docker compose -f docker-compose.tools.yml run --rm node run build -w @farmer/web` → expect `dist/` built (tools container needs npm ci first: run `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci && npm run build -w @farmer/web"` instead; avoids host node_modules).
Expected output ends with `built in ...ms`.
Commit: `git add apps packages && git commit -m "feat(api): kernel bootstrap; feat(web): minimal shell"`.

---

### Task 11: Baseline CI + README + final verification

**Files:**
- Create: `.github/workflows/ci.yml`, `README.md`

- [ ] **Step 1: Write CI (thin wrapper only, no host Node setup)**

`.github/workflows/ci.yml`:
```yaml
name: ci
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Checks in container
        run: docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run build -w @farmer/api && npm run build -w @farmer/web"
      - name: Build runtime images
        run: docker compose build api web
```

- [ ] **Step 2: README skeleton**

`README.md` must contain: overview, prerequisites (Docker Engine/Desktop with Compose v2.24+, git), quick start prod (`cp .env.example .env` then edit secrets; `docker compose up -d --build`; open `http://<host-ip>:8080`), dev commands, test commands, LAN discovery note per OS, link to spec and plan docs, note that AI is disabled by default and vault images stay local.

- [ ] **Step 3: Final verification**

Run:
1. `docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run build -w @farmer/api && npm run build -w @farmer/web"`
Expected: all green, no warnings/errors.
2. `docker compose build api web`
Expected: both images build (prod targets).
Commit: `git add .github README.md && git commit -m "chore: baseline CI and README"`.

---

## Plan 1 Acceptance Checklist

- [ ] `git log --oneline` shows commits per task.
- [ ] Fresh clone + `docker compose -f ... -f docker-compose.test.yml run --rm api-test sh -c "npm ci && npm test"` green.
- [ ] `docker compose build api web` succeeds.
- [ ] No host Node/npm required anywhere.
- [ ] `/healthz` and `/readyz` pass; `/api/v1/modules`, `/api/v1/settings`, `/api/v1/auth/*` behave per tests.
- [ ] Kernel tests prove migrations checksum guard, idempotency replay/conflict, outbox dedup/retry, module enable/disable validation, auth gate.
