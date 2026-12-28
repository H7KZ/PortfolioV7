# Backups

Use this to set up, verify or restore backups. Encrypted dumps of the stateful data are written by the pinned toolkit: `producer | zstd | age | rclone` to Backblaze B2 with Object Lock. Objects go to the host's bucket (variable `BACKUP_BUCKET`, shared by every repository on the host) under `portfolio/`. The VPS holds only the age public key and a write-only B2 key. Restores and drills need the age private key and a reader key, kept in GitHub secrets and the owner's password manager.

Toolkit mechanics: <https://github.com/H7KZ/Toolkit/tree/main/docs/backups.md>.

## What is backed up

Declared in [`deployment/backup/components.sh`](../../deployment/backup/components.sh); the schedule (`BACKUP_AT`) and the list path in [`deployment/toolkit.conf`](../../deployment/toolkit.conf).

| Component      | What                                                                                                | Drill                                              |
| -------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `cms-postgres` | `pg_dump -Fc` of the Payload database, from the running `portfolio-postgres-1`                      | `postgres`, image from the production Compose file |
| `cms-uploads`  | tar of `portfolio-uploads-volume`, read by a throwaway container, so it works while the CMS is down | `archive`                                          |

Every run captures both components (every 4 h at :45 UTC, `00/4:45`) into `daily/`, so database and media are taken together; the first run of each UTC Sunday also writes `weekly/`. A size floor per component (`BACKUP_MIN_BYTES`) fails the run when the database or the media volume is empty, so an empty copy never becomes the newest backup; lower it if a real one is ever refused as `output too small`. The drill also asserts that the Payload `payload_migrations` table exists. Backups are staggered at :45 (Infrastructure :55, Ohlidame :15, Kreditozrouti :35). Umami's database is backed up by Infrastructure (it moved there with the shared observability stack); this repository no longer has an `umami-postgres` component.

Not backed up: Traefik certificates (Infrastructure's Traefik owns them), container images (in GHCR), and the pre-migration dumps in `~/portfolio/dumps` (a separate, short-lived safety net for bad migrations).

## How long copies are kept

The privacy page promises that contact messages are deleted after 12 months. Every copy of the database holds them, so every copy has an end:

| Copy                                         | Kept                                 | The number lives in                                                                                             |
| -------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| the message in the CMS                       | 12 months, deleted nightly           | `CONTACT_RETENTION_MONTHS` in [`contact-submissions.ts`](../../apps/cms/src/collections/contact-submissions.ts) |
| `daily/` backups                             | 14 days, then deleted within a day   | `lifecycle_rules` in Infrastructure's `deployment/backup/provision-b2.sh`                                       |
| `weekly/` backups                            | 35 days, then deleted within a day   | the same                                                                                                        |
| `pinned/` backups                            | until you delete them                | nowhere: see below                                                                                              |
| migration dumps in `~/portfolio/dumps`       | 30 days, but always the newest three | [`pre-migrate-dump.sh`](../../deployment/scripts/pre-migrate-dump.sh)                                           |
| `cms_before_restore`, a fetched `cms.pgdump` | until you delete them                | the last step of [the restore](rollback-and-recovery.md#restore-a-dump-into-the-cms-database)                   |

So a message is gone from the backups at most 36 days after it left the CMS. Two copies need you:

- **`pinned/`** has no expiry. When the migration it was taken for is done, delete it in the B2 web console (Object Lock refuses that for the first 14 days).
- **Migration dumps** are cleaned only when a deploy takes a new one. After a year without a deploy, look into the folder: `ls -l ~/portfolio/dumps`.

The bucket follows the script only if it was run after its last change. Check (**laptop**, B2 admin key): `b2 bucket get <the host's bucket>` lists `portfolio/daily/` with 14, `portfolio/weekly/` with 35 and a default retention of 14 days.

## Owner setup (once for all repositories)

1. **Laptop:** the host's bucket and keys (Infrastructure's `deployment/backup/provision-b2.sh setup`), an age key pair (private key off the VPS) and a Healthchecks project, then the Toolkit's `python3 scripts/setup-secrets.py --apply`: it sets this repository's backup and alert secrets ([Secrets and config](secrets-and-config.md)) and creates the checks `portfolio-backup`, `portfolio-backup-freshness` and `portfolio-backup-drill`. Steps: [Toolkit backups guide](https://github.com/H7KZ/Toolkit/tree/main/docs/backups.md#set-up-owner-once-for-all-repositories).
2. **Nothing by hand on the VPS.** **Host Sync** (`host-sync.yml`, also the first job of every deploy) renders `/etc/toolkit/portfolio.env`, installs the units and runs `backup setup`: one full backup, then `toolkit-portfolio-backup.timer` is enabled. A failing first backup fails Host Sync and blocks deploys until fixed.
3. [Backup Verify](../../.github/workflows/backup-verify.yml) checks freshness daily and runs the restore drill weekly on a GitHub runner, never on the VPS. Run it by hand with `check` `freshness`, `drill` or `both`.

## Restore

From a machine with the age private key and a reader key (not the VPS by default), in a checkout of this repository. The machine needs `age`, `rclone` and `zstd` on the PATH (on the VPS `sudo deployment/toolkit backup install-tools` installs pinned ones):

```bash
export TOOLKIT_DIRECT=1 BACKUP_BUCKET=<the host's bucket> BACKUP_B2_KEY_ID=<reader id> BACKUP_B2_KEY=<reader key>   # reads portfolio/
deployment/toolkit backup list cms-postgres
deployment/toolkit backup fetch cms-postgres -o cms.pgdump --identity ~/age.key
deployment/toolkit backup fetch cms-uploads -o cms-uploads.tar --identity ~/age.key
# older: --tier weekly --at 2026-10-18T03:00:00Z, or --version-at TIME; a migration capture: --tier pinned
```

Without `--at` you get the newest object. After a wrong delete that one may already miss the content: pass `--at` with a time before it happened.

Copy both files to the VPS (they are plaintext and hold personal data, so delete them here as well when you are done):

```bash
scp cms.pgdump cms-uploads.tar <deploy user>@<vps>:
```

On a fresh host, follow [Fresh server](fresh-server.md#5-deploy-in-this-order-github) first: its first deploy creates the containers and volumes.

**VPS as deploy user**, first the media, then the database, so no page is rendered without its pictures:

- **`cms-uploads`**: files are written next to the existing ones and replace those with the same name. No restart needed.

  ```bash
  docker exec -i portfolio-cms-1 tar -C /data/media -xf - < ~/cms-uploads.tar && rm ~/cms-uploads.tar
  ```

- **`cms-postgres`**: [restore the dump into a new database and swap the names](rollback-and-recovery.md#restore-a-dump-into-the-cms-database) with `dump=~/cms.pgdump`. The CMS applies pending Payload migrations on start.

Rehearse with `deployment/toolkit backup drill` (needs Docker and `BACKUP_AGE_IDENTITY` as a file path) before you need it.

Moving to another host: capture a final copy on the old one (`deployment/toolkit backup run --pinned`, **VPS as deploy user**, from the checkout) and restore it with `--tier pinned`; the whole-host sequence is Infrastructure's [migrate-host runbook](https://github.com/H7KZ/Infrastructure/tree/main/docs/runbooks/migrate-host.md).

## Verify

- `deployment/toolkit backup list` shows recent objects for both components; `systemctl list-timers 'toolkit-portfolio-*'` lists the backup timer; Healthchecks shows the `portfolio-backup*` pings.
- Backup Verify is green (freshness daily, drill weekly).
- After a restore: sign in to the CMS and open a project with media.
