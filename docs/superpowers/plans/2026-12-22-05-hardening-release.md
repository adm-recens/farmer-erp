# Plan 5 — Hardening, E2E, Release

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Freeze the 7 real vouchers as fixture contracts, add Playwright E2E (mobile viewport, fake AI) in a container profile, verify production build/ops/docs/backup, finalize CI, and produce release acceptance evidence.

**Architecture:** Fixtures live under `fixtures/receipts/` (images) and `fixtures/expected/` (expected normalized extraction JSON). Backend contract tests run pure domain normalization against every fixture. E2E service builds `Dockerfile.api:dev`, uses test-db + fake AI + temp uploads, and runs Playwright Chromium headless inside `mcr.microsoft.com/playwright` image, driving `apps/web` dev/preview server through nginx-equivalent Vite dev or a small `web-e2e` service.

**Tech Stack:** existing stack + `@playwright/test`, Playwright container image, compose profiles.

## Global Constraints

- Plans 1–4 constraints apply. No host Node/npm/browsers; E2E runs in container.
- ARM64 hosts: Playwright image may need amd64 emulation or CI execution — documented caveat, not overcome in code.
- Spec normative: §2.4, §10, §11, §14, §15.

---

### Task 1: Fixture images + expected JSON + contract tests

**Files:**
- Create: `fixtures/receipts/` copies of 7 unique JPEGs from repo root (keep original names):
  - `IMG-20240426-WA0033.jpg` (voucher 214)
  - `IMG-20240615-WA0016.jpg` (181)
  - `IMG-20240909-WA0140.jpg` (154)
  - `IMG-20241126-WA0117.jpg` (240)
  - `IMG-20241207-WA0019.jpg` (202)
  - `1758898088_3bf98d47_IMG-20241210-WA0047.jpg` (164)
  - `1758898270_89382474_IMG-20240402-WA0015.jpg` (340)
- Create: `fixtures/expected/voucher-{340,214,181,154,240,202,164}.json`
- Test: `modules/vouchers/test/fixture-contracts.test.ts`

Expected JSON shape (all 7 filled from spec §1.3):
```json
{
  "agency": "AS AHMED SHARIF & BROS",
  "voucherNo": "214", "voucherDate": "2024-04-26", "supplierName": "TK",
  "items": [
    { "qty": "3.00", "price": "2100.00" },
    { "qty": "2.00", "price": "2100.00" },
    { "qty": "3.00", "price": "1360.00" }
  ],
  "deductions": [
    { "label": "Comm @ ? 4.00 %", "ratePercent": "4.00", "amount": "583.20" },
    { "label": "Less For Damages", "ratePercent": null, "amount": "729.00" },
    { "label": "UnLoading", "ratePercent": null, "amount": "58.40" },
    { "label": "", "ratePercent": null, "amount": "146.00" },
    { "label": "L/F And Cash", "ratePercent": null, "amount": "440.00" }
  ],
  "printed": { "totalQty": "8.00", "grossTotal": "14580.00" },
  "grandTotal": "12624.00",
  "expectedTotals": {
    "totalQty": "8.00", "grossTotal": "14580.00", "deductionsTotal": "1956.60",
    "computedGrandTotal": "12623.40", "roundingDelta": "0.60"
  }
}
```
Fill every fixture with exact lines from spec §1.3 (voucher 340: items 8×1800; deductions 576.00/720.00/55.60/144.00/605.00; printed 14400.00 grand 12299.00; computed 12299.40 delta -0.40. Voucher 181: 4×1400+1×1200; 6800 gross; deductions 272/340/36.50/68/275; grand 5809.00; computed 5808.50 delta 0.50. Voucher 154: 1×1230,1×1100,1×840,1×660; 3830; deductions 153.20/191.50/29.20/38/220; grand 3198.00; computed 3198.10 delta -0.10. Voucher 240: 6×550,2×150; 3600; 144/180/58.40/36/440; grand 2742.00; computed 2741.60 delta 0.40. Voucher 202: 13×920,4×500,6×280; 15640; 625.60/782/167.90/156/1715; grand 12193.00; computed 12193.50 delta -0.50. Voucher 164: 12×680,2×600,4×500; 11360; 454.40/568/131.40/114/1440; grand 8653.00; computed 8652.20 delta 0.80.)

Test:
```ts
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { calculateVoucher } from '../backend/domain';

const dir = path.join(process.cwd(), 'fixtures/expected');
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
describe('fixture contracts', () => {
  it.each(files.map((f) => [f, JSON.parse(readFileSync(path.join(dir, f), 'utf8'))]))('%s matches computed totals', (_name, fx: any) => {
    const calc = calculateVoucher({
      items: fx.items.map((i: any) => ({ qty: i.qty, price: i.price })),
      deductions: fx.deductions, grandTotal: fx.grandTotal, tolerancePaise: 100,
      printed: { totalQty: fx.printed.totalQty, grossTotal: fx.printed.grossTotal },
    });
    expect(calc.derived.totalQty).toBe(fx.expectedTotals.totalQty);
    expect(calc.derived.grossTotal).toBe(fx.expectedTotals.grossTotal);
    expect(calc.derived.deductionsTotal).toBe(fx.expectedTotals.deductionsTotal);
    expect(calc.derived.computedGrandTotal).toBe(fx.expectedTotals.computedGrandTotal);
    expect(calc.derived.roundingDelta).toBe(fx.expectedTotals.roundingDelta);
    expect(calc.warnings.map((w) => w.code)).not.toContain('GRAND_TOTAL_MISMATCH');
    expect(calc.warnings.map((w) => w.code)).not.toContain('ITEM_AMOUNT_ADJUSTED');
  });
});
```
Run compose test `modules/vouchers/test/fixture-contracts.test.ts` → PASS. Commit: `git add fixtures modules/vouchers/test && git commit -m "test(vouchers): freeze seven real receipts as contract fixtures"`

---

### Task 2: E2E stack (Playwright container profile)

**Files:**
- Modify: `docker-compose.test.yml` add `e2e-web` (Vite preview or dev serving built app with API proxy) and `e2e` service under `profiles: ["e2e"]`
- Create: `apps/web/playwright.config.ts`, `apps/web/e2e/flow.spec.ts`, `apps/web/e2e/helpers.ts`
- Modify: `apps/web/package.json` add scripts `e2e:web: "playwright test"` + devDeps `@playwright/test`

Compose e2e design:
```yaml
services:
  e2e-api:
    profiles: ["e2e"]
    build: { context: ., dockerfile: Dockerfile.api, target: dev }
    working_dir: /workspace
    volumes: [".:/workspace", "api_e2e_node_modules:/workspace/node_modules"]
    environment:
      NODE_ENV: test
      PORT: 3000
      DATABASE_URL: postgres://farmer:farmer@test-db:5432/farmer_test
      MIGRATIONS_ROOT: /workspace
      UPLOAD_DIR: /tmp/e2e-uploads
      ENABLED_MODULES: vouchers
      AI_PROVIDER: fake
      LOG_LEVEL: warn
    command: sh -c "npm ci --no-audit --no-fund && npm run dev --workspace @farmer/api"
    depends_on: { test-db: { condition: service_healthy } }
  e2e-web:
    profiles: ["e2e"]
    build: { context: ., dockerfile: Dockerfile.web, target: dev }
    working_dir: /workspace
    volumes: [".:/workspace", "web_e2e_node_modules:/workspace/node_modules"]
    environment: { VITE_API_PROXY_TARGET: http://e2e-api:3000 }
    command: sh -c "npm ci --no-audit --no-fund && npm run dev --workspace @farmer/web -- --host 0.0.0.0 --port 5173"
    ports: ["${E2E_WEB_PORT:-4173}:5173"]
    depends_on: [e2e-api]
  e2e:
    profiles: ["e2e"]
    image: mcr.microsoft.com/playwright:v1.50.1-noble
    working_dir: /workspace
    volumes: [".:/workspace"]
    environment: { E2E_BASE_URL: "http://e2e-web:5173", CI: "1" }
    command: sh -c "npm ci --no-audit --no-fund && npm run e2e --workspace @farmer/web"
    depends_on: [e2e-web, e2e-api]
volumes:
  api_e2e_node_modules:
  web_e2e_node_modules:
```
(Implementation verifies Playwright image tag availability and matches installed `@playwright/test` version.)

`playwright.config.ts`: `testDir: './e2e'`, `use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173', viewport: { width: 390, height: 844 }, trace: 'retain-on-failure' }`, `reporter: 'list'`, `retries: 0`, `timeout: 60000`.

`flow.spec.ts` test cases (single serial spec with clean ordering; DB starts fresh per compose run):
1. Dashboard loads empty state; tap "Scan voucher"/Capture nav.
2. Capture scan: upload fixture receipt JPEG via `setInputFiles('fixtures/receipts/IMG-20240426-WA0033.jpg')`; click Upload & Extract; fake AI returns fixture 214; lands review form populated; accept warning banner (UNLABELED_DEDUCTION); click Confirm & Save → toast, status Confirmed.
3. List shows voucher 214; tap → detail shows image and grand total ₹12,624.00 and computed net; back.
4. Dashboard shows count 1 and grand total matching; Today range includes after selecting.
5. Manual entry flow: navigate `/capture`, choose Manual, fill agent/voucherNo `M-1`/date today/supplier `TK`, item qty 2 price 100, grandTotal 200, Save draft then Confirm; appears in list.
6. Duplicate prevention UI: scan same photo again → error card "already attached" with existing voucher link.

`helpers.ts`: `baseUrl()`; `gotoCapture(page)`; form fill helper. Run: `docker compose -f docker-compose.yml -f docker-compose.test.yml --profile e2e run --rm e2e` → PASS (first run builds; timeouts allowed start_period health). Commit: `git add docker-compose.test.yml apps/web && git commit -m "test(e2e): mobile Playwright flow in container"`

---

### Task 3: Ops docs, backup/restore, deployment matrix

**Files:**
- Create: `docs/operations/backup-restore.md`, `docs/operations/deployment-adaptation.md`, `docs/operations/module-authoring.md`
- Modify: `.env.example` (comments for each var; example `GEMINI_MODEL=` note "verify current model in Google docs")

Docs content requirements:
- Backup:
  1. DB dump: `docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > backup-YYYYMMDD.dump` (verify env expansion inside container; document exact working command tested).
  2. Uploads archive: `docker compose run --rm --no-deps -v "$(pwd)/backups:/backup" api sh -c 'tar czf /backup/uploads-YYYYMMDD.tgz -C /data uploads'` (document portable variants note; verify path quoting on Windows shell; alternative use a small `backup` compose profile service so no host path tricks).
  3. Restore DB: `docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backup.dump` (fresh DB path documented).
  4. Restore uploads tar; restart api; run `/readyz`.
- Deployment matrix: laptop Docker Desktop (Windows WSL2), Linux mini-PC/VPS with `APP_PORT` bound behind TLS reverse proxy, ARM64 caveat for Playwright image, hosted Postgres via `DATABASE_URL` (require matching migrate/backup), future storage interface swap; never expose 8080 directly to public internet without TLS + PIN.
- Module authoring: folder contract, manifest fields, migrations naming, `ENABLED_MODULES`, add to `apps/api/src/moduleRegistry.ts` and frontend registry, no cross-module imports, events list, disable via env/DB, test requirements.

Commit: `git add docs/operations .env.example && git commit -m "docs: operations, backup/restore, deployment and module guides"`

---

### Task 4: Final CI + README + release verification

**Files:**
- Modify: `.github/workflows/ci.yml`
- Rewrite: `README.md`

CI final:
```yaml
name: ci
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Lint, typecheck, unit/integration tests, builds
        run: docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm api-test sh -c "npm ci --no-audit --no-fund && npm run lint && npm run typecheck && npm test && npm run test -w @farmer/web && npm run build -w @farmer/api && npm run build -w @farmer/web"
      - name: E2E
        run: docker compose -f docker-compose.yml -f docker-compose.test.yml --profile e2e run --rm e2e
      - name: Build production images
        run: docker compose build api web
```
README final sections: What it does; Features v1; Prerequisites; Quick start (copy `.env.example` → `.env`, set `POSTGRES_PASSWORD` and optional PIN/SESSION_SECRET, `docker compose up -d --build`, open `http://<host-ip>:8080`, find host IP per OS); Dev workflow; Test/E2E commands; AI setup (Gemini key, `GEMINI_MODEL` check, `AI_PROVIDER=disabled` manual mode); Backup/restore links; Module authoring link; Spec/plans links; Project structure; Troubleshooting (port conflicts change env ports, demo data reset command with warning, logs `docker compose logs -f api`, reset = remove volumes `docker compose down -v` destructive warning).

Release verification run (document output snippets in PR/issue, not repo file unless requested):
1. Fresh copy clone + `.env` → `docker compose up -d --build`; wait healthy (`docker compose ps` shows healthy db/api, web running); `curl` (or browser) `/healthz` → `{"status":"ok"}`, `/readyz` → `{"status":"ready"}`.
2. Full test command above green.
3. E2E green.
4. Acceptance checklist §2.4 walked manually: scan, manual, duplicate, dashboard totals, disable module (`ENABLED_MODULES= docker compose up -d` → `/api/v1/modules` data.modules empty, nav hides vouchers, voucher routes return 404 NOT_FOUND; data preserved and reappears when re-enabled).
5. Check no secrets in git (`git grep -i "gemini_api_key="` shows only env example blank).
Commit: `git add .github README.md docs && git commit -m "docs: final README and CI; chore: release readiness"`.

---

## Plan 5 Acceptance Checklist

- [ ] 7 fixture JSONs verified against domain calculations (all green, no unexpected warnings).
- [ ] E2E mobile flow passes in container profile on fresh test DB with fake AI.
- [ ] Ops docs verified commands work on a Docker host (record evidence).
- [ ] README quick start verified from fresh clone.
- [ ] CI covers lint, typecheck, all tests, web tests/builds, E2E, prod docker builds.
- [ ] Spec deviations (if any) updated in spec addendum; no undocumented behavior.
