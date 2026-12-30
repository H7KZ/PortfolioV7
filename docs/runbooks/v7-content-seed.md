# V7 content seed

Use this once per environment after the V7 redesign is merged, to write the V7 copy and images into the CMS. [`apps/cms/scripts/seed-v7.ts`](../../apps/cms/scripts/seed-v7.ts) reads `docs/redesign/content/copy.{en,cs}.json` and `docs/redesign/assets/`, compares every document with what is stored and writes only the differences, so a second run changes nothing. It renames `corac_sith` to `deeptrace` and `iont_info` to `iont_platform`, creates what is missing, and adds the 301 redirects from the old project URLs.

What it does to edits made in the CMS:

- **It overwrites what a person changed in a published document.** Every field it manages goes back to the value in the copy files, also when someone edited it in the CMS since the last run. The default run, without `SEED_V7_WRITE=1`, writes nothing and lists every such field first as `stored → new`. A long text is named without its content, and a list with another number of rows shows only the two numbers. Move the edits you want to keep into the copy files before you write.
- It leaves a document alone that is not published, is in the bin or has changes in a draft, in either language. It prints `left alone` with the reason, and the last line counts these documents.
- It never shows or hides a card or a quote that already exists, and never deletes.
- It finds services by their title and jobs by role and organization. If you renamed one in the CMS, the dry run says that the old name `is missing`: change the copy file, and never create it again, or the site shows both.

Some fields are stored once for both languages, such as chips and stack lists. When `copy.en.json` and `copy.cs.json` differ in one of them, the seed stops before it writes anything and names the field with both values. Give both files the same value and run it again.

For a small edit on the live site, use the CMS and not the seed.

Try the seed against a local database first; run it on production only at V7 launch, because the migration and the seed break the V6 site.

The deploy applies the V7 schema migration when the CMS starts. Until the seed runs, V7 pages render with the V6 text in the fields that already existed and leave the new ones empty, so seed right after the deploy.

## Prepare

1. Deploy the environment from `main` and confirm the CMS started (its migrations ran).
2. Use the production database credentials and the exact production `PAYLOAD_SECRET`, as in the [V6 content import](content-import.md#prepare).
3. Dump the database, so the seed can be undone ([restore a dump](rollback-and-recovery.md#restore-a-dump-into-the-cms-database)). The next deploys clean the file up like their own dumps:

```bash
ssh <vps> 'umask 077 && mkdir -p ~/portfolio/dumps && docker exec portfolio-postgres-1 sh -c '\''pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc'\'' > ~/portfolio/dumps/portfolio-$(date -u +%Y%m%dT%H%M%S)-seed.dump && ls -l ~/portfolio/dumps'
```

4. Open the database tunnel from a separate terminal:

```bash
ssh -N -L 45433:$(ssh <vps> "docker inspect -f '{{(index .NetworkSettings.Networks \"portfolio-internal-network\").IPAddress}}' portfolio-postgres-1"):5432 <vps>
```

## Dry run, then seed (local, with the tunnel open)

The script refuses any database that `pnpm setup:local` did not make unless `SEED_V7_ALLOW_REMOTE=1` is set. From the repo root:

```bash
SEED_V7_ALLOW_REMOTE=1 DATABASE_URI=postgres://<user>:<password>@127.0.0.1:45433/<db> PAYLOAD_SECRET=<prod secret> MEDIA_DIR=$PWD/.scratch/media REVALIDATE_URLS=" " PAYLOAD_DISABLE_JOBS=1 pnpm --filter @portfolio/cms run seed:v7
```

The media folder must be new and empty, also after a failed run: Payload renames a file whose name already exists there, and the page then asks for a file the server does not have. Read the printed differences; the dry run must end with `done`, and every field listed under `would change` is one the seed overwrites. When they look right, check that the dump from [Prepare](#prepare) is newer than the last edit in the CMS, because there is no other undo for a seed.

For the first run on production also set `SEED_V7_CREATE=1`, in the dry run too: without it the seed only reports missing documents and redirects as `left alone`, because the owner may have deleted them.

Then run the same command with `SEED_V7_WRITE=1` in front of it, and once more: the second run must end with `0 changed`. To go back, [restore the dump](rollback-and-recovery.md#restore-a-dump-into-the-cms-database).

Transfer the uploaded images to the CMS volume. The web reads the new content by itself within five minutes:

```bash
tar -C .scratch/media -cf - . | ssh <vps> 'docker exec -i portfolio-cms-1 tar -C /data/media -xf -'
```

The files arrive as the `cms` user and nothing is left on the server. `docker cp` or `chown` as root cannot do this: root has no rights inside these containers. A folder from an older version of this step can go: `ssh <vps> 'rm -rf ~/portfolio/seed-media'`.

## Verify

Home, a case study, the résumé and contact render the V7 copy in English and under `/cs`. `/projects/corac_sith`, `/projects/iont_info`, `/projects/iont_charge` and `/projects/iont_admin` answer 301 to their new pages, also under `/cs`. The images show on the home cards and case studies, and the CMS admin shows their alt text in both languages.

## Publish the KMK family domain

The case study shows the site as staging, without a domain or a link, until the site answers on its own domain. At launch, edit the project in the CMS, in English and then in Czech, and publish each language:

1. Last row of Impact: value `Live` (`Živě`), small text = the domain.
2. Links: a button `Visit <domain>` (`Otevřít <domain>`) with the `https://` address.
3. The challenge: add the sentence `The site is live at <domain>.` (`Web běží na <domain>.`) with the link.

Then add `kmk_family: '<domain>'` to `CLIENT_DOMAINS` in `apps/cms/scripts/seed-v7.ts`, so a new local database shows the same.

## Reset an admin password

The CMS has no email adapter, so "Forgot password" sends nothing. Five wrong passwords lock the user for 15 minutes. With the tunnel open, generate a password and set it through Payload, which also clears the lockout:

```bash
USER_EMAIL=<email> USER_PASSWORD=<password> DATABASE_URI=postgres://<user>:<password>@127.0.0.1:45433/<db> PAYLOAD_SECRET=<prod secret> REVALIDATE_URLS=" " PAYLOAD_DISABLE_JOBS=1 pnpm --filter @portfolio/cms run password:set
```
