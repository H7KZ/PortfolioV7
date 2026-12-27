# One of each

The worst thing: links that leave the site have no common sign. Some show "↗", the big ones ("Visit ohlidame.cz", "Book a 30-min call") show nothing, and the contact rows show the same "→" as links inside the site.
Second: one action has several names. "Hire me", "Start a project" and, in Czech, "Najmout", "Začít projekt" and "Popsat projekt" all open the same form.
Third: the way to the next page after a case study, a blog post and a sub-page is built five different ways.
Buttons, dates, prices, tags and dialogs are already nearly single. The rest is copies in code that look the same to a visitor.

Counts are from 24 addresses at 1280 px: 20 EN routes, one 404 and three Czech pages (`/cs`, `/cs/contact`, `/cs/vyvoj-aplikaci`), in dark, unless a row says otherwise.
Paths are under `apps/web/app`; `case` means `pages/projects/[slug].vue`, `sub-page` means `pages/[slug].vue`, `post` means `pages/blog/[...slug].vue`.

## Coverage

| Page or state                            | Widths, themes, languages                             | What was tried                                                                                                  | Result                                                                    |
| ---------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 24 addresses                             | 1280 dark                                             | Script grouped every visible link, button, heading, card, tag, caption, label, date and arrow by its real style | Tables below                                                              |
| The same                                 | 375 dark                                              | Cards, tags, captions again                                                                                     | Same families, smaller padding. Service cards change radius from 16 to 10 |
| Contact form: error, sending, extra part | 1280, both, EN                                        | Fields, errors, loading                                                                                         | One look, two small differences (family 4)                                |
| Zoom dialog, mobile menu                 | 1280 light, 375 light                                 | Opened                                                                                                          | Two kinds, both needed                                                    |
| Names                                    | all routes EN and CS, header and footer counted apart | Counted words in the page text                                                                                  | Family 17                                                                 |
| Not opened                               |                                                       | Preview button for editors, server error page                                                                   | Read in code only                                                         |

## Findings

| id    | sev | screen and state                                             | what the person sees                                                                                                                                 | why it hurts                                                                                                                             | fix                                                                                                                                                                                                         | effort | evidence                                                                                      | seen    |
| ----- | --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------- | ------- |
| DS-20 | S3  | Contact, 404, case header, closing call, blog share          | External links with no sign, or with "→" that means "next page here" everywhere else                                                                 | A person who taps "LinkedIn" or "Book a 30-min call" lands in another site and another tab without warning. Only screen readers are told | "↗" on every link to another site, "→" only inside the site, nothing on e-mail. `ChannelRow.vue:38`: choose the mark by `external`. `UiButton.vue`: add "↗" when `external`. SPEC 8.2 already asks for this | S      | family 13; `.scratch/uiux/shots/ds/sending-light.jpg` (contact rows), `s4.jpg` (case buttons) | running |
| DS-21 | S3  | Header, hero, résumé, menu, closing call, Czech landing page | Several button names, one page                                                                                                                       | The visitor wonders whether "Hire me" and "Start a project" differ. "Najmout" is not how a Czech button speaks                           | Family 17. Same proposal as WORD-11 and HOME-17                                                                                                                                                             | S      | crawl of all buttons                                                                          | running |
| DS-22 | S3  | End of a case study, post, sub-page                          | Next case study: big box with a large arrow. Related post right above it: box without an arrow or fill. Blog: plain rows. Sub-page: other plain rows | The related post looks like a note, not like a link. The best proof of how Jan works is easy to miss                                     | Family 5: one row for all                                                                                                                                                                                   | M      | `s3.jpg` rows 3 and 4                                                                         | running |
| DS-23 | S4  | Home, résumé, case studies                                   | Green small text is a link in one place ("What I do now") and a heading in another ("Client work", "Next case study", project kicker)                | A person may try to tap a heading. The arrow helps, so it is only polish                                                                 | Group headings and kickers in `mute`, green only for links and live state. `index.vue:136`, `sub-page:43`, `post:131`. In a case study the kicker may keep the project colour                               | S      | `s2.jpg`, family 2                                                                            | running |
| DS-24 | S4  | Mobile menu                                                  | "Start a project" is aligned left, every other wide button is centred                                                                                | Looks like a mistake                                                                                                                     | Remove `justify-start!` in `MobileMenu.vue:99`                                                                                                                                                              | S      | `menu-light-375.jpg`                                                                          | running |
| DS-25 | S4  | Résumé against case study                                    | Numbers sit in boxes with dots on the résumé and stand free and large in case studies                                                                | Two looks for the same thing. The free one is stronger                                                                                   | Family 6                                                                                                                                                                                                    | M      | `s3.jpg` row 5, `s5.jpg` row 1                                                                | running |

## 1. Buttons

| Variant                                                                   | File                                                          | Where                                                              | Times  | Verdict                                                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------- |
| Main, filled, 48 px                                                       | `UiButton.vue:32`                                             | hero, résumé, closing call, sub-pages, case (project colour), form | 32     | **Keep**                                                                                                    |
| Second, outlined, 48 px                                                   | `UiButton.vue:33`                                             | hero, closing call, case, share, statistics switch                 | 35     | **Keep**                                                                                                    |
| Second, small, 32 px with dot                                             | `UiButton.vue:29`                                             | header "Hire me"                                                   | 24     | Keep, the header has no room for 48                                                                         |
| Filled, mono, 28 px, "Play the tour"                                      | `WindowFrame.vue:75`                                          | 2 case studies                                                     | 2      | Merge into `UiButton size="small"`. Low risk, check the window bar height at 320                            |
| Filled, 10 px corners, "Skip to main content"                             | `layouts/default.vue:104`                                     | keyboard only                                                      | 24     | Use radius `sm` like the main button                                                                        |
| Text, mono green, "+ Show details"                                        | `TimelineItem.vue:56`                                         | résumé on phones                                                   | 7      | Keep, same style as the "+ More information" line in the form                                               |
| Text, mono grey, "copy"                                                   | `post:282`                                                    | code windows                                                       | 6      | Keep, it is a tool inside a window                                                                          |
| Icon buttons: theme 32 or 52 px, menu 44 px, close 44 px, zoom mark 36 px | `ThemeToggle.vue:36`, `SiteNav.vue:80`, `ImageZoom.vue:65,35` | header, menu, dialog                                               | 1 each | Give theme, close and zoom one look: `line-strong` border, radius `sm`. The menu button has no border, fine |
| Language switch, mono 13 or sans 14                                       | `SiteNav.vue:58`, `MobileMenu.vue:80`                         | header, menu                                                       | 1 each | Keep both, a phone has room for full names                                                                  |

Keep the two `UiButton` kinds and two sizes. Risk: low.

## 2. Links

| Variant                                            | File                                                                                       | Where                         | Times    | Verdict                                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| In text: `ink`, grey underline 4 px below          | `app.css:607`, `post:200`, `LegalDocument.vue:92`, `NowList.vue:31`                        | texts, now list               | 32       | **Keep** for every link in a sentence or list                                                                      |
| The same in mono 12, `ink-soft`                    | `TimelineItem.vue:48`                                                                      | résumé company                | 5        | Keep, it follows its line                                                                                          |
| Action: mono 13 green, no underline, with an arrow | `EngagementCard.vue:26`, `MoreWorkRow.vue:51`, `index.vue:105`                             | home, services                | 29       | **Keep** for "go there" links                                                                                      |
| Mono 13 green, green underline 3 px below          | `ContactCta.vue:56`, `index.vue:173`                                                       | closing call, recommendations | 40       | Recommendations: change to the action style. Closing call: change to the in-text style                             |
| Mono 13 green, no underline, no arrow              | `LegalDocument.vue:103`                                                                    | e-mail in privacy and terms   | 3        | Merge into in-text. Colour alone marks it now                                                                      |
| Menu: sans 15, underline on hover                  | `UiLink.vue:10`                                                                            | header                        | 72       | **Keep**                                                                                                           |
| Quiet: mono 13 `mute`                              | `SiteFooter.vue:20`, `MobileMenu.vue:107`                                                  | footer, menu e-mail           | 171      | **Keep**                                                                                                           |
| Back: mono 13 `ink-soft` with arrow                | `post:90`, `case:82`                                                                       | posts, case studies           | 12       | Family 14                                                                                                          |
| Page contents: sans 14                             | `TocBox.vue:46`                                                                            | posts, legal                  | 32       | Keep                                                                                                               |
| Whole card or row is the link                      | `ProjectCard.vue:59`, `MoreWorkRow.vue:51`, `blog/index.vue:82`, `post:135`, `sub-page:81` | everywhere                    | 39       | Keep the method. Title underlines on hover in posts and sub-pages, not in project and blog cards: make it the same |
| In the error summary: red underline                | `ContactForm.vue:226`                                                                      | form                          | up to 15 | Keep                                                                                                               |

Hover on in-text links turns the underline green in two files (`NowList.vue:31`, `TimelineItem.vue:48`) and white in three. Keep white. Risk: low, all are class changes.

## 3. Tags, chips, pills

| Variant                             | File                                              | Times                        | Verdict                                                                                                                         |
| ----------------------------------- | ------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Tag, square, mono 13                | `UiTag.vue`                                       | 215                          | **Keep**                                                                                                                        |
| Pill, live, green or project colour | `UiStatus.vue:12`                                 | 7                            | **Keep**                                                                                                                        |
| Pill, neutral grey                  | `UiStatus.vue:12`                                 | 9 on services                | Keep. "From scratch", "Rescue", "Scale" use a status shape with a dot for something that is not a status, but it is the V7 look |
| Pill, neutral, typed by hand        | `LegalDocument.vue:31`, `blog/index.vue:100`      | 2, and 0 (its text is empty) | Use `UiStatus`                                                                                                                  |
| Choice chip, one answer or many     | `ChoiceChips.vue:20`, `contact/CheckChips.vue:17` | contact                      | Same look, class text typed twice. One shared label                                                                             |

To a visitor this family is already single. Risk: low.

## 4. Fields and form errors

| Variant                  | File                         | Difference                               | Verdict                                                                            |
| ------------------------ | ---------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| Text field and long text | `UiField.vue:36`             | error ring inside, "!" at the first line | **Keep**                                                                           |
| Select                   | `contact/SelectField.vue:24` | error ring outside, "!" centred          | Take the ring and the message from `UiField`; move the message to one `FieldError` |
| Date                     | `UiField` with `type="date"` | none                                     | Single                                                                             |

"Optional" is said three ways in one form: "*" on required fields, "optional" at the right of the budget, "(optional)" in "More information". The star is not explained except by "3 required fields". Keep the star and that line, and drop the word "optional" at the budget. Risk: low.

Messages: a field error, a summary box and a failed send all use one red style and "!". Single. The error page is a normal page. Single.

## 5. Cards and rows that lead on

| Variant                      | File                    | Corner, border, fill                       | Times | Verdict                    |
| ---------------------------- | ----------------------- | ------------------------------------------ | ----- | -------------------------- |
| Project card                 | `ProjectCard.vue:27`    | 16, `line`, `surface`                      | 8     | **Keep**                   |
| Service card                 | `EngagementCard.vue:14` | 16, on phones 10                           | 9     | Keep, use 16 at all widths |
| Channel row                  | `ChannelRow.vue:28`     | 10                                         | 9     | **Keep**                   |
| Next case study              | `case:218`              | 16, on phones 10, `line-strong`            | 10    | Merge                      |
| Related post in a case study | `case:208`              | 10, no fill, no arrow                      | 2     | Merge                      |
| Follow rows in a post        | `post:129`              | lines only, no arrow                       | 4     | Merge                      |
| Project rows on a sub-page   | `sub-page:75`           | lines only, no arrow                       | 7     | Merge                      |
| "More work" row              | `MoreWorkRow.vue:28`    | lines, green text and arrow                | 18    | **Keep this one**          |
| Blog card                    | `blog/index.vue:58`     | card on phone and tablet, lines on desktop | 2     | Keep                       |

Keep `MoreWorkRow` for every "read this next" row: it is used most and always shows where it goes. The next case study may keep its box as the end of the page, but with the small arrow. Risk: medium, four pages change a little, so check the layout at 320 and 768.

Plain boxes: closing call, form and window use corner 16; contents, share, statistics and code use 10; the diagram uses 12 and its nodes 8. Rule to write down: 16 for a section, 10 for a box inside a section. Diagram to 16, nodes to 10. The legal summary is the only green box. Fine.

## 6. Numbers

| Variant                            | File                 | Where                       | Verdict                                                                                                                                                                          |
| ---------------------------------- | -------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Large number between lines, no box | `case/ResultRow.vue` | 10 case studies, 30 numbers | **Keep**                                                                                                                                                                         |
| Number in a box with a dot         | `StatTile.vue`       | résumé, 4 numbers           | Replace with `ResultRow`. It draws at most 3 columns, so it needs 4. Two of the four values are not numbers ("TS · Vue · Node", "Available") and are long at 48 px. Risk: medium |

## 7. Headings

| Variant                               | File                                                                       | Where                            | Times    | Verdict                               |
| ------------------------------------- | -------------------------------------------------------------------------- | -------------------------------- | -------- | ------------------------------------- |
| Home title 64                         | `index.vue:66`                                                             | home                             | 2        | Keep                                  |
| Page title 52, green full stop        | six files, see 12-design-system                                            | all other pages                  | 22       | **Keep**, one component               |
| Section: 36 bold, text under it, line | `SectionHeader.vue`                                                        | home, résumé, Czech landing page | 14       | **Keep** for pages made of sections   |
| Section: 22 medium in the left column | `case:33`, `sub-page:70,91`                                                | case studies, sub-pages          | about 50 | **Keep** for reading pages            |
| In text: 22 medium                    | `post:177`, `LegalDocument.vue:78`                                         | posts, legal                     | about 25 | **Keep**                              |
| In text: 25.5 bold                    | `app.css:602`                                                              | /ai-workflow, /cs/vyvoj-aplikaci | 7        | Remove (DS-03)                        |
| A pill as a heading                   | `index.vue:97`, `sub-page:51`                                              | "Right now"                      | 3        | Keep, it is the live sign of the site |
| Small mono label as a heading         | `index.vue:136` green, `resume.vue:95` grey, `AnalyticsOptOut.vue:40` grey | home, résumé, privacy            | 9        | One colour: `mute` (DS-23)            |

The label above the page title is grey on résumé, contact, blog and legal pages, green on sub-pages (`sub-page:43`) and in the project colour on case studies. Make sub-pages grey. The green full stop is missing on both posts, the 404 and the home title, where the last word is green instead. On "This page doesn't exist." the stop is there but white. Make it green. Risk: low.

## 8. Dialogs

| Variant                             | File                | Verdict |
| ----------------------------------- | ------------------- | ------- |
| Zoom, native `<dialog>`             | `ImageZoom.vue:43`  | Keep    |
| Mobile menu, panel under the header | `MobileMenu.vue:60` | Keep    |

Already single for its purpose. The close cross is the same drawing in both, pasted twice.

## 9. Empty states

Already single: an empty part is not shown at all. The one exception is the dashed `ScreenshotPlaceholder.vue`, which no published page shows. See Needs Jan.

## 10. Loading states

Already single: the text on the form button changes to "Sending…". It is too pale (DS-01). There is no sign for loading a page. On a slow line a tap on a project looks dead until the page arrives, but this was not measured here.

## 11. Dates

| Format EN                                           | Format CS                          | Where                   | Verdict                    |
| --------------------------------------------------- | ---------------------------------- | ----------------------- | -------------------------- |
| 1 Nov 2026                                          | 1. 11. 2026                        | blog list, posts, legal | **Keep**, a full date      |
| Aug 2026 – present, · 1 yr 5 mos                    | srpen 2026 – dosud, · 1 rok 5 měs. | résumé, case facts      | **Keep**, a period         |
| 2023–2024, since 2023, Now                          | 2023–2024, od roku 2023, Teď       | cards, rows, kickers    | **Keep**, years are enough |
| Updated December 2026                               | Aktualizováno v prosinci 2026      | résumé, /now            | Keep                       |
| by Dec 2026, Jun to Dec 2026, Jan 2026, 14 Dec 2026 | do prosince 2026                   | notes under numbers     | Keep, part of a sentence   |

Single in every place. Small slip: a period uses "–" with spaces for months and without for years. That is correct typography in both languages. Only the first row is made by code, the others are typed in the CMS.

## 12. Prices

| EN                                 | CS                                             | Where               |
| ---------------------------------- | ---------------------------------------------- | ------------------- |
| Under €2k, €2–5k, €25k+            | Do 50 tis. Kč, 50–125 tis. Kč, Nad 600 tis. Kč | budget in the form  |
| Price set after a free 30-min call | Cenu řeknu po půlhodinovém hovoru zdarma       | three service cards |

Already single in each language. No page shows a real price.

## 13. Arrows and outside marks

| Sign           | Drawn as                                                | File                                                                  | Means now                                                                | Verdict                                            |
| -------------- | ------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------- |
| → small        | SVG                                                     | `ArrowGlyph.vue`                                                      | page on this site, but also LinkedIn, Cal.com and e-mail in contact rows | **Keep**, only for pages on this site              |
| → large, thick | another SVG                                             | `case:222`                                                            | next case study                                                          | Replace with `ArrowGlyph`                          |
| ←              | letter in the CMS text                                  | `case:83`                                                             | back                                                                     | Replace with turned `ArrowGlyph`, as posts do      |
| ←              | `ArrowGlyph` turned                                     | `post:91`                                                             | back                                                                     | **Keep**                                           |
| ↗              | letter in the CMS text, or a CMS checkbox in the footer | `MoreWorkRow.vue`, `index.vue:175`, `SiteFooter.vue:23`               | another site, new tab                                                    | **Keep**, but added by code for every outside link |
| none           |                                                         | `case:89` (Visit ohlidame.cz), `ContactCta.vue:29,51`, `post:115,118` | also another site, new tab                                               | Add ↗ (DS-20)                                      |
| ↓              | letter in the CMS text                                  | résumé button                                                         | file                                                                     | Keep                                               |
| ✓ ! + − ›      | letters                                                 | form, résumé, lists                                                   | done, error, open, close, bullet                                         | Single                                             |

If code adds "↗", remove it from the CMS texts at the same time, or it shows twice. Risk: medium. The three outside buttons in a row on Disenchantment get wider, so check 320.

List bullets are "›" in posts and legal pages, "–" on the résumé, round dots on sub-pages. Keep "›" (DS-05) and use it on the résumé too.

## 14. Back

| Text                         | File           | Where                                  | Verdict                                |
| ---------------------------- | -------------- | -------------------------------------- | -------------------------------------- |
| ← All work / Všechna práce   | `case:81`      | 10 case studies, goes to the home list | Same component as the next row         |
| ← All posts / Všechny články | `post:89`      | 2 posts                                | **Keep** this markup                   |
| Back to home / Zpět na úvod  | `error.vue:47` | errors other than 404, code only       | Keep, it is a way out, not a step back |

To the eye only the arrow drawing differs. Sub-pages, legal pages and the résumé have no back link and do not need one.

## 15. Captions

| Variant                          | File                          | Times | Verdict                                               |
| -------------------------------- | ----------------------------- | ----- | ----------------------------------------------------- |
| Under a screenshot: 14 `mute`    | `case:201`                    | 23    | **Keep**                                              |
| Under the diagram: 16 `ink-soft` | `ArchitectureDiagram.vue:256` | 4     | Keep. It is a paragraph of explanation, not a caption |
| On the portrait: mono box        | `index.vue:83`                | 2     | Keep, V7 character                                    |

## 16. Contact blocks

| Block           | File                             | Shows                                                                | Where          | Verdict                          |
| --------------- | -------------------------------- | -------------------------------------------------------------------- | -------------- | -------------------------------- |
| Closing call    | `ContactCta.vue`                 | form button, call button, e-mail, LinkedIn, call, reply time, status | 19 of 24 pages | **Keep**                         |
| Contact rows    | `ChannelRow` in `contact.vue:39` | e-mail, LinkedIn, call                                               | contact        | **Keep**                         |
| Menu foot       | `MobileMenu.vue:96`              | form button, e-mail                                                  | phones         | Keep                             |
| Suggestion rows | `ChannelRow` in `error.vue:38`   | work, résumé, contact                                                | 404            | Keep                             |
| Footer          | `SiteFooter.vue`                 | GitHub, LinkedIn                                                     | all            | Keep. The only place with GitHub |

In the closing call, "call: 30 min, free" is plain text between two links, right beside the call button. Remove that row: it repeats the button. Reply time is said twice too, in the sentence and in the row. Keep it in the sentence. Risk: low, CMS only.

## 17. Names

Counts: page text only, without header, closing call and footer, 21 addresses EN and 22 CS. "On all pages" means it sits in the header or closing call. The proposals follow the glossary in `11-words.md`, so there is one list.

| Thing                      | EN today                                                     | CS today                                                              | Keep EN                                  | Keep CS                       |
| -------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------- | ---------------------------------------- | ----------------------------- |
| Page about one project     | case study 24                                                | případová studie 24                                                   | case study                               | případová studie              |
| The list of them           | Work, All work, More work, Selected work                     | Práce, Všechna práce, Další práce, Vybraná práce                      | Work                                     | Projekty                      |
| Writing to Jan, big button | Start a project, on all pages with the closing call          | Začít projekt, the same; Popsat projekt 1                             | Start a project                          | Popsat projekt                |
| The same, small            | Hire me, on all pages and résumé                             | Najmout, the same                                                     | Hire me, header only                     | Napsat mi, header only        |
| Title of that page         | Let's work together, Contact in the menu                     | Pojďme spolupracovat, Kontakt                                         | as today                                 | as today                      |
| What is sent               | Project brief, Message, Send brief                           | Zadání projektu, Zpráva, Odeslat zadání                               | message                                  | zpráva                        |
| E-mail                     | email 10                                                     | e-mail 11                                                             | email                                    | e-mail                        |
| Résumé                     | résumé 3, CV 1 (privacy)                                     | životopis 4                                                           | résumé                                   | životopis                     |
| Call                       | 30-min call 4, 30 min free, discovery chat 1, booking a call | 30min hovor, půlhodinový hovor 6, hovor na 30 minut 1, úvodní hovor 1 | 30-min call                              | hovor na 30 minut             |
| How Jan works              | part-time B2B 5, freelance 9, fractional 1, engagement 3     | part-time 6, na IČO 8, částečný úvazek 5, B2B 3, na volné noze 8      | freelance, about 10 hours a week         | na IČO, zhruba 10 hodin týdně |
| Skill                      | fullstack 19, full-stack 4                                   | fullstack, full-stack, 24 together                                    | fullstack                                | fullstack                     |
| From start to finish       | end to end 6, end-to-end 6                                   | not counted                                                           | end to end; end-to-end before a noun     |                               |
| Blog text                  | post 10, Articles 1 (terms)                                  | článek 12                                                             | post                                     | článek                        |
| Technologies               | Stack                                                        | Technologie as the heading, stack in sentences                        | stack                                    | technologie                   |
| Page about today           | Right now, Now, What I do now, What I am working on          | Právě teď, Co teď dělám, Na čem teď pracuju                           | Now for the link, Right now for the pill | Právě teď                     |

Already single: e-mail in both languages, résumé (one CV in the legal text), případová studie, the call button text itself (same words on both places).

Width limit for the header at 360 px: "Hire me" 104 px and "Najmout" 112 px fit. "Napište mi" was measured at 127 px and fits with 8 px left. "Start a project" and "Popsat projekt" are 157 px and push the page 26 px sideways, so the header needs the short name. On the résumé page there is room, so use the big name there.

Czech call button: "Domluvit 30min hovor" to "Domluvit hovor na 30 minut". It is longer, so check the closing call at 320.

## Order of work

1. DS-20 and DS-21: visible to every visitor, small.
2. Family 2 and 7 class changes, DS-23, DS-24.
3. DS-05 with families 7 and 13 (one text style).
4. DS-22, then DS-25.

## Keep

- `UiButton`, `UiTag`, `UiStatus`, `SectionHeader`, `ChannelRow`, `WindowFrame`: used everywhere they should be.
- One date helper, one arrow drawing, one hidden text "opens in a new tab" on every outside link.
- The closing call is the same block on every page that has it.

## Needs Jan

1. **Small header name.** Recommendation: "Hire me" stays in English and "Napsat mi" replaces "Najmout". `01-home.md` proposes "Write to me" instead of "Hire me". Pick one, both fit.
2. **Résumé numbers without boxes (DS-25).** This changes a V7 page you approved. Recommendation: do it only if the résumé is touched anyway.
3. **Screenshot placeholder.** Recommendation: remove it, see 12-design-system.
