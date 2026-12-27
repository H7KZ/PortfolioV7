# Dependency updates

Use this to understand, review and operate Dependabot in this repository: what it opens, how to
review each kind of PR, and what to do with a major version. Configuration:
[`.github/dependabot.yml`](../../.github/dependabot.yml).

## What it is and when it starts

Dependabot opens version-update PRs once a month at 06:00 Europe/Prague and security-update PRs
whenever an advisory matches. GitHub reads `.github/dependabot.yml` from the **default branch
(`main`) only**: an edit on any other branch has no effect until it is merged to `main`.

## How it is configured

**One PR per month** (06:00 Europe/Prague) holds every update of every ecosystem, majors included (multi-ecosystem group `all-dependencies`, commit prefix `build(deps)`). You edit it by hand and merge it; nothing is auto-merged.
`cooldown`: a release must be 7 days old (npm majors 14). It is supply-chain protection against a bad or hijacked release; it does not delay security updates.

| Ecosystem            | Directories                       | Ignored                                       |
| -------------------- | --------------------------------- | --------------------------------------------- |
| github-actions       | `/`                               | none                                          |
| npm (pnpm workspace) | `/` (covers `apps/`, `packages/`) | `@types/node`, `typescript`, `graphql`: major |
| docker (Dockerfiles) | `/apps/*`                         | `node`: major                                 |
| docker-compose       | `/`, `/deployment/production`     | postgres: all versions                        |

### Target branch

Version and security updates open against `main`, the default branch and the one production deploys from. `verify.yml`
(Verify Code) runs on every pull request to `main`. The `develop` branch is not fed by Dependabot.

### Why these are ignored

An `ignore` entry blocks only the listed update type; minor and patch updates of the same dependency still arrive. Each has a comment in the YAML.

- **postgres, every version**: the pinned toolkit refuses a changed stable data image ("perform an explicit data upgrade first"), so any bumped tag would fail at deploy; a major also changes the on-disk format. Change the tag and digest by hand after a backup and restore proof. See [A major update](#a-major-update).
- **node major**: Node moves by hand to the next LTS (even) major, together with `engines`, the Dockerfiles, `@types/node` and the CI Node version.
- **@types/node major**: tracks the Node major above; bumped in the same change.
- **Check before keeping**: Adminer (the `/ops/db` prefix handling: strip prefix plus trailing-slash redirect).
- **Skipped by nature**: images tagged by `${VAR}` (the app images built from this repository, pinned by digest at deploy time) cannot be resolved by Dependabot.

## Reviewing a PR

1. Read the PR body: version range, release notes, the cooldown age. Take the repository's own rules into account (`AGENTS.md`).
2. Check CI. `Verify Code` runs type-check, lint, unit tests, the format check, the docs link check, the toolkit pin check, the
   audit of shipped dependencies, the production builds of web and CMS, and the schema check (migrations on an empty Postgres,
   generated types, no missing migration). It does **not** build the Docker images or start the Compose stack.
3. A merged bump changes nothing on a server until a deploy runs it: merging to `main` runs only Host Sync, and only for the toolkit and backup files
   ([Deploy and release](deploy-and-release.md)); image changes in `deployment/production` reach the server with the next production Deploy.
4. For an image PR read the upstream release notes for a changed default, a removed environment variable or a migration. For a patch or
   minor bump of a database engine, check that a recent backup exists ([Backups](backups.md)).
5. Edit the PR branch as needed (revert or adjust any bump), then merge once green. Never put `[dependabot skip]` in your commit
   messages (it lets Dependabot overwrite them); `@dependabot recreate` also discards them. Merge soon: Dependabot may not add
   newer releases to an open grouped PR.

## Postgres patch upgrade

The pinned toolkit refuses a changed image for a stable data service (`stable data image differs; perform an explicit data upgrade first`), so a patch bump of `portfolio-postgres` is never part of a normal deploy. The compose file pins `postgres:18.7-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5` (the latest 18.x checked on 2026-12-17); a server that still runs `18.6-alpine` stays on it until the steps below are done. The toolkit refuses only when an existing container of a stable service runs a different image. Within major 18 the data directory is compatible, so the explicit upgrade is to remove the container, keep the volume, and deploy the new image:

1. Run Backup Verify (`check` `both`) and confirm a fresh pinned backup of `cms-postgres` exists ([Backups](backups.md)).
2. Merge the PR that sets the 18.7 tag and digest in `deployment/production/docker-compose.production.yml` and `docker-compose.local.yml`.
   Change the Postgres image of the schema job in `.github/workflows/verify.yml` with them.
3. **VPS as deploy user**, in a quiet window (the CMS is briefly without its database): `docker stop portfolio-postgres-1 && docker rm portfolio-postgres-1`. Never remove the volume `portfolio-postgres-volume`.
4. Run **Deploy** (`production`). The toolkit creates the container from the 18.7 image on the existing volume; the pre-migration dump hook runs as usual.
5. Verify `portfolio-postgres-1` is healthy, `SELECT version();` shows 18.7, and the site and CMS answer.

Rollback is a restore from the backup taken in step 1 ([Rollback and recovery](rollback-and-recovery.md)).

## A major update

Majors arrive inside the same PR.

1. Read the upstream migration guide. Decide whether it is worth doing now; if not, revert that bump in the PR (add an `ignore` entry to stop it returning).
2. Do it on its branch, with the changes the guide requires; do not merge a bare version bump of anything stateful.
3. **postgres, mysql, mariadb, redis majors are migrations, not bumps.** They are ignored on purpose, so there is no PR: plan the change (take a fresh
   backup and prove a restore with [Backups](backups.md), dump and restore or the engine's upgrade tool on a scratch copy, a rollback path,
   a maintenance window), then edit the image tag by hand in a normal PR.
4. Node: change `engines`, every Dockerfile, the CI Node version and `@types/node` in one PR.

## Audit of shipped dependencies

`Verify Code` fails on a high or critical advisory in a package that ships to production (`pnpm audit --prod --audit-level high`),
on pull requests; Deploy does not run it, so an urgent fix is never held up. Update the package. If that cannot be done yet, list the advisory in `pnpm-workspace.yaml` under
`audit.ignore`, with a comment above it that says why it is accepted and on which date, and remove the entry once the
package is updated.

## The toolkit pin is not Dependabot's

`deployment/toolkit`, `deployment/toolkit.lock` and `deployment/vendor/**` are managed files.
No Dependabot entry covers them, and nothing may edit them by hand. A new toolkit release reaches
this repository only through the Toolkit repository:

```bash
# local, in a Toolkit checkout next to this repository
npm run repin
```

Review and commit the result here. See [Toolkit releasing](https://github.com/H7KZ/Toolkit/tree/main/docs/releasing.md).

## GitHub settings that must be on

Repository **Settings > Advanced Security** (or **Code security**), set by the owner on GitHub
(not in Git):

| Setting                     | State                                         |
| --------------------------- | --------------------------------------------- |
| Dependency graph            | enabled                                       |
| Dependabot alerts           | enabled                                       |
| Dependabot security updates | enabled                                       |
| Dependabot version updates  | enabled (this is what reads `dependabot.yml`) |

Labels: Dependabot only applies labels that exist. `dependencies`, `github_actions`, `javascript`
and `docker` are Dependabot's own defaults and are created for you; a label you rename or delete is
silently skipped.

## Trigger and inspect

- **Run now**: GitHub, **Insights > Dependency graph > Dependabot**, pick the ecosystem, **Check for updates**.
  The same page shows the last run, its log and any error (an unreachable directory, an unparseable file).
- **Re-run after a config change**: merge to `main`; Dependabot re-evaluates on its own within minutes.
- **One PR, ad hoc commands** (comment on the PR): `@dependabot rebase`, `@dependabot recreate`,
  `@dependabot ignore this major version`, `@dependabot ignore this dependency`. Prefer a durable
  `ignore` entry in `dependabot.yml` (with a comment) over a PR comment: it survives and is reviewed.
- **Security alerts**: **Security > Dependabot**. Security PRs ignore the cooldown and the schedule; they open against `main`.

## Verify

- **Insights > Dependency graph > Dependabot** lists every ecosystem in `dependabot.yml` with a recent successful run and no error.
- The next monthly run brings one `build(deps)` PR for the `all-dependencies` group.
- `python3 ../Toolkit/scripts/check-consumers.py <this repository>` (local, Toolkit checkout beside this one) reports no `dependabot` finding.
