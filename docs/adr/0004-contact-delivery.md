# 0004: A contact message is a row that waits until the owner was told

Status: accepted (2026-12)

## Context

A message from a possible client is the most valuable thing the site receives. It passes a browser, the web, the CMS, Postgres and Discord, and each of them can be restarting or down at that moment. It must be stored exactly once, the owner must hear about it, and when that is not possible something outside this server must say so.

## Decision

- **The row is the truth.** The visitor sees "sent" only after the row in `contact-submissions` is committed. Discord plays no part in the answer.
- **Stored once.** `submissionId` is unique. The web makes it from the id of the form and the submitted content, so the same form sent again with the same content is a repeat and answers as success, and the same id with other content is a message of its own.
- **The web waits for the CMS.** When the CMS does not answer or fails, the web repeats the request with the same `submissionId` for about 15 seconds, which covers a short restart of the CMS or the database.
- **The row is also the queue.** `notifiedAt` is empty until Discord accepted the notice. The job `notifyContact` runs every minute, takes the oldest waiting rows, at most ten, and stops at the first failure. The next minute is the retry, for as long as it takes. A crash between the notice and `notifiedAt` sends the notice twice.
- **The notice holds the admin link and nothing the visitor wrote.** Personal data stays in the CMS, where the job `purgeContactSubmissions` deletes it after 12 months.
- **Silence is the alarm.** After a run with no message waiting longer than 15 minutes, and none still stored three days after its 12 months, the job asks every web whether its content is complete and fresh ([ADR 0003](0003-content-store.md)), and then pings Healthchecks. The messages always go first, and a web gets three seconds to answer. Whatever breaks (Discord, the webhook, a job, the CMS, Postgres, a web, the server), the pings stop and Healthchecks writes to the owner.
- **Spam is marked, never dropped.** A filled honeypot sets `possibleSpam`.
- **One place for each key.** The CMS gives its two website accounts the API keys from its environment at every start, so the web and the CMS cannot disagree after a rotation. Any other key of the same two roles ends then.

## Alternatives

- A job per message in Payload's queue: a job cut off by a crash stays marked as running and needs its own repair. A column cannot get stuck.
- Sending the notice while saving: it held a database connection during the call, and a failed call was never repeated.
- An outside queue or mail service: another account and another place with personal data, for one kind of message.

## Consequences

- A production release needs `DISCORD_WEBHOOK_URL` and `CONTACT_PING_URL`; `prepare-release.py` refuses to build one without them. The CMS itself starts without them, because a missing notice must not take the form down.
- There is one CMS. A second one would send notices twice, and each start frees the jobs of the other.
- Not covered: a web that cannot reach a healthy CMS for longer than 15 seconds. The visitor is then told to write an email, and the web logs `contact.refused reason=...`.
