# Troubleshooting

Use this when a workflow fails or the site misbehaves. Find the symptom, read the cause, apply the fix, then verify. For rolling back see [Rollback and recovery](rollback-and-recovery.md).

Useful first commands (**VPS as deploy user**, from the checkout):

```bash
deployment/toolkit doctor                      # read-only host and repository health
docker ps --format 'table {{.Names}}\t{{.Status}}'
docker logs --tail 100 <container>
sudo journalctl -u 'toolkit-portfolio-*' -n 100 --no-pager
```

## Workflow failures

| Symptom                                                                                | Cause                                                                                | Fix                                                                                                                    |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `Toolkit runner is not installed; run on the VPS: sudo deployment/toolkit install ...` | The loader `/usr/local/libexec/toolkit-run-bundle` is missing                        | [Fresh server step 3](fresh-server.md#3-bootstrap-the-toolkit-vps-once-per-server)                                     |
| `SSH_HOST_FINGERPRINT must pin the verified server key`                                | Secret empty or not `SHA256:...`                                                     | `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256` on the VPS, store the result                              |
| SSH or SCP step fails to connect                                                       | wrong `SSH_HOST`, `SSH_PORT`, `SSH_USER`, key, or a changed host key after a rebuild | check [Secrets and config](secrets-and-config.md); update the fingerprint after a rebuild                              |
| `Missing <NAME>` in "Prepare archive, manifest and private environment"                | the GitHub Environment lacks that secret or variable                                 | add it to the environment of the target ([Secrets and config](secrets-and-config.md))                                  |
| `Unsupported dotenv characters in <NAME>`                                              | the value has `$`, a quote, a backtick, a backslash or a line break                  | regenerate with `openssl rand -base64 32`                                                                              |
| `PROJECT must be prod`                                                                 | wrong `PROJECT` variable for the environment                                         | set `PROJECT=prod` in production                                                                                       |
| `Missing existing image: web:<tag>`                                                    | `mode` `existing` and the tag or digest is not in GHCR                               | use `mode` `reuse` or `build`, or pass correct `digests`                                                               |
| `digests requires existing mode` / `Choose digests or image_tag`                       | conflicting inputs                                                                   | use one of them, with `mode` `existing`                                                                                |
| `shared external network missing; provision its owner first`                           | `public-network` does not exist                                                      | deploy Infrastructure's Traefik first                                                                                  |
| `external volume not owned by repository`                                              | a volume name without the `portfolio-` prefix                                        | rename it in the Compose files (never rename a populated volume without migrating its data)                            |
| `existing CMS database has no container; recover it before migrating`                  | the Postgres volume exists but its container does not                                | restore the container first (redeploy the previous release) or restore the data deliberately; do not delete the volume |
| `existing CMS database must be running for the migration dump`                         | the CMS Postgres is stopped                                                          | `docker start portfolio-postgres-1`, then redeploy                                                                     |
| `release ID already exists; use activate or a new attempt`                             | re-running a finished attempt                                                        | re-run the workflow as a new run, or activate the existing release                                                     |
| health check never passes on activation                                                | a public health URL does not route to this server yet                                | stage instead and activate after DNS, or fix routing                                                                   |

## Site and routing

| Symptom                                                               | Cause                                                                                                                  | Fix                                                                                               |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 404 or "no available server" for a hostname                           | the container is not on `public-network`, is unhealthy, or the router `Host` rule does not match                       | `docker inspect` the container networks and labels; check `DOMAIN`/`CMS_DOMAIN`                   |
| 403 for every unknown host                                            | the catch-all router denying unknown Host headers (expected)                                                           | request the right hostname                                                                        |
| Certificate errors                                                    | Cloudflare SSL mode or Infrastructure's Traefik ACME                                                                   | set the zone to Full (strict) after the first certificate; see Infrastructure's runbooks          |
| Edits in the CMS appear only after five minutes                       | the call to the web failed (`revalidate.` in the CMS log)                                                              | check `REVALIDATE_SECRET` and `REVALIDATE_URLS`                                                   |
| Edits in the CMS do not appear at all                                 | the web cannot read the CMS (`content.refresh_failed` in its log), or HTML is cached at the edge                       | fix what the line names: address, `CMS_READ_API_KEY` or the CMS; HTML must not be edge-cached     |
| `portfolio-web-*` is unhealthy                                        | content or the uploads are missing; see the command below                                                              | same as above; the web fills the gap by itself as soon as the CMS answers                         |
| A document is published but not on the site                           | it has no title in that language (`content.untitled` in the web log)                                                   | fill in the title                                                                                 |
| `content.unpublished` in the web log                                  | a page or layout global was unpublished; the site keeps the text that was published last                               | publish it again                                                                                  |
| `cms.`, `umami.` or `/ops/*` rejects everyone                         | Cloudflare Access policy                                                                                               | fix the Access application                                                                        |
| Tracker missing on the site                                           | `UMAMI_WEBSITE_ID` unset in production, or the shared Umami's `umami@docker` service is not up (`/stats/stats.js` 404) | set the id and redeploy production, or deploy Infrastructure's `observability` target             |
| The web restarts with `Missing or local-only environment variables`   | one of the named secrets is empty or still a local default                                                             | set it in the `production` environment ([Secrets and config](secrets-and-config.md)) and redeploy |
| The console says the content security policy blocked an inline script | something behind the site added it; each page allows only the scripts it was written with                              | turn the feature off in the Cloudflare zone (Bot Fight Mode, Rocket Loader, Web Analytics)        |
| `/.well-known/security.txt` has expired                               | it is valid for one year from the build of the running release                                                         | deploy a new release                                                                              |

What an unhealthy web misses (`missing` names the content, `media` is `false` without the uploads, `ageSeconds` is the age of the content):

```bash
docker exec portfolio-web-1 node -e "fetch('http://127.0.0.1:3000/_internal/health').then(r => r.text()).then(console.log)"
```

## New messages do not arrive

Nothing is lost while the row is in the CMS (Inbox, Contact Submissions): an empty `notifiedAt` means that the notice still waits, and it goes out by itself once the cause is gone. Read the CMS log on the VPS: `docker logs --since 1h portfolio-cms-1 | grep -E 'contact|api_key|site\.'`.

| Symptom                                                                                                               | Cause                                                                                                                   | Fix                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Healthchecks reports `portfolio-contact` down, the log says `contact.notice_failed reason=status_401` or `status_404` | the webhook was deleted or replaced in Discord                                                                          | make a new one and deploy ([Secrets and config](secrets-and-config.md#new-messages-discord-and-the-alarm))                                           |
| the same with `reason=unreachable`, `status_429` or `status_5xx`                                                      | Discord is down or refuses for a while                                                                                  | wait; the job tries every minute. Read the messages in the CMS meanwhile                                                                             |
| `contact.no_webhook` or `contact.no_ping` at the start of the CMS                                                     | the setting is empty in the running release                                                                             | set the secret and deploy                                                                                                                            |
| Healthchecks reports down, the log says `site.not_well web=<address> ...`                                             | a web misses content (`missing`), its uploads (`no_uploads`) or fresh content (`age`), or does not answer (`no_answer`) | the web's own log says why: `docker logs --since 1h portfolio-web-1`, and the same for `-2`; then as for an unhealthy web [above](#site-and-routing) |
| Healthchecks reports down, no `contact.` or `site.` lines at all                                                      | the CMS or its database is down, or the job does not run                                                                | `docker ps`; restart the CMS: `docker restart portfolio-cms-1`                                                                                       |
| Healthchecks is quiet, visitors say the form fails                                                                    | the web refuses or cannot store                                                                                         | `docker logs --since 1h portfolio-web-1`, and the same for `-2`: every refusal is one line `contact.refused status=... reason=...`                   |
| `contact.refused ... reason=cms_status_403`                                                                           | the CMS does not know the web's key, or cannot reach its database                                                       | look for `api_key.` in the CMS log; restart the CMS, which sets the keys again                                                                       |
| `contact.refused ... reason=foreign_origin` for real visitors                                                         | `DOMAIN` is not the address people use                                                                                  | fix the variable and deploy                                                                                                                          |

## Host and schedules

| Symptom                                                                        | Cause                                                                                                            | Fix                                                                                                    |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `doctor` says the control copy is stale, or a deploy says `host is not synced` | the pin, `toolkit.conf` or a referenced script changed since the last Host Sync, or a declared timer is disabled | run **Host Sync**                                                                                      |
| Host Sync: `X is not set` / fails in `backup setup`                            | a backup or alert secret is missing / the first backup failed                                                    | Toolkit `setup-secrets.py --apply`; `journalctl -u toolkit-portfolio-backup.service -n 200` on the VPS |
| Deploy failed: `rolled back automatically to <id>`                             | the candidate failed its health gate; the previous release runs again                                            | nothing to restore; read the logs and fix forward                                                      |
| Backup Verify fails                                                            | no recent objects, wrong reader key, or age identity                                                             | [Backups](backups.md); `systemctl list-timers 'toolkit-portfolio-*'`; timer off: run Host Sync         |
| Containers missing after reboot                                                | reconcile service never enabled or failed                                                                        | [Rollback and recovery](rollback-and-recovery.md#containers-missing-after-a-reboot)                    |

## Verify

After any fix: re-run the failed workflow, confirm `deployment/toolkit doctor` has no `fail`, and load the affected URL through Cloudflare.
