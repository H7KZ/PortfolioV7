# Fresh server

Use this to take a brand-new Ubuntu 26.04 amd64 VPS from empty to a running jankominek.com, next to Infrastructure (Infrastructure's Traefik owns ports 80/443 and the shared observability stack). It is also the move-to-a-new-VPS path: the last two sections restore data from backup and retire the old server.

Everything after step 4 runs through GitHub Actions; the server only ever receives pinned, immutable releases. Each command says where it runs: **local**, **GitHub**, **VPS as root**, **VPS as deploy user**. Secret and variable names are in [Secrets and config](secrets-and-config.md); values never go in Git or in chat.

## 0. Prerequisite: Infrastructure

This repository ships no Traefik and no analytics. The host must already run Infrastructure's `ingress` (creates `public-network`) and, for `/stats`, its `observability` target (Umami; creates `observability-network`). Deploy those first from the Infrastructure repository. See [Split to own server](split-to-own-server.md) and [ADR 0002](../adr/0002-shared-ingress-and-observability.md).

Skip step 2 and 3 where the server already has Docker, the deploy user and Infrastructure's checkout.

## 1. Accounts and DNS (before touching the server)

1. **Cloudflare**: the zone for `jankominek.com` is active. Create the records below, all proxied (orange cloud). Point them at the new server's IP only when step 8 says so; until then they stay on the old target.

   | Hostname               | Serves                                  | Access            |
   | ---------------------- | --------------------------------------- | ----------------- |
   | `jankominek.com`       | production web and first-party `/stats` | public            |
   | `cms.jankominek.com`   | Payload admin                           | Cloudflare Access |
   | `umami.jankominek.com` | shared Umami dashboard (Infrastructure) | Cloudflare Access |

   Create Cloudflare Access applications for `cms`, `umami` and the path `jankominek.com/ops/*` (Adminer, [Shared services](shared-services.md)) before their DNS records resolve (Zero Trust, Access, Applications, Add, Self-hosted; one application per hostname; an Allow policy for the e-mail addresses of the people who need it). The Payload and Umami logins stay enabled as a second control. Set the zone's SSL mode to Full (strict) once the first certificate exists. HTML must never be cached at the edge; only `/_nuxt/*`, `/media/*` and fonts may be. If the apex is still bound to an old Cloudflare Worker, remove that binding (Custom Domain and Route need different steps) in step 8, not before.

2. **Backblaze B2, age key, Healthchecks**: follow the Toolkit [backup setup](https://github.com/H7KZ/Toolkit/tree/main/docs/backups.md#set-up-a-repository-owner-once). Reuse the existing bucket, keys and age key when moving servers.
3. **GitHub**: repository admin on `H7KZ/PortfolioV7`. GHCR needs no extra account; the workflows log in with `GITHUB_TOKEN`.

## 2. Prepare the host (VPS as root)

```bash
apt-get update && apt-get -y upgrade
apt-get install -y git python3 curl nftables ca-certificates rsync
adduser --disabled-password --gecos '' deploy               # the name you will store in the SSH_USER variable
install -d -m 0700 -o deploy -g deploy /home/deploy/.ssh
echo '<deploy public key>' > /home/deploy/.ssh/authorized_keys
chown deploy: /home/deploy/.ssh/authorized_keys && chmod 0600 /home/deploy/.ssh/authorized_keys
```

Install Docker Engine and Compose from Docker's official apt repository:

```bash
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
usermod -aG docker deploy
```

Harden SSH (key-only) and keep a second session open while you test it. Step 3 still needs root: switch root login off after it, and only when another way to root is left, such as the provider's console. Record the host key fingerprint for the `SSH_HOST_FINGERPRINT` secret:

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256
```

Host tuning (swap, Docker `live-restore` and bounded logs, held Docker packages) is declared by the host's owner (Infrastructure on a shared host): [Toolkit host guide](https://github.com/H7KZ/Toolkit/tree/main/docs/host.md).

## 3. Bootstrap the toolkit (VPS, once per server)

The server never needs a global toolkit. A checkout of this repository supplies the pinned release that installs the loader, the control copy and the systemd units.

**VPS as deploy user:**

```bash
git clone https://github.com/H7KZ/PortfolioV7.git ~/portfolio-checkout
cd ~/portfolio-checkout && bash deployment/toolkit verify
```

**VPS as root** (or `sudo`), from the same directory:

```bash
cd /home/deploy/portfolio-checkout
deployment/toolkit install --deploy-user deploy
```

This installs `/usr/local/libexec/toolkit-run-bundle` and the deploy user's single sudo rule, which every workflow needs. From then on **Host Sync** owns the host side ([Deploy and release](deploy-and-release.md#host-sync)): `/opt/toolkit/portfolio/`, `/etc/toolkit/portfolio.env` rendered from GitHub secrets, and the units from `deployment/toolkit.conf`, enabled (the backup timer after one successful backup). The deploy key is root-equivalent; protect it accordingly. Mechanics: [Toolkit host guide](https://github.com/H7KZ/Toolkit/tree/main/docs/host.md).

## 4. GitHub secrets, variables, environments (GitHub)

Create the repository secrets and variables (the backup and alert ones come from the Toolkit's `scripts/setup-secrets.py --apply`), then the environment `production`, with the values listed in [Secrets and config](secrets-and-config.md). Allow only the branch `main` to deploy to that environment.

When moving or rebuilding a server, change only `SSH_HOST`, `SSH_PORT` and `SSH_HOST_FINGERPRINT`, now: the next step deploys to the server they name. The old server keeps serving until the DNS cutover, but no workflow reaches it any more. Every application secret stays the same. GitHub never shows a stored secret; if one has to be entered again, take it from [its second home](secrets-and-config.md#second-home-of-the-secrets).

## 5. Deploy in this order (GitHub)

Run each workflow from the Actions tab and wait for it to finish before the next.

1. **Host Sync** (`host-sync.yml`). Deploy runs it too; alone first, it surfaces missing secrets early.
2. **Deploy** with `environment` `production`. Builds web and CMS images and starts Postgres, CMS, web and Adminer. **On an empty server this run ends red, and that is expected**: the web stays `unhealthy` until the CMS has content, because it has nothing to show. After about four minutes the run stops with `docker failed (exit 1); private diagnostic: ...`. On the server `docker ps` must then show the two web containers `unhealthy` and all others `healthy`; anything else is a real problem ([Troubleshooting](troubleshooting.md)). The containers keep running. Note the release ID from the run summary.
3. Fill the CMS: [step 6](#6-fill-the-cms). The web then turns healthy by itself within two minutes.
4. **Rollback** with `operation` `activate` and `release_id` that ID. It must end green. Only now does the server have a `current` release, so only now do the boot reconcile and the backup before each deploy work.

The check asks this server's own Traefik under the real hostname, so DNS does not have to point here yet. The certificate must be valid: Infrastructure's Traefik gets it through Cloudflare's DNS, also before the cutover.

All `portfolio-*` networks and volumes are created by these deploys from the resolved Compose model, never by hand. Only `public-network` is shared: Infrastructure's Traefik creates it and must be deployed first.

## 6. Fill the CMS

- **A moved or rebuilt server:** restore the media and the database from the encrypted backups: [Backups: restore](backups.md#restore). Until that is done the backup schedule of the new server reports failures (`output too small`), because it refuses to store the empty database and volume. In the database part skip the command that carries over newer messages.
- **A first-ever install:** [V6 content import](content-import.md), which also creates the API-key users the web signs in with, then the [V7 content seed](v7-content-seed.md).

Then go back to step 5, point 4.

## 7. Initialize and enable

1. Sign in at `https://cms.jankominek.com/admin` (on a moved server after step 8).
2. Umami: the website id is kept in the shared Umami; set it as the `production` environment variable `UMAMI_WEBSITE_ID` (a restored or merged Umami already has it) and redeploy production so the web emits the tracker.
3. Host Sync already enabled boot reconcile and, after one successful backup, the backup timer ([Backups](backups.md#owner-setup-once-for-all-repositories)). Confirm with `deployment/toolkit doctor` (**VPS as deploy user**), then dispatch Backup Verify with `check` `both`.

## 8. Cut over DNS (moves only)

1. Lower the TTL of the records from step 1 a day ahead (proxied records are already short-lived).
2. Stop the CMS on the old server so nothing is written any more (`docker stop portfolio-cms-1`; its site stays up, its contact form does not), capture a final copy there (`deployment/toolkit backup run --pinned`, both **old VPS as deploy user**, from the checkout) and restore it to the new one (step 6, `--tier pinned`) so the data is current. Moving every repository of a shared host follows Infrastructure's [migrate-host runbook](https://github.com/H7KZ/Infrastructure/tree/main/docs/runbooks/migrate-host.md).
3. Point the proxied records at the new server's IP. Check the apex, `/cs`, `/media`, `/stats/stats.js`, a contact-form submission, CMS save then page refresh, and the protected hostnames and `/ops/db` through Cloudflare. Direct requests to the VPS may be rejected by the origin firewall; test through the proxy.
4. Prove once more that the pipeline reaches the new host: **Rollback** with `environment` `production`, `operation` `reconcile` ([Rollback and recovery](rollback-and-recovery.md#reconcile)).

## 9. Decommission the old VPS

Wait until the new server has served traffic and one scheduled backup plus the weekly drill have passed, then (**old VPS as root**):

```bash
systemctl list-timers 'toolkit-portfolio-*'
systemctl disable --now toolkit-portfolio-backup.timer
systemctl disable toolkit-portfolio-reconcile.service
docker ps --format '{{.Names}}' | grep '^portfolio-' | xargs -r docker stop
```

1. The commands above stop the schedules and the old containers. Keep the server powered but idle for a few days as a fallback.
2. Revoke what the old host held: its B2 writer key (create a new one for the new host's `/etc/toolkit/portfolio.env`), its deploy key in GitHub if separate, and the Cloudflare token if it was host-specific.
3. Take a final provider-level snapshot if you want one, then delete the server. If it was a shared host, remove only this repository's resources: containers `portfolio-*`, then volumes `portfolio-*-volume` and networks `portfolio-*-network`, after confirming the restore is good. Then its files, which hold every contact message and all secrets: `rm -rf /home/deploy/portfolio /opt/toolkit/portfolio /etc/toolkit/portfolio.env`, and any dump that somebody fetched to the home folder (`ls /home/deploy/*.pgdump`). This cannot be undone. Never prune the host.

## Verify

- Actions: Host Sync green, then Rollback with `activate` green (the first Deploy is red, step 5).
- **VPS as deploy user:** `deployment/toolkit doctor` reports no `fail`; `docker ps` shows `portfolio-web-1`, `portfolio-cms-1`, `portfolio-postgres-1` and `portfolio-adminer-1` healthy.
- `https://jankominek.com/` loads, `/stats/stats.js` is served, a CMS edit appears on the site after a refresh.
- Backup Verify (freshness, then drill) is green in Actions.
- Reboot rehearsal: `sudo reboot`, then `systemctl status toolkit-portfolio-reconcile.service` is `active (exited)` and all containers are back.
