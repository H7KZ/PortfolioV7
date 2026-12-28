# UI and UX audit, 26 to 27 December 2026

Everything was tried on a local production build with the content of the live site (compared page by page: only the
recommendation count and two dates differ), at 320, 375, 768, 1280 and 1920 px, in both themes and languages. Tables with
a picture or a line of code for each finding: [raw tables](2026-12-26-ui-ux-audit-raw/).

## Short answer

The site is solid and already works for someone who made up their mind: one tap to a form with three fields, from every
page. It loses people in three places:

1. **The form can lose the message.** Reload, a look at another page or the EN/CS switch empties it. Without working
   JavaScript the message is thrown away without a word.
2. **It speaks to engineers.** The person who pays reads "repo", "stack", "MVP" and "part-time B2B" first. What Jan offers comes
   8 phone screens down, after nine more projects.
3. **The CMS says "Updated successfully" while the site is wrong**: replaced pictures, half-written texts, dead links.

The look, the light theme, contrast, keyboard use and page widths are good. Nothing needs a redesign.

## Fix first

| #   | What goes wrong                                                                                                                                                                                                                              | Who is hit                  | Fix                                                                | Findings                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------ | ----------------------------------------- |
| 1   | The unsent message disappears on reload, on another page, on the language switch                                                                                                                                                             | every visitor who hesitates | Keep the draft until it is sent                                    | CONT-02, NAV-01                           |
| 2   | Sent without JavaScript, the message is lost and an empty form comes back                                                                                                                                                                    | few, but they never know    | A form that works without JavaScript                               | CONT-01, CONT-03                          |
| 3   | A pasted text over 5,000 characters is cut, then confirmed as sent                                                                                                                                                                           | rare                        | Say it is too long, cut nothing                                    | CONT-04                                   |
| 4   | A tap on a service opens a form with 11 more questions and 80 choices; Send moves from screen 2 to screen 6                                                                                                                                  | the warmest visitors        | Keep the choice, show one line, ask only company and deadline      | CONT-05, CONT-06, VISIT-01, PAGE-09       |
| 5   | Services start 8 phone screens down and no menu leads there                                                                                                                                                                                  | clients                     | Services and quotes before "More work"                             | HOME-01                                   |
| 6   | Service cards, first line and closing call use engineers' words                                                                                                                                                                              | company owners              | Plain words (drafts below)                                         | HOME-02, WORD-01 to 03, PAGE-07, VISIT-03 |
| 7   | With the CMS down and nothing cached, every page shows "Server Error" twice, an empty button and no address                                                                                                                                  | everyone, rarely            | Last good copy, and an address that always shows                   | FAIL-01, FAIL-02                          |
| 8   | A phone turned sideways with the menu open leaves the page frozen                                                                                                                                                                            | phone visitors              | Close the menu                                                     | NAV-02                                    |
| 9   | A screen reader is told nothing after a page change                                                                                                                                                                                          | blind visitors              | Announce the page                                                  | NAV-03                                    |
| 10  | CMS: a replaced picture stays old or breaks; Publish in Czech also publishes unfinished English; a Czech-only article breaks the English blog and the feed; switching the language loses typing; "Internal Link" in an article leads nowhere | Jan                         | Checks, autosave, a repaired link; a bin for deleted items as well | CMS-01 to CMS-05, CMS-10                  |

Two things for today, outside this branch:

- **`kmkbusiness.cz` is not registered** (.cz registry, 27 December), and the live site shows it as the client's address. Anyone could take it.
- **Send yourself a test message on production.** Discord is the only notice, and if it fails nobody tells you.

## The thirteen areas in one line each

| Area                                                                            | The worst thing                                                                         | What is good                                                      | S1  | S2  |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --- | --- |
| 1 [Home](2026-12-26-ui-ux-audit-raw/01-home.md)                                 | Offer after the archive                                                                 | First sentence, main button always in view                        | 0   | 4   |
| 2 [Case studies](2026-12-26-ui-ux-audit-raw/02-case-studies.md)                 | Intedat and DeepTrace do not say what the product is for                                | Honest "what I would do differently"                              | 0   | 1   |
| 3 [Résumé and CV](2026-12-26-ui-ux-audit-raw/03-resume-cv.md)                   | Spoken languages only in the PDF; bullets out of order for machine readers              | PDF in two taps, facts agree                                      | 0   | 0   |
| 4 [Blog](2026-12-26-ui-ux-audit-raw/04-blog.md)                                 | No author, Czech posts share the English address                                        | Reading comfort, light pages                                      | 0   | 0   |
| 5 [Contact](2026-12-26-ui-ux-audit-raw/05-contact.md)                           | Lost messages                                                                           | Three fields, clear errors, honest sent state                     | 3   | 2   |
| 6 [Landing and CMS pages](2026-12-26-ui-ux-audit-raw/06-landing-and-pages.md)   | Nobody says who is speaking, no figure for price or time                                | Best Czech on the site                                            | 0   | 7   |
| 7 [Getting around](2026-12-26-ui-ux-audit-raw/07-getting-around.md)             | Frozen page after turning the phone                                                     | Back button returns to the pixel                                  | 1   | 2   |
| 8 [When things go wrong](2026-12-26-ui-ux-audit-raw/08-when-things-go-wrong.md) | CMS outage page                                                                         | 404, form errors, old tabs after a deploy                         | 1   | 2   |
| 9 [Elsewhere](2026-12-26-ui-ux-audit-raw/09-elsewhere.md)                       | A holiday photo with a dog as the preview of most pages                                 | Case study previews, language links                               | 0   | 0   |
| 10 [CMS](2026-12-26-ui-ux-audit-raw/10-cms.md)                                  | "Success" while the site is wrong                                                       | Live in 1.5 seconds, works on a phone                             | 6   | 11  |
| 11 [Words](2026-12-26-ui-ux-audit-raw/11-words.md)                              | Words an owner does not know                                                            | 333 ready replacements, no fact changed                           | 0   | 2   |
| 12 [Design system](2026-12-26-ui-ux-audit-raw/12-design-system.md)              | "Sending…" is too pale                                                                  | One set of colours, every contrast passes                         | 0   | 0   |
| 13 [Across everything](2026-12-26-ui-ux-audit-raw/13-across-everything.md)      | Nothing new that stops anyone; the main button loses its box in Windows contrast themes | axe finds nothing in 172 runs, all contrast passes, nothing jumps | 0   | 0   |

Counts are after the independent check. A second agent that did not see the reasons tried to disprove every S1 and S2
([1](2026-12-26-ui-ux-audit-raw/17-check-1.md), [2](2026-12-26-ui-ux-audit-raw/17-check-2.md), [3](2026-12-26-ui-ux-audit-raw/17-check-3.md), [4](2026-12-26-ui-ux-audit-raw/17-check-4.md)). One was wrong as first worded (the session end warns first); about half were less serious than first
written, and those count as S3 here. The same fault found in two areas is counted in both.

## Three passes

- **One of each** ([table](2026-12-26-ui-ux-audit-raw/14-one-of-each.md)): buttons, dates, prices, tags and dialogs are already single. Links to other sites have five looks, "read
  this next" five, the main action three Czech names, long text three styles. One of each is chosen.
- **Less** ([table](2026-12-26-ui-ux-audit-raw/18-less.md)): the same facts come back three to five times. Without the copies the English site is 124 phone screens instead of 148.
- **Fresh eyes** ([notes](2026-12-26-ui-ux-audit-raw/15-fresh-eyes.md)): the Czech owner found 19 words they did not understand; the English client wanted "the same", and nothing told them
  they could have it; the technical lead said "maybe", because of 10 hours a week.

## Six visits, before

Fixed model, no thinking time ([details](2026-12-26-ui-ux-audit-raw/16-six-visits.md)).

| Visit                                   | Taps                                            | Time                              | Result                                                       |
| --------------------------------------- | ----------------------------------------------- | --------------------------------- | ------------------------------------------------------------ |
| Czech owner from search, phone          | 3                                               | 140 s (163 s from a service card) | Sent, over the two minutes; no price, no example like theirs |
| Technical lead                          | 5                                               | 171 s                             | Finds sentences that do not agree                            |
| LinkedIn to a case study                | 1                                               | 20 to 31 s                        | Understands what, not who                                    |
| Recruiter                               | 2                                               | 18 s                              | PDF and situation found; language only in the PDF            |
| Client who wants him                    | 2                                               | 80 s form, 21 s call or e-mail    | Sent; does not learn what happens next                       |
| Jan publishes an article from his phone | see [CMS](2026-12-26-ui-ux-audit-raw/10-cms.md) |                                   | Possible; English about 10 clicks and 3 screens              |

## What you suspected in the code

| Suspicion                                               | Result                                                                                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Tests never look at the light theme and skip five pages | True. The light theme itself is fine                                                                |
| Without JavaScript the form stores nothing              | True, S1                                                                                            |
| `CheckChips` cannot show an error                       | True; the groups go, so the need goes too                                                           |
| CMS down: raw text and an empty button                  | True, S1, rare                                                                                      |
| English left in code on Czech pages                     | True: "by" in the share text, "Software Engineer" in hidden data, the preview bar (only you see it) |
| Diagram works only for one project                      | Mostly false: other names are placed in list order; some lines then run through boxes               |
| Menu assumes a 73 px header                             | Harmless: the site fixes the text size at 16 px, only a forced 200% breaks it                       |
| Article pictures load full size at once                 | False for today's pictures; true for any you upload yourself                                        |
| No page with all projects, feed only in English         | Nobody misses either. Home lists all ten                                                            |

## What only you can give

Each has a recommendation; none stops the repair.

1. **Headline.** "From empty repo to production." / "Od prázdného repa až do produkce." Recommended draft: "From first idea to launch." / "Od nápadu až do provozu."
2. **A starting price and a usual duration** at 10 hours a week, for the Czech landing page.
3. **Seven companies or six?** The résumé lists six.
4. **What uzo.com and upcomers.com are** and what you do there, one sentence each.
5. **DeepTrace**: is the graph force-directed, which server never sees the tokens, who was "the rest of the team"?
6. **Contract questions of a buyer**: who owns the code, who looks after it, what if you are ill, VAT, whether AI is used on client work.
7. **Quotes**: may they be shown in Czech? One sentence from a paying client would help more than any design.
8. **Longer texts in your voice**: drafts come with the build, side by side with today's text.
9. **Intedat pictures, ČSOB "certified", "five months"**: still waiting for your yes from before.
10. **One sentence in code** for the case that the CMS is down and nothing is cached. Recommended: yes, as the only exception.

## Not proven

No real phone, screen reader, recruiting system, LinkedIn crawler or visitor was used. Speed is measured at the end, old
and new build side by side on a quiet machine. Firefox and Safari's engine come with the test package.
