# Backup & Restore

Operational backup for the Farmer App v1 Docker Compose deployment. Covers the two
stateful stores — PostgreSQL (`pgdata` volume) and uploaded receipt images (`uploads`
volume) — plus the environment file (secrets; store separately).

Run everything from the repo root on the production host, with `.env` present and the
stack already running. Commands use `$POSTGRES_USER` / `$POSTGRES_DB` **inside** the db
container, so they follow `.env` changes and never print secrets to the host.

> Safety: never run `docker compose down -v` (deletes volumes). Do not restore a dump
> while the API is writing; stop `api` first. Test restores on a non-production host.

## 1. Back up

```sh
mkdir -p backups

# 1a. Database (custom format, compressed)
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "backups/backup-$(date +%Y%m%d-%H%M).dump"

# 1b. Uploaded images (tar from the api container's /data/uploads volume)
docker compose run --rm --no-deps \
  -v "$(pwd)/backups:/backup" api \
  sh -c 'tar czf "/backup/uploads-$(date +%Y%m%d-%H%M).tgz" -C /data uploads'
```

Notes:
- The `api` prod image runs as the non-root `node` user (uid 1000). On Linux hosts the
  host `backups/` directory must be writable by that uid (e.g. `chown 1000:1000 backups`
  once) or the `tar` write fails. On Docker Desktop (WSL2/macOS) bind mounts are usually
  writable by default.
- Windows PowerShell does not expand `$(pwd)`/`$(date ...)` the same way. Run these from
  Git Bash/WSL, or substitute an explicit path and timestamp.
- If bind-mount path juggling is undesirable, add a small `backup` profile service that
  mounts a `backups` volume, or run the same `tar` command with `podman`/`docker run`
  against the `uploads` volume.

```sh
# 1c. Environment/secrets (never commit; store in a secret manager)
cp .env "backups/.env-$(date +%Y%m%d-%H%M)"
```

Keep the `.dump`, `.tgz`, and `.env` together (same timestamp) for a consistent snapshot.
Move them off-host (encrypted) per your retention policy. There is no in-app scheduler
in v1; use host cron/systemd timers if automated backups are required.

## 2. Restore the database

```sh
docker compose stop api
docker compose exec -T db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  < backups/backup-YYYYMMDD-HHMM.dump
docker compose start api
```

Wait for readiness:

```sh
docker compose ps                 # db healthy, api healthy
curl -fsS "http://127.0.0.1:${APP_PORT:-8080}/readyz"
# {"status":"ready"}
```

For a **fresh host / empty database**, bring up db first, restore, then start the rest:

```sh
docker compose up -d db
# wait until: docker compose ps  shows db healthy
docker compose exec -T db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  < backups/backup-YYYYMMDD-HHMM.dump
docker compose up -d
```

Migrations are forward-only and guarded by checksums. Restoring an older dump then
starting a newer image will run any newer migrations; if an already-applied migration
file was edited, boot intentionally fails the checksum guard — add a new migration
instead of editing an applied one.

## 3. Restore uploaded images

```sh
docker compose run --rm --no-deps \
  -v "$(pwd)/backups:/backup" api \
  sh -c 'rm -rf /data/uploads && tar xzf "/backup/uploads-YYYYMMDD-HHMM.tgz" -C /data'
docker compose restart api
curl -fsS "http://127.0.0.1:${APP_PORT:-8080}/readyz"
```

Image metadata lives in Postgres; restore the database and the uploads archive from the
same snapshot so `images` rows and files stay consistent.

## 4. Verification evidence (this repo, 2026-12-26)

The devbox has no Docker/Compose (see `docs/execution/decisions.md` D-011), so the
equivalent commands were executed with `podman-remote` against real `postgres:16-alpine`:

- `pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc` → 1,524-byte custom dump.
- `pg_restore ... --clean --if-exists` into a fresh `farmer_restore` DB → seeded row
  `id=1, v='ok'` present.
- Uploads tar round-trip (`tar czf` / `tar xzf -C`) → file restored intact.

Re-run the literal `docker compose ...` commands above on a Docker Compose v2.24+ host
before release signoff and record the output in the release notes.
