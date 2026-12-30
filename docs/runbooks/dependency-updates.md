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

| Ecosystem            | Directories                       | Ignored                                             |
| -------------------- | --------------------------------- | --------------------------------------------------- |
| github-actions       | `/`                               | none                                                |
| npm (pnpm workspace) | `/` (covers `apps/`, `packages/`) | `@types/node`, `typescript`, `graphql`, `h3`: major |
| docker (Dockerfiles) | `/apps/*`                         | `node`: major                                       |
| docker-compose       | `/`, `/deployment/production`     | postgres: all versions                              |

### Target branch

Version and security updates open against `main`, the default branch and the one production deploys from. `verify.yml`
(Verify Code) runs on every pull request to `main`. The `develop` branch is not fed by Dependabot.

### Why these are ignored

An `ignore` entry blocks only the listed update type; minor and patch updates of the same dependency still arrive. Each has a comment in the YAML.

- **postgres, every version**: the pinned toolkit refuses a changed stable data image ("perform an explicit data upgrade first"), so any bumped tag would fail at deploy; a major also changes the on-disk format. Change the tag and digest by hand after a backup and restore proof. See [A major update](#a-major-update).
- **node major**: Node moves by hand to the next LTS (even) major, together with `engines`, the Dockerfiles, `@types/node` and the CI Node version.
- **@types/node major**: tracks the Node major above; bumped in the same change.
- **h3 major**: Nuxt 4 and its Nitro run on h3 1, and the server code gets its events from them; h3 2 moves with the next Nuxt major.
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

The pinned toolkit refuses a changed image for a stable data service (`stable data image differs; perform an explicit data upgrade first`), so a patch bump of `portfolio-postgres` is never part of a normal deploy: a Deploy with a changed image fails and the old release runs on. Other changed settings of the service (limits, capabilities) are not refused, but they wait too, because the toolkit never recreates the container. Both arrive with the steps below. Within one major version the data folder stays compatible, so the upgrade is: prepare the release, remove the container, keep the volume, switch to the prepared release.

1. Merge the PR that sets the new tag and digest in `deployment/production/docker-compose.production.yml`, `docker-compose.local.yml` and the schema job of `.github/workflows/verify.yml`.
2. **GitHub:** Deploy with `operation` `stage`. It dumps the database on the server and pulls the new image; nothing restarts. Note the release ID from the run summary.
3. **VPS as deploy user**, from the checkout: take a backup off the server. It must end with `failed=0`:

   ```bash
   deployment/toolkit backup run
   ```

4. In a quiet window, remove the container. From here until step 5 is done the contact form and the CMS are down; pages the web has cached stay up. Never remove the volume `portfolio-postgres-volume`.

   ```bash
   docker stop portfolio-postgres-1 && docker rm portfolio-postgres-1
   ```

5. Right after it, **GitHub:** Rollback with `operation` `rollback` and `release_id` the ID from step 2. Not Deploy and not `activate`: both take a backup first, and without the container that fails. The same from the VPS:

   ```bash
   deployment/toolkit release rollback production --release-id <id>
   ```

6. Verify: the version is the new one, `docker ps` shows all containers healthy, and the site and the CMS answer.

   ```bash
   docker exec portfolio-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select version()"'
   ```

To go back, repeat steps 4 and 5 with the ID of the release before (`ls ~/portfolio/versions/production`). If the data itself is damaged, [restore the dump](rollback-and-recovery.md#restore-a-dump-into-the-cms-database) from step 2.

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
npm run repin                       # every repository
npm run vendor -- ../PortfolioV7    # only this one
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
