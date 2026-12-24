# 0002. Ingress and observability belong to Infrastructure

Status: accepted, 2026-12-17. Supersedes points 2 and 4 of [0001](0001-repository-standard.md).

## Context

The host runs one Traefik (Infrastructure) and, from this change, one shared observability stack (Prometheus, Loki, Alloy, Grafana, Faro receiver, one Umami) built so a project can be split out later with its data. This repository's own `deployment/ingress` was never deployed (a copy of Infrastructure's Traefik for dedicated servers), and its own Umami plus Postgres duplicated what the shared stack now offers.

## Decision

- Delete `deployment/ingress`, `deployment/monitoring`, the Deploy Ingress and Deploy Monitoring workflows, the `ingress` and `monitoring` release targets, the Umami retention job and the `umami-postgres` backup component (Infrastructure backs the Umami database up).
- `jankominek.com/stats/stats.js` and `/stats/api/send` stay same-origin routes (only those two paths), declared as labels on the web service, pointing at the shared Umami (`umami@docker`, reached by Traefik over `observability-network`). The Umami website id is unchanged.
- This repository exposes no Prometheus metrics, so it ships no observability bundle. Changed 2026-12-24: the web container joins `observability-network` to read visitor numbers for case studies from Umami share links (`NUXT_UMAMI_URL=http://umami:3000`), because `umami.jankominek.com` is behind Cloudflare Access.
- A database UI (Adminer, pinned by digest, memory-limited) runs inside the production Compose project at `jankominek.com/ops/db`, on `portfolio-ops-network` (created by Infrastructure) plus the project's internal network, never `public-network`, behind a Cloudflare Access application for `/ops/*`, Traefik basic auth (`OPS_BASIC_AUTH`) and a single-server `login-servers` plugin. There is no deployed development environment, so there is no development UI.

## Consequences

- A dedicated server needs Infrastructure's `ingress` first ([Split to own server](../runbooks/split-to-own-server.md)).
- The Traefik service name `umami` is a contract with Infrastructure; if it changes, the `portfolio-stats-*` router label changes with it.
- The Adminer path is only as protected as the Access application; the container has no login of its own beyond the database credentials.
