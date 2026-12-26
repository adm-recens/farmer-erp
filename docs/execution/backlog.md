# Execution Backlog

Out-of-scope findings, minor review items, and ideas discovered during execution. Do not expand current task scope; add here.

Format: `- [ ] <ID/source> — <description> (added YYYY-MM-DD, task <ID>)`

## Open
- [ ] P1-T01-M1 — `apps/api/build.mjs` sets `packages: 'external'`; may fail to resolve workspace TS sources (`@farmer/core`/`@farmer/shared` main→`./src/index.ts`) at runtime once `src/` exists. Revisit/bundle during P1-T10 build verification. (added 2026-12-26, task P1-T01)
- [ ] P1-T03-M1 — `packages/shared/src/dates.ts:18` destructures `iso.split('-')` under `noUncheckedIndexedAccess`; safe because `isValidIsoDate` precedes it, but a non-null assertion or explicit guard would document the invariant. (added 2026-12-26, task P1-T03)

## Closed / Duplicate / Won't do
- (none yet)
