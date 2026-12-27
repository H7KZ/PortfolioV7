# V6 content import

Use this once, on a brand-new empty CMS, to bring the V6 site content over. The script stops when the database already has any project, post, page, service, job, quote, file or redirect. It is a one-time production migration from the sibling `PortfolioV6` checkout. [`apps/cms/scripts/migrate-v6.ts`](../../apps/cms/scripts/migrate-v6.ts) defines what is imported. After a failed run, start again with an empty database and an empty media folder.

## Prepare

1. Deploy production with the CMS and confirm its schema is ready.
2. Create the first Payload admin user through `https://cms.jankominek.com/admin`. Keep that hostname behind Cloudflare Access.
3. Keep a local `PortfolioV6` checkout in the location expected by the migration script, or set `V6_DIR` to its path. Use the production database credentials, API keys, and exact production `PAYLOAD_SECRET`. Payload indexes API keys with that secret.
4. Confirm the CMS database is reachable only through the intended SSH tunnel. Run the tunnel from a separate terminal before starting the import.

```bash
ssh -N -L 45433:$(ssh <vps> "docker inspect -f '{{(index .NetworkSettings.Networks \"portfolio-internal-network\").IPAddress}}' portfolio-postgres-1"):5432 <vps>
```

## Import and verify (local, with the tunnel open)

From the repo root, with the tunnel open:

```bash
DATABASE_URI=postgres://<user>:<password>@127.0.0.1:45433/<db> PAYLOAD_SECRET=<prod secret> MEDIA_DIR=$PWD/.scratch/media REVALIDATE_URLS=" " PAYLOAD_DISABLE_JOBS=1 CMS_READ_API_KEY=<prod key> CMS_CONTACT_API_KEY=<prod key> pnpm migrate:v6
```

Transfer the generated media to the CMS volume, then restart the production web so it drops cached content. Each web container keeps its own cache, so when `portfolio-web-1` is healthy again, restart `portfolio-web-2` too:

```bash
scp -r .scratch/media <vps>:~/portfolio/seed-media
ssh <vps> 'docker cp ~/portfolio/seed-media/. portfolio-cms-1:/data/media && docker exec -u root portfolio-cms-1 chown -R cms:cms /data/media && rm -r ~/portfolio/seed-media && docker restart portfolio-web-1'
```

Confirm that the records and media appear in Payload. After deploying production, check representative English and Czech pages, projects, posts, media, old URL redirects, and the CV there. Save an edit in the CMS and confirm the site refreshes its cache. Repeat the public checks after the apex cutover, following the [fresh-server sequence](fresh-server.md#5-deploy-in-this-order-github).

## Verify

Payload shows the imported records and media, the site renders them in English and Czech, old V6 URLs redirect, and a CMS save refreshes the site.
