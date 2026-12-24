# Shared services

Use this for the pieces of the site that live in or behind Infrastructure's stacks: the first-party analytics route and the database UI. Decision: [ADR 0002](../adr/0002-shared-ingress-and-observability.md).

## Analytics: `/stats`

Only the tracker paths `/stats/stats.js` and `/stats/api/send` are routed (labels on the `web` service, router `portfolio-stats-<PROJECT>`, priority 210, strip prefix `/stats`) to the service `umami@docker` of the shared Umami. The web emits the tracker only when the production variable `UMAMI_WEBSITE_ID` is set; the id is the one kept in the shared Umami. The Umami UI and its other routes are not exposed on the site; the dashboard is `umami.jankominek.com` (Cloudflare Access, Infrastructure).

The shared Umami must serve its tracker as `stats.js` (`TRACKER_SCRIPT_NAME`), the name the web hard-codes. Check: `curl -sI https://jankominek.com/stats/stats.js` answers 200 with a JavaScript content type. A 404 means the shared Umami is not deployed or its Traefik service is not named `umami`.

### Visitor numbers on case studies

A result row in a case study can show live visitors. In Umami, open the website's settings and create a share link; put its id, or `<id>@<from date>`, into the row's `liveSource` in the CMS and set `live` to Umami visitors. The web container asks `http://umami:3000` over `observability-network` once a day and shows the typed value if Umami does not answer. The id opens that website's whole statistics to anyone who can reach Umami, so set it in the production CMS, not in the copy files. The seed clears it: set it again after a seed run.

## Database UI: `/ops/db`

Adminer (pinned image and digest in `deployment/production/docker-compose.production.yml`) is a service of the production Compose project on `portfolio-internal-network` and `portfolio-ops-network`, so it reaches only the production Postgres (`portfolio-postgres`). Traefik routes `jankominek.com/ops/db` to it at priority 300, strips the prefix and redirects the bare path to a trailing slash (Adminer builds relative links from the last path segment). The memory limit is 128 MiB.

Three layers guard it: Cloudflare Access on `jankominek.com/ops/*`, Traefik basic auth from the `OPS_BASIC_AUTH` secret on the router, and the database login. The origin accepts only Cloudflare addresses (Infrastructure's firewall). The `login-servers` plugin (inline Compose config) allows exactly one server, `portfolio-postgres`, so Adminer cannot be pointed at another host; its networks are `portfolio-ops-network` (Traefik and ops UIs only, created by Infrastructure; not `public-network`, so a compromised public container cannot bypass Traefik auth) and `portfolio-internal-network` only. **Create a Cloudflare Access application for `jankominek.com/ops/*` (Zero Trust, Access, Applications, self-hosted, path `ops`) before the first deploy that contains it**, with an Allow policy for the owner only. Pass the basic auth prompt, then sign in with the `POSTGRES_USER` and `POSTGRES_PASSWORD` of the `production` environment.

There is no deployed development environment, so there is no development UI.
