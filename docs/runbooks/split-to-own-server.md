# Split to own server

Use this to decide where ingress and observability live and to move this repository between hosts. The site deploys from this repository's checkout and secrets alone; the front door and the analytics belong to Infrastructure ([ADR 0002](../adr/0002-shared-ingress-and-observability.md)).

## What this repository needs from a host

| Need                                        | Provided by                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| external network `public-network`, Traefik  | Infrastructure `ingress` target (also owns the origin firewall, `MAINTENANCE_AT`)        |
| Traefik joined to `portfolio-ops-network`   | the same; without it the CMS and `/ops/db` answer 504                                    |
| Umami for `/stats`                          | Infrastructure `observability` target (service `umami`, network `observability-network`) |
| Docker, the deploy user, the toolkit loader | [Fresh server](fresh-server.md) steps 2 and 3                                            |

The web attaches to `public-network`, the CMS and Adminer to `portfolio-ops-network`, with the same Traefik labels everywhere. This repository ships no Traefik, so a dedicated server that has none must first run Infrastructure's `ingress` (and `observability` for analytics) from the Infrastructure repository, then follow [Fresh server](fresh-server.md).

## Move to another server

Follow [Fresh server](fresh-server.md), restore from backup, cut DNS over, then retire the old host's copy of the site as in [Decommission the old VPS](fresh-server.md#9-decommission-the-old-vps): remove only this repository's containers, networks, volumes and files there.

## History

Until 2026-12 the repository carried `deployment/ingress` (a copy of Infrastructure's Traefik stack for dedicated servers) and `deployment/monitoring` (its own Umami and Postgres). Both were removed; git history keeps them. The analytics database moved to the shared Umami with its website id unchanged.

## Verify

- `docker ps` shows Infrastructure's `traefik` and Umami; nothing from this repository's compose project named `traefik`.
- `https://jankominek.com/stats/stats.js` is served by the shared Umami.
