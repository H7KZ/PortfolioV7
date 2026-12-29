# Secrets and config

Use this to create, rotate or audit anything the workflows and the server need. Names only; values never go in Git, in chat or in a workflow log. Generate random values with `openssl rand -base64 32` (**local**), but `POSTGRES_PASSWORD` with `openssl rand -hex 32`: it becomes part of a URL, where `/`, `+`, `@`, `:`, `?`, `#` and `%` have a meaning. The release renderer rejects dollars, backticks, single quotes, backslashes and line breaks in every value.

Repository-level secrets and variables are visible to every environment. Environment-level ones exist only for the selected target; create the GitHub Environment `production` and allow only the branch `main` to deploy to it (**Deployment branches and tags**, **Selected branches and tags**, `main`). Every deploy runs from `main`, so nothing else needs its secrets.

## Repository (GitHub, Settings, Secrets and variables)

| Name                                              | Kind     | Used for                                                                                   |
| ------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------ |
| `SSH_HOST`                                        | secret   | VPS address                                                                                |
| `SSH_PORT`                                        | secret   | VPS SSH port                                                                               |
| `SSH_PRIVATE_KEY`                                 | secret   | key of the deploy user (root-equivalent: treat accordingly)                                |
| `SSH_HOST_FINGERPRINT`                            | secret   | `SHA256:` server key fingerprint from a trusted channel; SSH and SCP refuse any other host |
| `SSH_USER`                                        | variable | the deploy user name                                                                       |
| `BACKUP_BUCKET`                                   | variable | the host's B2 bucket, shared by every repository (objects under `portfolio/`)              |
| `BACKUP_B2_KEY_ID`, `BACKUP_B2_KEY`               | secret   | writer B2 key, rendered onto the VPS by Host Sync only                                     |
| `BACKUP_B2_READER_KEY_ID`, `BACKUP_B2_READER_KEY` | secret   | read-only B2 key for Backup Verify                                                         |
| `BACKUP_AGE_RECIPIENT`                            | secret   | age public key (`age1...`); the VPS encrypts with it                                       |
| `BACKUP_AGE_IDENTITY`                             | secret   | age private key (contents) for the restore drill; never on the VPS                         |
| `HC_PING_KEY`                                     | secret   | Healthchecks ping key: `portfolio-backup`, `-backup-freshness`, `-backup-drill`            |
| `ALERT_DISCORD_WEBHOOK_URL`                       | secret   | failed deploys, rollbacks, Host Sync and failed toolkit units on the VPS                   |

The `BACKUP_*`, `HC_PING_KEY` and `ALERT_DISCORD_WEBHOOK_URL` values are set for every repository at once by the Toolkit's `python3 scripts/setup-secrets.py --apply`; never by hand.

`GITHUB_TOKEN` is automatic: it pushes images to GHCR and logs the VPS into the registry for one deploy.

## Environments

| Environment  | Variables                                                                                                                                                    | Secrets                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `production` | `PROJECT=prod`, `DOMAIN=jankominek.com`, `CMS_DOMAIN=cms.jankominek.com`, `UMAMI_WEBSITE_ID` (the website id in the shared Umami, kept from before the move) | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `PAYLOAD_SECRET`, `PREVIEW_SECRET`, `REVALIDATE_SECRET`, `CMS_READ_API_KEY`, `CMS_CONTACT_API_KEY`, `OPS_BASIC_AUTH`, `DISCORD_WEBHOOK_URL`, `CONTACT_PING_URL` |

The web refuses to start in production when one of its secrets is empty or still a `local-` value from this repository. The CMS refuses without `PAYLOAD_SECRET`, `PREVIEW_SECRET`, `REVALIDATE_SECRET`, its database address, `CMS_URL` or `SITE_URL`. Without the others it starts, because messages are still stored: an empty `DISCORD_WEBHOOK_URL` or `CONTACT_PING_URL` is an error in its log at every start, and with an empty API key the website account keeps the key it has.

When restoring or moving a server keep every value identical. With another `PAYLOAD_SECRET` everyone has to sign in to the CMS again. The site stays up: pages come from the web's stored content, and the CMS gives the two website accounts their keys again when it starts. The database name, user and password are set when Postgres first starts on an empty volume, and a restore does not bring the old ones back.

### Second home of the secrets

GitHub never shows a stored secret again, so it is not a copy. Keep every name of the `production` row above, and the `SSH_*` ones, in the owner's password manager as well, and change both in the same minute. The backup keys and the age private key are there already ([Backups](backups.md)); without them no backup can be read.

Check once, and after every new secret (**local**): each name these print has an entry in the password manager.

```bash
gh secret list --env production && gh variable list --env production
gh secret list && gh variable list
```

If a value is missing there and the server still runs, read it from the running release (**VPS as root**):

```bash
cat /home/deploy/portfolio/versions/production/current/production/.env
```

The mapping from names to the private release dotenv is in [`deployment/prepare-release.py`](../../deployment/prepare-release.py); the pass-through list is in [`.github/workflows/_deploy.yml`](../../.github/workflows/_deploy.yml). A new setting needs both ([Add a service](add-a-service.md)).

## Server (VPS)

| Path                         | Contents                                                                                                                                                                  | Written by                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `/etc/toolkit/portfolio.env` | backup and alert settings: `BACKUP_BUCKET`, `BACKUP_B2_KEY_ID`, `BACKUP_B2_KEY` (writer), `BACKUP_AGE_RECIPIENT`, `HC_PING_KEY`, `ALERT_DISCORD_WEBHOOK_URL` (root, 0600) | Host Sync, from the repository secrets             |
| `/opt/toolkit/portfolio/`    | root-owned control copy of the pinned toolkit and referenced scripts                                                                                                      | Host Sync (`deployment/toolkit install`)           |
| `/home/<deploy>/portfolio/`  | `versions/<target>/` snapshots, `incoming/` (deleted after use), `dumps/`                                                                                                 | deploys                                            |
| `/etc/toolkit/host.conf`     | swap, Docker daemon settings                                                                                                                                              | the host's owner (Infrastructure on a shared host) |

Application runtime secrets live only in the GitHub Environments and in the private, root-owned runtime directory of each snapshot. The apps' local development settings are in `apps/web/.env.example` and `apps/cms/.env.example`.

## Rotate a secret

1. Change it in GitHub (backup and alert values: rerun the Toolkit's `setup-secrets.py --apply`, then Host Sync). 2. Run **Deploy** for the target, `mode` `reuse`, so a new snapshot with the new dotenv goes live. The images are the same, so both web containers restart at the same time and the site is away until one is healthy again; choose a quiet moment. 3. Rolling back restores the old snapshot with its old secrets until you deploy again.

`OPS_BASIC_AUTH` is one or more bcrypt htpasswd entries (`htpasswd -nbB admin '<password>'`, comma-separated, **local**) that Traefik's basic auth requires on every `/ops/*` router (Adminer), on top of Cloudflare Access. The release renderer checks the format and the deploy refuses to start without it.

`CMS_READ_API_KEY` and `CMS_CONTACT_API_KEY` need nothing else: the CMS gives them to its two website accounts at every start and logs `api_key.set role=...` when one changed. While the containers change over, the old key fails for a few seconds; the web repeats a message for 15 seconds. Each of the two roles has one key: the same start ends the key of any other account with the role `reader` or `contact` and logs `api_key.disabled role=... id=...`, so an old key stops working everywhere. A release from before the CMS did this does not set its old keys again after a rollback.

`POSTGRES_PASSWORD` is only read when the database is created, so a new one must also be set in the database:

1. Put the new value into GitHub and the password manager.
2. **VPS as deploy user:** set it in the database. It asks for the value twice. From here until step 3 is done the CMS cannot open new connections, so go on at once.

   ```bash
   docker exec -it portfolio-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\\password"'
   ```

3. Run **Deploy**. A release from before still has the old password: to roll back to it, repeat step 2 with the old value first. If you forget, the run ends red after about four minutes and the newer release comes back by itself; pages stay up meanwhile, but the contact form refuses messages.

## New messages: Discord and the alarm

| Name                  | What it is                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `DISCORD_WEBHOOK_URL` | the webhook of the channel that gets a link to each new message                                           |
| `CONTACT_PING_URL`    | the ping URL of a Healthchecks check; the CMS calls it every minute while no message waits for its notice |

1. Discord: channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL.
2. Healthchecks: Add Check, name `portfolio-contact`, period 1 minute, grace 20 minutes. Under Notification Methods choose email, not Discord: this alarm is for the day Discord does not work. Copy the ping URL (`https://hc-ping.com/...`).
3. Store both as secrets of the GitHub Environment `production` and deploy. The release is refused while one is missing or has the wrong form.
4. Check: within two minutes of the deploy the Healthchecks page shows a ping. Send a message through the form; within a minute Discord shows its link.

## Verify

- A Deploy of each target gets past "Prepare archive, manifest and private environment" without a `Missing <NAME>` error.
- `deployment/toolkit doctor` (**VPS as deploy user**) reports the backup env file with correct permissions and keys.
