# Deployment instructions

Read the [deployment README](README.md) and the [runbooks](../docs/runbooks/) before changing anything here.

- Never hand-edit `toolkit`, `toolkit.lock` or `vendor/toolkit/`; repin from the Toolkit repository (`npm run vendor -- ../PortfolioV7`). `bash deployment/toolkit verify` rejects edited copies. Never call a toolkit installed on the server. `toolkit.conf` is ours.
- Releases, boot reconcile, backups and jobs run only through the pinned `deployment/toolkit`. Scheduled work is a job, backup or maintenance entry in `toolkit.conf`, never a hand-written unit or cron entry. Scripts source `vendor/toolkit/log.sh`.
- Docker project, container, network and volume names carry data: do not rename them. Networks and volumes the stacks need are external, named `portfolio-*` (the only prefix toolkit creates), and created by the deploy, never by hand. `public-network` is shared: Infrastructure's Traefik owns it, and every project on the host is on it, so only the web joins it. Traefik reaches the CMS and Adminer over `portfolio-ops-network`.
- This repository ships no ingress and no analytics stack: Infrastructure's Traefik owns `public-network` and the shared `observability` stack owns Umami. `/stats` on the site routes to the shared Umami (`umami@docker`), `/ops/db` to this stack's Adminer. `MAINTENANCE_AT` and the Cloudflare firewall belong to Infrastructure.
- Production deploys one complete web, CMS, Postgres and Adminer snapshot. Images are referenced by digest; third-party images are pinned by toolkit at staging. The CMS dump hook runs before every production migration.
- `prepare-release.py` packages tracked files of `deployment/` only (no symlinks, no hidden paths). Secrets reach the server only through the private release dotenv.
- Workflow changes follow the [repository standard](https://github.com/H7KZ/Toolkit/tree/main/docs/standard.md): names, inputs, SHA-pinned actions with `# vX.Y.Z`, least-privilege permissions, `timeout-minutes`. Run actionlint before committing.
- Never push or deploy unless asked.
