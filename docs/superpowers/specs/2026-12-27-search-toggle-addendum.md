# Search toggle addendum (v1.0.1.1, retroactive record)

- Date: 2026-12-27
- Decision: `D-062`
- Applies to: core settings, vouchers list query, web Settings/Dashboard/Vouchers
- Versioning: recorded under `[1.0.1.1]` in `CHANGELOG.md`; `VERSION` remains `1.0.2.8`; no tag.

## Normative changes

1. **Setting**
   - `CoreSettings` gains `searchEnabled: boolean`, default `true`.
   - Persisted under `core.settings` key `search_enabled` (JSONB boolean). No schema migration.
   - `GET /api/v1/settings` returns it. `PATCH /api/v1/settings` accepts a partial object with a
     boolean `searchEnabled`; other types are rejected with `400 VALIDATION_ERROR`.

2. **Vouchers list API**
   - When `searchEnabled` is `false`, `GET /api/v1/vouchers` ignores the `q` parameter (still
     validates it) and returns unfiltered results subject to the other filters.
   - `GET /api/v1/vouchers/summary` is unchanged (it has no free-text `q`).

3. **Web**
   - Settings → Preferences renders an `Enable search` switch with the description
     `Show free-text search on Dashboard and Vouchers.`, saved with the existing form.
   - Dashboard and Vouchers hide their search boxes while the setting is disabled and clear any
     active local/URL search. Vouchers never sends `q` while disabled.
   - While settings are loading, search stays inactive; on settings error the app falls back to
     the default (enabled) so an unavailable settings endpoint does not lock the UI.

4. **Version/history**
   - The change is recorded retroactively as v1.0.1.1 because it belongs to the 1.0.1 feature
     line. It does not create a new tag and does not change `VERSION`, `README`, or the running
     version badge.
