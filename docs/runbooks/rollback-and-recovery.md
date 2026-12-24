# Rollback and recovery

Use this when a release misbehaves, a staged release must go live, containers did not come back after a reboot, or data must be restored. A deploy whose health gate fails needs none of it: the toolkit already re-applied `current` and the run failed and alerted Discord. For a lost server use [Fresh server](fresh-server.md) and [Backups](backups.md).

A release is an immutable snapshot under `~/portfolio/versions/<target>/<release-id>/` on the VPS, with `current` and `previous` pointers. Rollback switches pointers and containers to a stored snapshot; it never rebuilds, never renders new secrets and never touches data. It restores that snapshot's Compose model, pinned image digests and private environment exactly as they were.

## Roll back a release (GitHub)

Run **Rollback**:

| Input         | Value                                                                         |
| ------------- | ----------------------------------------------------------------------------- |
| `environment` | `production`                                                                  |
| `ref`         | a revision whose pinned toolkit runs it; blank = workflow ref                 |
| `operation`   | `rollback`                                                                    |
| `release_id`  | `previous` (default), `current`, or a release version such as `2026.10.25-31` |

The whole target's snapshot is restored, including the web and CMS together in production. Images of the newest three snapshots plus `current` and `previous` stay on the host, so a rollback pulls nothing; Cleanup Registry protects every digest a retained snapshot references. Rollback needs no Host Sync and alerts Discord when it fails.

### Activate a staged release

A **Deploy** with `operation` `stage` printed a release ID. Run Rollback with `operation` `activate` and that ID.

### Reconcile

`operation` `reconcile` brings back the current snapshot: it starts its containers and recreates application containers whose image or configuration drifted (Postgres is never recreated), then waits for health; it ignores `release_id`. Use it after a host reboot problem or a manually stopped container.

## The same from the VPS (VPS as deploy user)

Use this when GitHub is unavailable. From a trusted checkout of this repository (for example `~/portfolio-checkout`, after `git pull`):

```bash
bash deployment/toolkit verify
deployment/toolkit release rollback production           # to previous
deployment/toolkit release rollback production --release-id <id>
deployment/toolkit release activate production --release-id <id>
deployment/toolkit reconcile production
deployment/toolkit doctor
```

Use these commands for a specific `--release-id`. The toolkit takes its locks itself; never wrap these commands in another lock.

## Restore a CMS migration dump

Every production deploy dumps the CMS database first. An image rollback does not undo schema migrations. If a migration damaged data, roll the release back first, because the CMS applies its pending migrations when it starts, then restore the dump that the bad deploy itself took just before it migrated, as described next. The file name holds its UTC time; list them with `ls -1t ~/portfolio/dumps/*.dump | head`.

### Restore a dump into the CMS database

Restore into a new database and swap the names. Do not use `pg_restore --clean` on the live database: tables that a newer migration added reference the older ones, so its drops fail and leave a mix of both states.

**VPS as deploy user.** Load the dump next to the live database. The site stays up, and a damaged dump stops here:

```bash
docker exec portfolio-postgres-1 sh -c 'createdb -U "$POSTGRES_USER" cms_restore'
docker exec -i portfolio-postgres-1 sh -c 'pg_restore -U "$POSTGRES_USER" -d cms_restore --no-owner --exit-on-error' < ~/portfolio/dumps/<file>.dump
```

Only when that printed no error, swap the two. Contact messages and CMS edits made after the dump stay behind in `cms_before_restore`:

```bash
docker stop portfolio-cms-1
docker exec -i portfolio-postgres-1 sh -c 'psql -v ON_ERROR_STOP=1 -v db="$POSTGRES_DB" -U "$POSTGRES_USER" -d postgres' <<'SQL'
BEGIN;
ALTER DATABASE :"db" RENAME TO cms_before_restore;
ALTER DATABASE cms_restore RENAME TO :"db";
COMMIT;
SQL
docker start portfolio-cms-1
```

`is being accessed by other users` means Adminer or a backup is connected; close it and repeat the swap. `already exists` means an earlier restore left `cms_before_restore` behind: check whether you still need it, remove it and repeat. After any error nothing was swapped, and the CMS still runs on the old data. When the CMS is healthy, restart the web containers one at a time so they drop cached content: `docker restart portfolio-web-1`, wait until it is healthy, then `portfolio-web-2`.

Check the site and the CMS, and copy the newer messages and edits you need out of `cms_before_restore`. Then remove it; this cannot be undone: `docker exec portfolio-postgres-1 sh -c 'dropdb -U "$POSTGRES_USER" cms_before_restore'`. After a failed load, remove `cms_restore` the same way.

These dumps protect against a bad migration on the same host, not against host loss; use [Backups](backups.md) for that. Delete a dump only after checking that no retained snapshot or recovery plan needs it.

## Containers missing after a reboot

`toolkit-portfolio-reconcile.service` (enabled by Host Sync) reconciles each current snapshot at boot and alerts Discord when it fails. If it is disabled or failed:

```bash
systemctl status toolkit-portfolio-reconcile.service           # VPS as root
journalctl -u toolkit-portfolio-reconcile.service -n 100 --no-pager
deployment/toolkit reconcile production  # VPS as deploy user, from the checkout
```

A missing `current` pointer is skipped; a corrupt or legacy pointer fails visibly and needs a fresh `deploy` or `stage` + `activate`.

## Restore from backup

Database or media loss, a wrong delete, or a rebuilt server: [Backups: restore](backups.md#restore). Total server loss: [Fresh server](fresh-server.md), then its restore step.

## Verify

- `ls -l ~/portfolio/versions/<target>/current` points to the intended release ID.
- `docker ps` shows the target's containers healthy; the public URL and a CMS save-and-refresh work.
- `deployment/toolkit doctor` has no `fail`.

## Drills

- **Rollback drill** (quarterly, and after toolkit changes): on production (staged copy, or in a quiet window), Rollback with `release_id` `previous`, then `operation` `activate` back to the newer release; both green.
- **Reboot drill** (after host changes): reboot the host; every container of `current` comes back and `doctor` is clean.
