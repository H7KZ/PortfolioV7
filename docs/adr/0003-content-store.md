# 0003. Pages read a stored copy of the content

Status: accepted, 2026-12-27.

## Context

Each web kept CMS answers in memory and filled a gap by asking the CMS while a visitor waited. The site therefore depended on the CMS after every save, restart and deploy, and a read that came too early after a save could keep the old text for a day. Files under `/media` and the CV went through the CMS every time.

## Decision

- The web keeps a fixed list of CMS answers (all globals and lists in both languages, `WANTED` in `apps/web/server/utils/store.ts`). Pages read only these. A missing answer is a 503 at once; a visitor never waits for the CMS and nothing a visitor sends adds to the list.
- A document is taken from its list, so a page and the lists never disagree.
- A refresh asks for the site settings first. If that fails, the CMS is down, refuses the key or is empty, and nothing changes. Otherwise it reads the rest, four at a time, and replaces every answer that has the expected shape in one step. A failed one keeps its old value and is named in the log. A global without the time of a save counts as failed while a saved one is stored; one that was never saved is taken as it is.
- Dates are never compared, so a restored older database wins.
- Refreshes run at the start, 1 and 6 seconds after a save (at the latest 10 seconds after the first of many), every 5 minutes, and sooner while something is missing or not everything was read once since the start: the stored file can be older than the release. A CMS that is gone is asked for one thing every 5 seconds. One that answers is asked for everything again after 5, 10, 20 seconds and so on, up to 5 minutes, because that is work for it. The CMS calls the web before it commits, so the first read can be too early; the second one makes sure. The CMS does not wait for the web. Drafts that save themselves call nobody.
- After each refresh the answers go to one file on `portfolio-content-volume`, written next to it and renamed. All replicas share it. A web reads it before it takes its first request.
- Drafts and documents in the bin are never stored. The CMS asks for the required texts only in the language that is published, so a document that lacks one in the other language is left out of that language and named in the log (`content.untitled`), and so is a row inside a document or a global. A page of one language stays known in the other, because its address there leads home. A global that was unpublished keeps the text that was published last, because its page has to exist. When nothing of it is stored it counts as missing (`content.unpublished_missing`): a draft is not for visitors.
- A preview asks the CMS directly and stores nothing.
- `/media` and the CV come from the uploads volume, mounted read-only.
- Download numbers from outside are asked for once a day after a refresh. The last good one is stored with the content.
- The health check (`/_internal/health`) is green when no answer is missing and the uploads are there. It shows the age of the content and whether the file could be written (`written`) but does not judge them: old content is better than no site.
- A production web without `NUXT_CONTENT_DIR` does not start.
- The CMS judges the rest. Once a minute, after the messages, it asks every web for this answer and pings Healthchecks only when each one misses nothing, read all of its content in the last 15 minutes and could write its file ([ADR 0004](0004-contact-delivery.md)). A web that is replaced in a deploy misses a few pings, and the alarm waits for 20 minutes without one.

## Consequences

- The site works without the CMS and its database for as long as it has to, except the contact form and previews.
- A new global or collection has to be added to the lists in `store.ts`. A release that needs an answer nobody has stored yet must reach the CMS once before it turns healthy; until then the old containers stay.
- When the stored form changes, or pages cannot do without a new field, raise `FORMAT` and give the file a new name. The web then reads everything again, and a rollback still finds the old file. Publish every global before such a release: the text of an unpublished one is only in the old file.
- A new required text in the CMS has to be added to `DOCUMENT_TEXTS` or `ROW_TEXTS` in `apps/web/server/utils/cms.ts`, or it can be printed empty in one language.
- Lists that somebody empties while the site settings survive are believed, and are right again five minutes after the repair.
- Replicas can differ for a few seconds. The sitemap and the feed stay in browsers for an hour.
- An empty server has no healthy web until the CMS has content and the API-key users.
- A replica that is not running has no address, so nobody asks it. The alarm covers the webs that visitors can reach, not their number.
