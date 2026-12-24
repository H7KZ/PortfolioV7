# Design and UX audit, December 2026

Viewed on 2026-12-24: every page at 1440 px, the phone pages in English (390 px), the main tablet pages in Czech (768 px), the mobile menu and the contact form's error, failure and sent states. This lists what would make the site better, screen by screen. Technical work already planned in `docs/plans/2026-12-ui-cms-content.md` is only referenced by its chunk ID.

**Traffic since 1 November (Umami):** 633 visitors, 658 visits, 93% bounce. Only 49 visitors are from Czechia; most of the rest look like bots (US, Singapore, China). Google sent 34. There were 16 project opens, 8 outbound clicks, 2 CV downloads, 2 call bookings and 1 contact form. The site looks finished, but few of the right people reach it, and those who do see little proof of results.

## Do these first

| #   | Change                                                                                                                                                              | Why                                                                                                                                                    | Effort |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 1   | **"Visit site" button in the case study header**, next to the title (a link field in the CMS, C24 and C25). Same for source code.                                   | The best proof is a product that runs. Until this refresh no case study linked to its product at all; now a text link does.                            | M      |
| 2   | **Client quote inside the case study.** The Intedat and IONT recommendations exist, but only on the home page (C24, C25).                                           | A quote next to the work it describes convinces more than three cut quotes in a row.                                                                   | M      |
| 3   | **Lead with who it is for.** The hero says "From empty repo to production", then lists projects. Say the offer in one line: who you help, with what, what they get. | A client decides in seconds. Today they learn what you built, not what they would buy.                                                                 | S      |
| 4   | **A Czech page that sells.** A `/cs` landing page for the work you want (for example an MVP for a Czech company, or fixing an existing app).                        | You work hybrid in Prague, and only 49 visitors in eight weeks came from Czechia. I expect less competition in Czech search, but have not measured it. | M      |
| 5   | **Rates or a starting price.** For example "from X CZK a day" or a fixed-price first week.                                                                          | It filters out leads that do not fit before they cost you a call.                                                                                      | S      |
| 6   | **Cloudflare settings:** turn off Rocket Loader and Email Address Obfuscation, set HSTS (OWNER-TODO 9.1 and 9.2). Both are still active on the live site.           | They rewrite your HTML and scripts for no gain, and HSTS is `max-age=0`.                                                                               | S      |

## Screen by screen

### Home

- **The page is long and even.** Six blocks share the same dark card, border and spacing, so nothing stands out. Make the Ohlídáme card full width with a larger image, and the other three smaller below it.
- **"More work" has grown to eight equal rows.** Split it into "Client work" and "Open source and study", or show five and expand the rest.
- **"Right now" is the most human part, but it is small and grey.** Link each row (VEROC, Ohlídáme, Kreditožrouti) and move the availability line into it.
- **Testimonials are cut at about 150 characters and link to a LinkedIn page that asks for a sign-in.** Show the full quote in place, one large quote plus two short ones.
- **Services have no next step.** Each card should lead to the contact form with the topic filled in.
- **uzo.com and upcomers.com share one row, but only uzo.com is linked.**
- **On a phone the portrait frame starts with a large empty area** and pushes the work far down. Crop it to the head and shoulders.
- **On a tablet the three service cards are narrow and very uneven.** Stack them below 1024 px.

### Case studies

- **All eight follow the same order,** and the story ends in a stack list and a column of screenshots. Put each screenshot next to the paragraph it proves, with a one-line caption.
- **Three have no result at all:** DeepTrace, Intedat and Scorecard. One number or one sentence from the client is enough.
- **Add "what I would do differently".** The blog post about Ohlídáme does this well, and it reads as senior.
- **"Supports 1000+ nodes" in DeepTrace has no source.** Confirm it or drop it.
- **Screenshots are Czech on English pages.** Kreditožrouti has an English interface, so its English page could show it.
- **Screenshots cannot be read on a phone.** A full desktop page shrinks to 350 px. Let a tap open the image full screen, or use a closer crop on small screens.
- **Scorecard and Disenchantment use Title Case headings** ("PDF Report Export"), the other six use sentence case.
- **InSIS MCP and Proofstone deserve their own case studies.** Both are live, public and unusual.

### Résumé

- **The timeline is long on a phone.** Show the first line of the older roles and expand the rest.
- **Entries do not link anywhere.** Link the company or the case study from each role.
- **The "daily tools" dots look out of date.** MongoDB has a dot, but the one listed project that used it (IONT) ended in 2024. React and MySQL have none, although your current work uses them.
- **Offer the CV in Czech too.** It is now built from one HTML file, so a second language is a translation, not a new design.

### Blog

- **Two posts, one of them from February 2025.** The page looks abandoned next to "More posts in progress". Publish one post a month, or drop that line until there are more.
- **Topics you already have material for:** running eleven modules on one crawler, InSIS MCP, testing Minecraft plugins on real servers, one VPS for every project.
- **The Traefik cover is an old Cloudflare form with a red scribble.** Use a simple diagram. The two screenshots in the post show the old form as well.
- **Nothing follows a post.** Add the next post and a link to the related case study (C26).
- **The Traefik post is English only.** Its Czech address serves English text (C12).

### Contact

- **The same call is offered twice on one screen:** in the channel list and in the box under the form. Keep the first and drop the box.
- **"What to include" sits on the left, far from the message field.** Move it under the field as a hint.
- **Budget is in euros only.** Czech visitors think in CZK.
- **The states are good:** errors name the fields and link to them, a failed send keeps the text and offers your email, and the sent message says when you reply.
- **A rate limit or a rejected request also says "check your connection"** (C10).

### Privacy

The text no longer matches the site, which matters more here than anywhere else (OWNER-TODO 9.4):

- It says the site sets no cookies. The language switch sets one for a year.
- It says the booking calendar loads on the contact page. The page only links to Cal.com.
- It says nothing is stored in the browser. The statistics opt-out stores a value.

### Error page, menu and footer

These work well. The footer could also link to GitHub, which is missing across the whole site apart from project links.

## Look and feel

The dark terminal style is consistent and readable, and the automated accessibility check found no violations. It is also what many developer portfolios look like. Ideas, from safe to bold:

1. **One accent per project.** Ohlídáme in lighthouse yellow, KMK in pink, DeepTrace in violet, used for the kicker, links and tile dots of that case study. The green stays for the site itself. Cheap, and it makes every case study feel like its own.
2. **Fewer boxes.** Drop the border and background on the contribution cards and testimonials, and let type and space do the work. Keep cards for things you can click.
3. **More contrast in size.** Most text sits between 13 and 20 px. Let one number or one quote per page be very large.
4. **Lighter terminal theme.** `$ whoami` in the hero is enough. `cat ./resume.md`, `ls -lt ./blog` and `./hire` on every page wear off, and a non-technical client does not get them.
5. **A light theme.** Your clients' products are mostly light, and white screenshots glare on a black page. This is the largest change here. The colours are already tokens, so the CSS part is small, but every screenshot frame and chart needs a check.
6. **Quiet motion.** A short fade when a section enters and a shared transition from the project card to its hero. Off for people who prefer reduced motion.

## New features worth building

| Feature                                                        | Value                                                               | Effort |
| -------------------------------------------------------------- | ------------------------------------------------------------------- | ------ |
| Live numbers for Ohlídáme and Kreditožrouti, read once a day   | No more figures that go stale, and proof that the products run      | M      |
| `/now` page fed by the "Right now" block                       | A reason to return, and very little to maintain                     | S      |
| `/uses` or "How I work with AI agents" page                    | You have 1,888 agent commits and a method; few people can show that | M      |
| Share image per case study and post                            | Links on LinkedIn show the project instead of your portrait         | S to M |
| Short screen recordings (10 s, muted) for the two own products | A moving product explains itself faster than six screenshots        | M      |

## Fixed during this audit

- The Flagship badge has a solid background.
- Ohlídáme, Kreditožrouti and Disenchantment link to the live product and downloads.
- The contact form said "step 1 of 2" but has one step; it now says "3 required fields".
- The home page said every case study was built end to end, but on DeepTrace you owned only the frontend.
- "Read the guide" stood under an essay; it is now "Read the post".
- Two Scorecard windows had the same label, and the Intedat and Kreditožrouti labels did not follow the pattern.
- Résumé products run newest first, like the other sections, and the stack lists Next.js, Express and Claude Code.
- The arrow after "Read more" no longer drops onto its own line.
