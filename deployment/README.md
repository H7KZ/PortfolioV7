# Deployment

Everything that ships this repository to a server: Compose stacks per target, the pinned toolkit and its integration, hooks and backups. Operating procedures are in the [runbooks](../docs/runbooks/); this page maps the files.

## Layout

| Path                                         | What                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `toolkit`, `toolkit.lock`, `vendor/toolkit/` | managed copy of the pinned toolkit release; never edit, repin from the Toolkit repository        |
| `toolkit.conf`                               | this repository's integration: slug `portfolio`, release targets, backups, jobs, host singletons |
| `production/`                                | web, CMS, Postgres, Adminer (project `portfolio`)                                                |
| `backup/`                                    | `components.sh`: what to back up and how to drill it ([runbook](../docs/runbooks/backups.md))    |
| `scripts/pre-migrate-dump.sh`                | production prepare hook: dumps the CMS database before a migration, deletes dumps after 30 days  |
| `prepare-release.py`                         | renders the private dotenv, manifest and archive for a target (called by `_deploy.yml`)          |
| `release-notes.py`                           | GitHub Release notes from Conventional Commits (called by `deploy.yml` job `release`)            |

Each target directory holds `networks.yml`, `volumes.yml` and `docker-compose.<target>.yml`; toolkit merges them.

## Targets

| Target       | Toolkit environment | Compose project | Root on the VPS                   | Workflow |
| ------------ | ------------------- | --------------- | --------------------------------- | -------- |
| `production` | `production`        | `portfolio`     | `~/portfolio/versions/production` | Deploy   |

## Networks and volumes

All networks and volumes are external with fixed names and are created by the toolkit during the deploy that first needs them. Toolkit creates only names starting with the slug `portfolio-`: `portfolio-cms-network`, `portfolio-internal-network`, `portfolio-postgres-volume`, `portfolio-uploads-volume`, `portfolio-content-volume` (the web's copy of the published content; needs no backup), and `portfolio-ops-network` when it is missing. Normally Infrastructure's Traefik created that one before, because it joins it to reach the CMS and Adminer. `public-network` is the one shared name: Infrastructure's Traefik creates it. Renaming a populated volume orphans its data.

## Host singletons

`MAINTENANCE_AT` and the Cloudflare origin firewall belong to the repository that owns ingress on the host: Infrastructure. This repository declares neither.

## Local checks

```bash
bash deployment/toolkit verify                       # pinned toolkit intact
python3 scripts/check-doc-links.py                   # documentation links
bash -n deployment/backup/components.sh              # syntax
docker compose --project-directory deployment --env-file <dummy.env> \
  -f deployment/<target>/networks.yml -f deployment/<target>/volumes.yml \
  -f deployment/<target>/docker-compose.<target>.yml config -q
```

Docs: [documentation index](../docs/README.md). Toolkit docs: <https://github.com/H7KZ/Toolkit/tree/main/docs>.
