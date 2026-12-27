# Site tests

Playwright specs over the whole site in Chromium, Firefox and WebKit. They run against a site that is already up, best a production build.

```bash
pnpm --filter @portfolio/web exec playwright install chromium firefox webkit   # once
SITE_BASE_URL=http://localhost:3000 pnpm --filter @portfolio/web test:site
SITE_BASE_URL=http://localhost:3000 pnpm --filter @portfolio/web test:site --project=webkit pages
```

- `SITE_BASE_URL`: address of the site, `http://localhost:3000` when unset. It must equal `NUXT_PUBLIC_SITE_URL` of the server, or the form is refused. A production build also needs its own preview and revalidate secrets, see [the redesign checks](../redesign/README.md).
- The `locale` cookie is `Secure`, and WebKit may drop such a cookie on `http://localhost`. No spec depends on it: they open every language by its address. A test of the remembered language runs in Chromium and Firefox, or over https.
- `_routes.ts` lists every page; a new page goes there. `_test.ts` has the `test` to import: option `theme`, `open()` and `axe()`. `_reading.ts` finds text that is cut, past the edge or under other text; `large-text.spec.ts` uses it with the text size of the browser doubled.
- Traces and the HTML report land in `out/`, which git ignores.
