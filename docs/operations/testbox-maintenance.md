# Testbox Maintenance — storage, retention, secrets

The testbox is a long-lived integration host. Builds, E2E runs and release tags accumulate in
rootless podman storage and the loopback registry. This runbook covers safe cleanup, tag
retention, data audits, and secret-safe inspection.

## 1. Ground rules

- **Never** run `podman system prune --volumes` (or `down -v`). It would delete
  `devbox_pgdata`, `testbox-uploads`, and `devbox_registrydata`.
- **Never** dump container environment values: `podman inspect … .Config.Env`,
  `podman exec … env`, or `podman logs | grep GEMINI` can expose secrets. Print **names only**:
  ```sh
  podman-remote inspect testbox-app \
    --format '{{range .Config.Env}}{{println (index (split . "=") 0)}}{{end}}'
  ```
- Images are retained for rollback; volumes are retained for data. Cleanup is image/tag only.
- Do not delete `testbox-uploads` or registry volume during routine maintenance.

## 2. Retention policy

Keep the **current** image plus the **previous two release tags** (three total). Example after a
new deploy `<SHA>`:

- `localhost:5000/farmerapp:b828821` (v1.0.3.0, current)
- `localhost:5000/farmerapp:52f9741` (v1.0.3.0 review-fixed)
- `localhost:5000/farmerapp:69df8a1` (v1.0.3.0 initial build)

Everything older may be removed from host storage and the registry. Rollback beyond the retained
set requires rebuilding the image from git.

## 3. Inventory (read-only)

```sh
podman-remote system df
podman-remote images --format '{{.Repository}}:{{.Tag}} | {{.Created}} | {{.Size}}'
podman-remote images --filter dangling=true --format '{{.ID}} {{.Created}} {{.Size}}'
podman-remote volume ls
podman-remote exec devbox-registry sh -c \
  'wget -qO- http://127.0.0.1:5000/v2/farmerapp/tags/list'
podman-remote exec testbox-app sh -c 'du -sh /data/uploads; find /data/uploads -type f | wc -l'
podman-remote exec testbox-app df -h /
```

## 4. Host image cleanup

```sh
# 1) dangling build layers (safe)
podman-remote image prune -f
podman-remote image prune --build-cache -f

# 2) remove obsolete tagged app images and E2E/sanity images by reference
podman-remote images --format '{{.Repository}}:{{.Tag}}' \
  | grep -E 'farmerapp:|farmer-e2e|farmerapp-web' \
  | grep -vE '<retained-current>|<retained-prev1>|<retained-prev2>'
# then remove those exact refs:
podman-remote rmi <ref> [<ref> ...]
```

Do **not** use `image prune -a` until the retention list has been checked; it removes every tag
not used by a running container, including rollback tags. `testbox-app` keeps the current image
alive automatically.

Verify: `podman-remote system df` should show near-zero reclaimable, and `testbox-app` must still
report healthy.

## 5. Registry retention and garbage collection

The local registry (`devbox-registry`, `127.0.0.1:5000` only) has no delete API enabled and no
automatic GC. Stop it, remove obsolete tag directories, garbage-collect untagged blobs, then
start it.

```sh
podman-remote stop devbox-registry

# list tags
podman-remote run --rm -v devbox_registrydata:/var/lib/registry \
  --entrypoint sh docker.io/library/registry:2 -c \
  'ls /var/lib/registry/docker/registry/v2/repositories/farmerapp/_manifests/tags'

# remove every tag except the retained three (edit the case list)
podman-remote run --rm -v devbox_registrydata:/var/lib/registry \
  --entrypoint sh docker.io/library/registry:2 -c \
  'cd /var/lib/registry/docker/registry/v2/repositories/farmerapp/_manifests/tags && \
   for t in *; do case "$t" in <current>|<prev1>|<prev2>) ;; *) rm -rf "$t" ;; esac; done'

# dry-run first, then real GC
podman-remote run --rm -v devbox_registrydata:/var/lib/registry \
  --entrypoint /bin/registry docker.io/library/registry:2 \
  garbage-collect --dry-run /etc/docker/registry/config.yml
podman-remote run --rm -v devbox_registrydata:/var/lib/registry \
  --entrypoint /bin/registry docker.io/library/registry:2 \
  garbage-collect /etc/docker/registry/config.yml

podman-remote start devbox-registry
podman-remote exec devbox-registry sh -c \
  'wget -qO- http://127.0.0.1:5000/v2/farmerapp/tags/list'
```

If GC reports shared blobs still referenced, retained tags remain valid. Do not delete the
registry volume.

## 6. Application data audit (read-only)

```sh
podman-remote exec app-postgres psql -U app_test -d app_test -c "
select 'orphan_images' as check, count(*) from mod_vouchers.images i
 where not exists (select 1 from mod_vouchers.vouchers v where v.image_id = i.id)
   and not exists (select 1 from mod_vouchers.extraction_runs r where r.image_id = i.id);
select 'soft_deleted_vouchers' as check, count(*) from mod_vouchers.vouchers where deleted_at is not null;
select 'images' as check, count(*) from mod_vouchers.images;
select pg_size_pretty(pg_database_size('app_test')) as db_size;"
```

- Compare `images` rows with files in `/data/uploads`; legacy rows without files are expected
  from the pre-volume era (D-054) and already degrade to 404 + “Image unavailable”.
- Soft-deleted vouchers are retained intentionally for audit/undo. Do not purge them without an
  explicit data-retention decision.
- There is no automatic orphan-image cleaner; the current testbox has none.
- Perceptual-hash backfill (after the v1.0.3.0 migration or restored uploads):
  ```sh
  podman exec testbox-app node dist/reindex-phash.js
  podman exec app-postgres psql -U app_test -d app_test -tAc \
    "select count(*) from mod_vouchers.images where phash is null"
  ```
  Idempotent; rows with missing files stay null and are reported by the script.

## 7. Secret hygiene and rotation

- `.env` files must be `0600` and gitignored:
  ```sh
  chmod 600 /workspace/devbox/.env /workspace/testbox/.env /workspace/testbox/app.env
  ```
- The image bakes **no** secrets; `testbox/app.env` is injected at runtime. Runtime env is
  visible to host podman users, which is why inspection must print names only.
- Rotation: update `/workspace/testbox/app.env` (never in chat/logs), then recreate
  `testbox-app` with the runbook command (including `-v testbox-uploads:/data/uploads`) and verify
  one real scan. Old container env disappears on recreation.
- If a key was exposed in a transcript or log, rotate it in the provider console regardless of
  whether the value is committed.
- Secret scan before pushing docs:
  ```sh
  git grep -lE 'AIza[0-9A-Za-z_-]{20,}|AQ\.[0-9A-Za-z_-]{20,}' HEAD
  ```

## 8. Cadence

Run the inventory after every deploy and a full cleanup monthly or after three releases. Keep the
retention set up to date in this document.
