# Owner to-do for the V7 launch

Everything here needs Jan: material only he has, accounts only he controls, or a decision. Written 2026-10-31 against `develop` and the development CMS (`cms-dev.jankominek.com`). Field paths read as they appear in the CMS admin.

## How content reaches production

Production gets its content from the [V7 seed](../runbooks/v7-content-seed.md), not from the development CMS. An edit made only in `cms-dev` is lost at launch. Rerunning the seed also writes the copy JSON back over the CMS, including empty images on rows that are placeholders in the JSON.

- Text: change `docs/redesign/content/copy.en.json` and `copy.cs.json` in the repository, or ask for it.
- Screenshot available before launch: add it to `docs/redesign/assets/` and `manifest.json`, add its alt text to `ALT` in `apps/cms/scripts/seed-v7.ts`, and set `image` on the gallery row in both copy files. This is the path for anything that must be live on launch day.
- Screenshot available after launch: upload it straight into the production CMS on the row named below, then do not rerun the seed.

## 1. Cloudflare and GitHub

| #   | What                                                                                                                      | Where                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1.1 | Turn off Web Analytics automatic setup, so the beacon stops loading. The privacy policy says Umami is the only analytics. | Cloudflare, zone `jankominek.com`, Web Analytics |
| 1.2 | Confirm `UMAMI_WEBSITE_ID` is set, otherwise V7 ships without analytics.                                                  | GitHub Environment `production`, variable        |

## 2. Home

- **Flagship is now Ohlídáme** (badge and first position, EN and CS). IONT platform moves to second place. The home grid stays at four cards, so Intedat moved to More work; its case study stays at `/projects/intedat`. To swap it back, set `card.show` on the project and remove the row from `globals.home.more.items`.
- **Decide:** the hero sentence still lists the projects in the old order, DeepTrace first: "A zero-trust data provenance platform, an EV charging network with live payments, and a course scheduler". To lead with IONT, change `globals.home.hero.valueProp` in both copy files. Left as it is because it is your sentence.
- **Check:** the recommendations link now shows at every width and opens `https://www.linkedin.com/in/jan-kominek/details/recommendations/`, as do the "Read more" links on the quotes. LinkedIn asks logged-out visitors to sign in on that page. If you prefer the public profile, empty Home page > Sections > `allRecommendationsUrl`.
- **Check:** `{count}` in the link is the number of published testimonials, six today (three shown, three hidden). Keep the collection in step with LinkedIn.

## 3. Screenshots per project

Each row is one window on the case study. Field: Projects > project > Case study > Gallery > row N > `image`. Rows count from 1. No placeholders are left. No client data in any capture. New images need a new filename, because the seed keeps a file it already has.

Every image was rebuilt at 2400 px where a sharp source exists, so it stays crisp on 2× screens. The site also serves 1600 and 800 px sizes.

### Ohlídáme (flagship)

The hero (dark theme) and rows 1 to 5 are the live site at 2× on 2026-12-24. Rows 1 and 2 are its public sample result for the fictional Test shop, so no real shop appears. Row 6 is that Test shop. Numbers come from the repository on 2026-12-24: 2,148 commits, 1,888 with a Claude co-author, 11 modules, 61 decision records. The launch figures in the blog post (872 commits, 706 with Claude) are marked as launch figures.

- **Update when it goes on sale:** the case study and the post say the paid check is built but not on sale yet, because billing is off in production.

- **Read:** the blog post `ohlidame_61_days_with_ai_agents` is written in your voice from the repository's decision records and handoffs. Check the opinions, not only the facts. Its Czech version sits in the same post with the locale set to Czech.
- **Refresh:** the numbers in the post, the case study and the résumé are fixed text. They do not update as the repository grows.

### IONT platform

All rows and the hero are sharp and come from the original 4K to 9K files. Rows 5 and 6 use the design mockups, row 6 also the real pairing screen. Row 7 shows three installed chargers, from the iont.tech photos you approved.

### DeepTrace

The hero and all three rows are fresh 2× captures of the running app on a mock API, filled with made-up data (Demo Analytics, DEMO-SAT 1). The hero is the lineage view, row 1 the verified hash chain, row 2 the trusted sources table, row 3 a passed chain next to a tampered one. Case study > `impact` is empty. Add three rows (label, value, sub) if you can publish numbers.

### Kreditožrouti

The hero and rows 1 to 4 (light mode, timetable, course list, optimizer) are the live site on 2026-12-24. No lecturer names appear.

Row 5 is the Umami overview for 16 June to 24 December 2026, captured on the last day. 37% is 272 of 742 visitors: unique visitors with a `wizard_complete` event, not the 329 events. Umami's own funnel counts from `wizard_start`, a different definition.

### KMK family

The hero and all four rows come from a local copy of the client's WordPress on 2026-12-24.

- **Set the domain:** when the client picks it, follow [Publish the KMK family domain](../runbooks/v7-content-seed.md#publish-the-kmk-family-domain).

### Intedat

The hero (task list), row 1 (global search) and row 2 (company detail) are fresh 2× captures of web2 running alone on a mock API. Every company, person and activity is made up, and the search results are mocked, so they do not come from Elasticsearch.

- No metrics: Case study > `impact` is empty.

### Scorecard

The hero and row 1 are fresh 2× captures of the running app, filled with made-up demo rows. Row 2 shows the overview and treatment pages of an exported PDF with the same rows. Case study > `impact` is empty.

### Disenchantment

The hero and rows 1 to 3 come from the plugin repository's `assets/`, recorded on Paper 26.3. The hero is the 1920 px library shot, row 1 a still from `before-after.gif`, row 2 the anvil result, row 3 the enchantments GUI. Rows 1 to 3 are enlarged 2× or 3× without smoothing, so the game's pixels stay crisp. Row 4 is a 2× capture of the GitHub repository on 2026-12-24. The download count (23,000+) is SpigotMC plus Modrinth on the same day. The GIFs are not used, because the site shows still images.

## 4. Blog

- **Decide:** the Figma mock post has a "Heads up" callout and a "Fig. 1" caption. The real Traefik article has neither, and the rich text editor only has code blocks. Either leave them out (current state, nothing to do) or write the text and ask for a callout and a caption block, which is a schema change.
- The Traefik post is English only; `/cs` falls back to English. Write a Czech version in Posts > Traefik > `content` with the locale set to Czech if you want one.
- Nine posts stay drafts: `pi_zero_departure_board` (no thumbnail) and eight `archived-*`. Publish only what you want listed. `archived-vse` has a date in 2027.

## 5. Résumé, legal, site

| #   | What                                                                                                                                                                                                                          | Field                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 5.1 | `/cv.pdf` is built from `docs/redesign/cv/cv.html` with `node docs/redesign/cv/build.mjs` and uploaded by the seed. Change the text there when the résumé changes, and give the file a new name in `build.mjs` and `CV_FILE`. | Résumé > `cv`                                     |
| 5.2 | Read Privacy and Terms again. They keep their V6 text. Check that Umami is named as the only analytics and that the contact form's new budget presets are covered. Set the date when you edit.                                | Privacy, Terms                                    |
| 5.3 | Check the social share image. It is still the V6 upload.                                                                                                                                                                      | Site settings > Default SEO > `image`, `imageAlt` |
| 5.4 | Confirm `twitterHandle` is `@jankominek` and `calLink` is `jankominek/30min`.                                                                                                                                                 | Site settings                                     |
| 5.5 | Have a native Czech reader skim `/cs` once.                                                                                                                                                                                   | `copy.cs.json`                                    |
| 5.6 | Accept or reject the Lighthouse result: performance 88 to 93 on mobile against a budget of 95, see `STATE.md`.                                                                                                                | Decision                                          |

## 6. Production launch

In this order. Until step 3 production keeps serving V6, and steps 3 and 4 belong in one sitting, because the V7 migration breaks V6 pages until the seed runs.

1. Finish sections 2 to 5, or decide what ships with placeholders.
2. Merge `develop` into `main` through a pull request.
3. Run **Deploy** with `environment` `production`, `ref` `main`. The CMS applies the migrations when it starts. A verified backup first ([Backups](../runbooks/backups.md)).
4. Seed: [V7 content seed](../runbooks/v7-content-seed.md), dry run, real run, second run ending in `0 changed`, then copy the media and restart the web.
5. Verify as in the seed runbook: home, one case study, résumé and contact in EN and under `/cs`, the 301s from the old project URLs, and a test message through the contact form.
6. Once production has been stable for a while, ask for the `v7_cleanup` migration, which drops the V6-only fields (see `STATE.md`).

## 7. From the full pre-launch check

Found by the [full check](FULL-CHECK.md) on 2026-11-01. None blocks the code; each needs a decision.

| #   | What                                                                                                                                                                                                                      | Where                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 7.1 | The "Updated" date on Privacy and Terms is `updatedAt`, which every save and every seed run overwrites. A separate date field needs a schema change and migration. Say if you want it.                                    | Decision                                      |
| 7.2 | Archived projects stay live at `/projects/noteful`, `pangolin`, `portfolio_v5`, `portfolio_v4` with V6 text (em dashes included). Not linked, not in the sitemap. Redirect, 404 or keep?                                  | Decision                                      |
| 7.3 | `og:locale` is `en` and `cs`; Facebook expects `en_US` and `cs_CZ`. `google: notranslate` meta blocks browser translation. Both are one-line changes if you want them.                                                    | Decision                                      |
| 7.4 | The web container limit is 256M. Local production process reached about 300 MB working set under load. Check `docker stats` on dev after a few days and raise the limit if it nears the cap.                              | `deployment/compose`                          |
| 7.5 | If the CMS is down, pages still render from cache but `/media/*` and `/cv.pdf` fail (live proxy) and images vanish. A Cloudflare cache rule for `/media/*` covers it. The CMS fetch timeout is 10 s twice, 5 s is enough. | Cloudflare Cache Rules; `server/utils/cms.ts` |
| 7.6 | Mobile LCP is 3.0 to 3.2 s on `/`, `/blog` and `/projects/iont_platform` (performance 92 to 94, budget 95). Same as 5.6 with newer numbers; the cost is the Nuxt JavaScript on the lab's critical path.                   | Decision                                      |
| 7.7 | Manifest `theme_color` is `#ffffff`, the site is `#0b0d10`. `humans.txt` says "Last update: 2026-09-22". `og:type` is `article` on case studies. Low.                                                                     | Decision                                      |
| 7.8 | Privacy and Terms keep stored HTML with `li value` attributes (vnu errors on 6 rendered pages, harmless). They clear on the next save of Privacy and Terms in the CMS.                                                    | Privacy, Terms                                |
