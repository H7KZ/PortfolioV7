# PortfolioV7

jankominek.com. Nuxt 4 (SSR) site, Payload 3 CMS. Everything a visitor reads lives in the CMS; editing content never needs a deploy. Analytics is the shared Umami of Infrastructure's observability stack.

| Host                    | What                                         | Access            |
| ----------------------- | -------------------------------------------- | ----------------- |
| `jankominek.com`        | `apps/web` production                        | public            |
| `cms.jankominek.com`    | `apps/cms` Payload admin + API (one, global) | Cloudflare Access |
| `umami.jankominek.com`  | shared Umami dashboard (Infrastructure)      | Cloudflare Access |
| `jankominek.com/ops/db` | Adminer for the production Postgres          | Cloudflare Access |

Start with the [documentation index](docs/README.md).

```
Cloudflare (proxied; Access on cms., umami., /ops/*) -> Traefik -> web (public-network), cms and adminer (portfolio-ops-network); /stats -> shared Umami
web -> cms over portfolio-cms-network (REST, API keys); cms saves call web /_internal/revalidate
```

The site and CMS are one deployable unit: production runs web, CMS and Postgres. There is no deployed development environment; work locally ([Local development](#local-development)). Traefik, the shared Umami and the rest of the observability stack belong to Infrastructure; see [Shared services](docs/runbooks/shared-services.md).

## Layout

```
apps/web          Nuxt site (port 45173)
apps/cms          Payload CMS on Next (port 43000), migrations, V6 import script
packages/content  generated Payload types + contact form schema shared by both
deployment/       compose stack (production), pinned toolkit and toolkit.conf, backup components
.github/workflows verify, deploy, host-sync, rollback, backup-verify, registry-cleanup
docs/             runbooks and ADRs
```

## Local development

```bash
pnpm install
docker compose -f docker-compose.local.yml up -d
pnpm setup:local
cp apps/web/.env.example apps/web/.env
pnpm dev
```

- Site: http://localhost:45173, CMS: http://localhost:43000/admin. `setup:local` prints the sign-in.
- `setup:local` turns an empty database into the full site: tables, the admin and the two API-key users, starting content (`docs/redesign/content/base`), then the V7 copy and images. Run it again after a pull to get new migrations and copy. It refuses a database it did not create, so it can never write to production through a tunnel.
- A second copy next to the first: set `LOCAL_POSTGRES_NAME`, `LOCAL_POSTGRES_PORT`, `LOCAL_POSTGRES_DIR` and `COMPOSE_PROJECT_NAME` for the database, `DATABASE_URI`, `MEDIA_DIR`, `CMS_URL`, `SITE_URL` and `REVALIDATE_URLS` for the CMS, `NUXT_MEDIA_DIR` (the same folder) and `NUXT_CONTENT_DIR` for the web, and give both apps their own ports.
- Schema change: edit a collection or global, then `pnpm --filter @portfolio/cms run generate:types` and `pnpm --filter @portfolio/cms run migrate:create <name>`. Production applies pending migrations when the cms starts.
- Checks: `pnpm verify` (type-check + lint), `pnpm test:unit` and `pnpm format:check`.

## Content flow

- The web keeps every published CMS answer in memory and in `NUXT_CONTENT_DIR`, and pages read only that. So the site stays complete while the CMS or its database is down, also after a restart ([ADR 0003](docs/adr/0003-content-store.md)).
- Saving in the CMS POSTs to `/_internal/revalidate` on every web (`REVALIDATE_URLS`). The edit is on the site about two seconds later. A missed call, a restored database or a change by SQL is picked up within five minutes. A draft that saves itself calls nobody.
- Drafts: the Preview button signs a one-hour link to `/_preview` on the site; that browser then sees drafts until "Exit preview".
- Redirects (Settings in the CMS) match an address in any case, with or without the slash at the end. A row for an English address also covers the Czech one. A row that leads back to itself, has no usable target or sits on `/robots.txt` is ignored, and the web logs `redirect.ignored`.
- Media is served by the site at `/media/<file>`, straight from the uploads folder of the CMS (`NUXT_MEDIA_DIR`), the CV at `/cv.pdf` (from the Resume global). Only the file types listed in `server/utils/media.ts` are served.
- Contact form: browser -> `POST /api/contact` (web validates with the CMS-configured schema) -> CMS `contact-submissions` with a create-only key, stored once however often it is sent. Every minute a job sends Discord the admin link of each new message, nothing the visitor wrote, and tries again until Discord accepts it; Healthchecks raises the alarm when a message waits too long or a web has no complete, fresh content ([ADR 0004](docs/adr/0004-contact-delivery.md)). Submissions older than 12 months are deleted nightly.

## Deploy

Pushes deploy nothing, with one exception: a push to `main` that changes the toolkit pin, `toolkit.conf` or `deployment/backup/` runs **Host Sync**, which updates those files on the VPS. **Deploy** is started by hand, from `main` only, for a commit on `main`; it releases one complete production snapshot (web, CMS, Postgres) and **Rollback** restores or activates snapshots. Pull requests to `main` run **Verify Code**: toolkit pin, types, lint, unit tests, format, docs links, audit of shipped dependencies, production builds and the CMS schema check. Details: [Deploy and release](docs/runbooks/deploy-and-release.md), [Backups](docs/runbooks/backups.md).

## Runbooks

| Task                                       | Runbook                                                         |
| ------------------------------------------ | --------------------------------------------------------------- |
| New or replacement VPS, moving servers     | [Fresh server](docs/runbooks/fresh-server.md)                   |
| Workflows, inputs, stage and activate      | [Deploy and release](docs/runbooks/deploy-and-release.md)       |
| Roll back, reconcile, restore              | [Rollback and recovery](docs/runbooks/rollback-and-recovery.md) |
| Backups and restore                        | [Backups](docs/runbooks/backups.md)                             |
| Add a service or target                    | [Add a service](docs/runbooks/add-a-service.md)                 |
| Secrets and variables                      | [Secrets and config](docs/runbooks/secrets-and-config.md)       |
| Ingress, shared services, dedicated server | [Split to own server](docs/runbooks/split-to-own-server.md)     |
| Dependabot, dependency bumps               | [Dependency updates](docs/runbooks/dependency-updates.md)       |
| Failures                                   | [Troubleshooting](docs/runbooks/troubleshooting.md)             |
