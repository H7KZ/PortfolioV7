# Site tests

Playwright specs over the whole site in Chromium, Firefox and WebKit. They run against a site that is already up, best a production build.

```bash
pnpm --filter @portfolio/web exec playwright install chromium firefox webkit   # once
SITE_BASE_URL=http://localhost:3000 pnpm --filter @portfolio/web test:site
SITE_BASE_URL=http://localhost:3000 pnpm --filter @portfolio/web test:site --project=webkit pages
```

- `SITE_BASE_URL`: address of the site, `http://localhost:3000` when unset. It must equal `NUXT_PUBLIC_SITE_URL` of the server, or the form is refused. A production build also needs its own preview and revalidate secrets, see [the redesign checks](../redesign/README.md).
- The language links for search engines take their address from the build. Build with `NUXT_PUBLIC_SITE_URL` set to the same address, or give the server `NUXT_PUBLIC_I18N_BASE_URL`.
- `SITE_WITHOUT_CMS_URL`: address of a second copy of the site whose CMS does not answer. Without it the two tests of that state in `errors.spec.ts` are skipped. Start the same build on another port with `NUXT_CMS_INTERNAL_URL` set to a port where nothing listens and `NUXT_CONTENT_DIR` set to an empty folder, then run `SITE_WITHOUT_CMS_URL=http://localhost:3001 pnpm --filter @portfolio/web test:site errors`.
- The CMS must hold the seeded content: the pages of `_routes.ts`, the diagrams, pictures and video of the case studies, and both résumé files. Texts, dates and the order of projects may change where a test reads them from the CMS; a few labels, such as "Open full size", still stand in the specs.
- The `locale` cookie is `Secure`, and WebKit may drop such a cookie on `http://localhost`. No spec depends on it: they open every language by its address. A test of the remembered language runs in Chromium and Firefox, or over https.
- `_routes.ts` lists every page; a new page goes there. `_test.ts` has the `test` to import: option `theme`, `open()`, `axe()`, `fetchContent()` for the text a page should show, and `openWith()` for content the CMS does not hold. `_reading.ts` finds text that is cut, past the edge or under other text; `large-text.spec.ts` uses it with the text size of the browser doubled.
- Traces and the HTML report land in `out/`, which git ignores.
