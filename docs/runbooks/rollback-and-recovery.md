# Rollback and recovery

Use this when a release misbehaves, a staged release must go live, containers did not come back after a reboot, or data must be restored. A deploy whose health gate fails needs none of it, unless it brought a migration: the toolkit already re-applied `current` and the run failed and alerted Discord, but the database keeps the newer schema. Then follow [After a failed deploy with a migration](#after-a-failed-deploy-with-a-migration). For a lost server use [Fresh server](fresh-server.md) and [Backups](backups.md).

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

### Roll back across a migration

The database keeps the newer schema, and an older release may not be able to read it. Look before you roll back (**local**):

```bash
older=v<older release> newer=v<newer release>
git fetch --tags
git log -1 --format="older %h" "$older" && git log -1 --format="newer %h" "$newer" && git diff --name-only "$older" "$newer" -- 'apps/cms/src/migrations/*.ts' ':!apps/cms/src/migrations/index.ts' | while read -r file; do
  echo "$file"
  git show "$newer:$file" | sed '/function down/,$d' | grep -E 'DROP (COLUMN|TABLE)|RENAME|SET DATA TYPE|SET NOT NULL' || true
done
```

It starts with one line for each release. An error there means that the name is wrong and says nothing about the migrations. A release that failed, was activated after `stage` or came from a repeated run has no tag of its own: use the commit from the summary of its run.

**It prints nothing else:** roll back as above, nothing else to do.

**It prints only file names after that:** the older CMS works on the newer schema, but it does not know the newer fields, so **every save in the CMS silently drops them from the saved document**.

1. Stop editing in the CMS, and tell everyone who edits, until the newer release runs again. Contact messages may keep coming.
2. Roll back as above. Do not run `payload migrate:down`: it deletes the newer columns with their content, and it does not run for every migration.
3. Go forward again: **Deploy** the fix, or Rollback with `operation` `activate` and `release_id` the newer release. The newest three releases stay on the host, so do it before three more deploys.
4. Somebody saved in between? Once the newer release runs, open that document in the CMS, **Versions**, and restore the last version from before the rollback. Media, redirects and users have no versions; enter their newer fields again.

**It prints a statement below a file name:** the older release cannot read this database. A Rollback alone ends red: the site answers with errors for about three minutes, then the toolkit brings the newer release back by itself. The database has to go back too. The site stays up from its stored content, only the contact form is down:

1. Load the dump that the deploy of the newer release took before it migrated, stop the CMS, carry over the messages and swap: the first three commands of [the restore](#restore-a-dump-into-the-cms-database). **Leave the CMS stopped**, or the newer one migrates the database again.
2. Roll back as above, at once. It starts the older CMS.
3. CMS edits made after that deploy are in `cms_before_restore`. Going forward again needs nothing special: the newer CMS migrates when it starts. Look through **Messages** once afterwards: a migration that brings a new way of sending notices counts the messages from before it as announced.

### After a failed deploy with a migration

The toolkit went back to `current` by itself, so do not run a rollback: `previous` is one release older than that.

1. Run the check above with `older` = the current release and `newer` = the commit of the failed run.
2. It prints no statement: there is nothing to restore. Fix forward, and when it named files, do not edit in the CMS until the fixed release runs.
3. It prints a statement: [restore the dump](#restore-a-dump-into-the-cms-database) of the **first** deploy that brought the migration. A repeated run took its dump after the migration, so that one changes nothing.
4. End with **Rollback**, `operation` `reconcile`. It starts the CMS, puts every container on the current release and waits until they are healthy, also when the automatic way back had failed.

### Activate a staged release

A **Deploy** with `operation` `stage` printed a release ID. Run Rollback with `operation` `activate` and that ID. `activate` takes a backup first and stops when that fails; `rollback` with the same ID goes live without one ([the backup refuses a deploy](troubleshooting.md#a-deploy-stops-because-the-backup-failed)).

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

Every production deploy dumps the CMS database first. An image rollback does not undo schema migrations. If a migration damaged data, the way back is the dump that the bad deploy itself took just before it migrated, together with [a rollback](#roll-back-across-a-migration): the CMS applies its pending migrations when it starts, so the newer one must not start on the restored database. The file name holds its UTC time; list them with `ls -1t ~/portfolio/dumps/*.dump | head`. Dumps older than 30 days are gone, except the newest three ([how long copies live](backups.md#how-long-copies-are-kept)).

### Restore a dump into the CMS database

Restore into a new database and swap the names. Do not use `pg_restore --clean` on the live database: tables that a newer migration added reference the older ones, so its drops fail and leave a mix of both states.

**VPS as deploy user.** Load the dump next to the live database. The site stays up, and a damaged dump stops here:

```bash
dump=~/portfolio/dumps/<file>.dump      # or ~/cms.pgdump from a backup
docker exec portfolio-postgres-1 sh -c 'createdb -U "$POSTGRES_USER" cms_restore'
docker exec -i portfolio-postgres-1 sh -c 'pg_restore -U "$POSTGRES_USER" -d cms_restore --no-owner --exit-on-error' < "$dump"
```

Only when that printed no error, stop the CMS (the contact form is down from here until it runs again) and carry over the contact messages that are newer than the dump. Skip the second command on a rebuilt server, which has none. Columns that the dump does not know are left out:

```bash
docker stop portfolio-cms-1
docker exec -i portfolio-postgres-1 bash -s <<'SH'
set -euo pipefail
query() { psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -XAtqc "$2"; }
columns=$(query cms_restore "select string_agg(quote_ident(column_name), ', ') from information_schema.columns where table_name = 'contact_submissions'")
{
  echo 'create temp table newer (like contact_submissions);'
  echo "copy newer ($columns) from stdin;"
  query "$POSTGRES_DB" "copy (select $columns from contact_submissions) to stdout"
  printf '%s\n' '\.'
  echo "insert into contact_submissions ($columns) select $columns from newer on conflict do nothing;"
  echo "select setval(pg_get_serial_sequence('contact_submissions', 'id'), max(id)) from contact_submissions;"
} | psql -q -1 -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d cms_restore >/dev/null
echo 'messages carried over'
SH
```

Swap the two databases. CMS edits made after the dump stay behind in `cms_before_restore`:

```bash
docker exec -i portfolio-postgres-1 sh -c 'psql -v ON_ERROR_STOP=1 -v db="$POSTGRES_DB" -U "$POSTGRES_USER" -d postgres' <<'SQL'
BEGIN;
ALTER DATABASE :"db" RENAME TO cms_before_restore;
ALTER DATABASE cms_restore RENAME TO :"db";
COMMIT;
SQL
```

Start the CMS. As a part of a rollback leave it stopped and run the Rollback now:

```bash
docker start portfolio-cms-1
```

`is being accessed by other users` means Adminer or a backup is connected; close it and repeat the swap. `already exists` means an earlier restore left `cms_before_restore` behind: check whether you still need it, remove it and repeat. After any error nothing was swapped; start the CMS and it runs on the old data. The site shows the restored content within five minutes after the CMS is healthy; the web needs no restart.

Check the site and the CMS, and copy the edits you still need out of `cms_before_restore` (Adminer opens it with the same sign-in). A message somebody asked you to delete after the dump was taken is back: delete it again. Then remove the old database and, if the dump came from a backup, its plaintext copy. This cannot be undone:

```bash
docker exec portfolio-postgres-1 sh -c 'dropdb -U "$POSTGRES_USER" cms_before_restore'
rm -f ~/cms.pgdump
```

After a failed load, remove `cms_restore` the same way.

These dumps protect against a bad migration on the same host, not against host loss; use [Backups](backups.md) for that.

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

- **Rollback drill** (quarterly, and after toolkit changes): only while [the check for migrations](#roll-back-across-a-migration) between `previous` and `current` prints nothing; otherwise wait until two releases without a migration in between are on the host. On production (staged copy, or in a quiet window), Rollback with `release_id` `previous`, then `operation` `activate` back to the newer release; both green.
- **Reboot drill** (after host changes): reboot the host; every container of `current` comes back and `doctor` is clean.
