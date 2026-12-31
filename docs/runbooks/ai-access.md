# AI access to the CMS

Use this to let an AI assistant read and edit content through the [Payload MCP plugin](https://payloadcms.com/docs/plugins/mcp). The CMS answers at `/api/mcp`; [`apps/cms/src/mcp.ts`](../../apps/cms/src/mcp.ts) lists what a key can be given.

- A new key can do nothing until rights are ticked on it. It then acts as the admin who made it.
- No key can delete, bin or unpublish anything, or reach the messages from visitors and the accounts.
- An edit to a published document is live at once. One with unpublished changes, in either language, is refused unless `draft: true` is sent; a person then publishes it in the admin.
- A new document is a draft unless `_status` is `published`.
- Delete the keys of an account before the account itself, otherwise the database refuses.

## Make a key

In the CMS open Settings, AI access keys, Create New. Give it a name, turn on Enable API Key, tick only what the task needs (Find and Update for an edit), save and copy the key. Delete it when the work is done.

## Connect

Cloudflare Access guards the public address of the CMS, so connect through a tunnel. The address of the container changes with every deploy, so open a new one after each:

```bash
ssh -N -L 43100:$(ssh <vps> "docker inspect -f '{{(index .NetworkSettings.Networks \"portfolio-cms-network\").IPAddress}}' portfolio-cms-1"):3000 <vps>
```

Add the server once, for yourself only, and start a new Claude Code session:

```bash
claude mcp add --transport http portfolio-cms http://127.0.0.1:43100/api/mcp --header "Authorization: Bearer <key>"
```

Never commit the key.

## Edit

- Read the document first and send only the fields that change. A list, such as the buttons of a project, is replaced as a whole: send every row with its `id`.
- Set `locale` to `en` or `cs`. Each language is a separate update.
- Check the page in both languages afterwards.
