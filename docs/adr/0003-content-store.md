# 0003. Pages read a stored copy of the content

Status: accepted, 2026-12-27.

## Context

Each web kept CMS answers in memory and filled a gap by asking the CMS while a visitor waited. The site therefore depended on the CMS after every save, restart and deploy, and a read that came too early after a save could keep the old text for a day. Files under `/media` and the CV went through the CMS every time.

## Decision

- The web keeps a fixed list of CMS answers (all globals and lists in both languages, `WANTED` in `apps/web/server/utils/store.ts`). Pages read only these. A missing answer is a 503 at once; a visitor never waits for the CMS and nothing a visitor sends adds to the list.
- A document is taken from its list, so a page and the lists never disagree.
- A refresh asks for the site settings first. If that fails, the CMS is down, refuses the key or is empty, and nothing changes. Otherwise it reads the rest, four at a time, and replaces every answer that has the expected shape in one step. A failed one keeps its old value and is named in the log.
- Dates are never compared, so a restored older database wins.
- Refreshes run at the start, 1 and 6 seconds after a save (at the latest 10 seconds after the first of many), every 5 minutes, and every 5 seconds while something is missing. The CMS calls the web before it commits, so the first read can be too early; the second one makes sure. The CMS does not wait for the web. Drafts that save themselves call nobody.
- After each refresh the answers go to one file on `portfolio-content-volume`, written next to it and renamed. All replicas share it. A web reads it before it takes its first request.
- Drafts, documents in the bin and documents without a title in the asked language are never stored. A global that was unpublished keeps the text that was published last, because its page has to exist.
- A preview asks the CMS directly and stores nothing.
- `/media` and the CV come from the uploads volume, mounted read-only.
- Download numbers from outside are asked for once a day after a refresh. The last good one is stored with the content.
- The health check (`/_internal/health`) is green when no answer is missing and the uploads are there. It shows the age of the content but does not judge it: old content is better than no site.
- The CMS judges it. Once a minute, after the messages, it asks every web for this answer and pings Healthchecks only when each one misses nothing and read all of its content in the last 15 minutes ([ADR 0004](0004-contact-delivery.md)). A web that is replaced in a deploy misses a few pings, and the alarm waits for 20 minutes without one.

## Consequences

- The site works without the CMS and its database for as long as it has to, except the contact form and previews.
- A new global or collection has to be added to the lists in `store.ts`. A release that needs an answer nobody has stored yet must reach the CMS once before it turns healthy; until then the old containers stay.
- When the stored form changes, raise `FORMAT`. The web then ignores the old file and reads everything again.
- Lists that somebody empties while the site settings survive are believed, and are right again five minutes after the repair.
- Replicas can differ for a few seconds. The sitemap and the feed stay in browsers for an hour.
- An empty server has no healthy web until the CMS has content and the API-key users.
- A replica that is not running has no address, so nobody asks it. The alarm covers the webs that visitors can reach, not their number.
