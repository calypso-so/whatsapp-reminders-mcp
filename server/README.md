# Remind Me on WhatsApp: a WhatsApp reminders MCP server for ChatGPT, Claude and Cursor

Tell your AI "remind me Friday at 9 to call Ana". On Friday at 9, in your time zone, a WhatsApp message arrives on your phone with Done and Snooze buttons. You link your number once by sending one message that is already written, and confirm your time zone. It only messages you, and it is free to start: 10 reminders a month, no card.

Most people do not need this package. Connect your client to the hosted endpoint, sign in with Calypso and press Allow:

```text
https://reminders-mcp.calypso.so/reminders/mcp
```

See [the Remind Me page](https://www.calypso.so/whatsapp-reminders) for how it works and the plans, and the [full readme](https://github.com/calypso-so/whatsapp-reminders-mcp#readme) for what to ask, the seven tools and how each client connects.

## Run it yourself

The same server, on your machine. Node 20 or later.

```bash
npx -y @calypsohq/whatsapp-reminders-mcp-server
```

It listens on `http://localhost:8080/reminders/mcp` over Streamable HTTP. Sign-in with Calypso happens on the hosted endpoint only; a local server takes a Calypso API key that can read and write reminders, sent as a bearer token.

| Env | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | listen port |
| `CALYPSO_API_BASE_URL` | `https://api.calypso.so/v1` | Calypso API |
| `REMINDERS_REQUESTS_PER_MINUTE` | `120` | per-caller request budget |

## Endpoints

| Path | Purpose |
|---|---|
| `POST /reminders/mcp` | Remind Me on WhatsApp: two read-only tools and five that manage your own reminders |
| `GET /healthz` | `{ ok, version }` |

`GET` and `DELETE` on the MCP path answer 405: there are no sessions. Every `POST` builds a fresh server for its caller.

## Tools

`reminders-status`, `reminders-connect`, `reminders-set-time-zone`, `reminders-create`, `reminders-list`, `reminders-update` and `reminders-cancel`. Two scopes: `reminders:read` for the two that look (both marked read-only), `reminders:write` for the five that link your number, confirm your time zone and create, change or cancel a reminder. A reminder's time travels as the wall-clock time you said, never as UTC; the link that connects your WhatsApp is returned as text and as a QR image.

## Commands

```bash
npm ci
npm test          # build + node --test, against a fake of the Calypso API
npm run lint
npm run smoke     # starts the HTTP server locally: health, the sign-in challenge, 405s, and a first minute against the fake
npm start         # node dist/index.js
```

## License

[MIT](LICENSE).
