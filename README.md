<div align="center">

<img src="assets/logo.png" alt="Remind Me on WhatsApp by Calypso: a white rabbit in a hoodie holding a green alarm clock" width="200">

# Remind Me on WhatsApp by Calypso

**WhatsApp reminders for ChatGPT, Claude and Cursor. One MCP server, free to start.**

*Say it once. Get it on WhatsApp.*

[www.calypso.so/whatsapp-reminders](https://www.calypso.so/whatsapp-reminders)

</div>

Tell your AI "remind me Friday at 9 to call Ana". On Friday at 9, in your time zone, a WhatsApp
message arrives on your phone with **Done** and **Snooze** buttons. There is no app to install
and no list to check: the reminder comes to the chat you already open all day.

```text
https://reminders-mcp.calypso.so/reminders/mcp
```

Free to start: 10 reminders a month, no card. [Create your account](https://login.calypso.so/signup?targetAppKey=reminders),
or connect first and sign up on the way in. How it works, the plans and the questions people ask are on
[the Remind Me page](https://www.calypso.so/whatsapp-reminders).

## Set it up in a minute

There are two steps, and your AI walks you through both.

1. **Link your WhatsApp.** Your AI shows a link and a QR code. Tap the link on your phone, or scan
   the code from a laptop. WhatsApp opens with a message already written: press send, then tap
   **Turn on reminders** in the reply. You never type a phone number or a code.
2. **Confirm your time zone.** Your AI shows the time it thinks it is where you are. Say yes, or
   name your city.

After that, just ask.

## What to ask

| You ask | What happens |
|---|---|
| "Remind me tomorrow at 9 to call the dentist." | A reminder is set for 9:00 in your time zone, and read back to you |
| "Remind me every Monday at 8 to send the report." | A repeating reminder: daily, weekdays, weekly, monthly or yearly, with an optional end date |
| "What reminders do I have this week?" | Your upcoming reminders, soonest first, with their local times |
| "Move the dentist one to 10:30." | The reminder changes; anything not mentioned stays as it was |
| "Cancel the report reminder." | It is cancelled and will not arrive |
| "Did I get the one about rent?" | Reminders sent, failed or cancelled in the last 30 days, and whether you tapped Done |
| "I moved to Madrid." | Your time zone changes, and every pending reminder keeps its clock time |

## On WhatsApp

A reminder arrives as one message from one Calypso number, with buttons:

- **Done** marks it done.
- **Snooze 1 hour** and **Tomorrow** send it again later.
- Reply **STOP** to turn every reminder off. Reply **START** to turn them back on.

Nothing on WhatsApp answers questions or chats. It sends the reminders you set, in English,
Spanish (recordatorios por WhatsApp) or Portuguese (lembretes no WhatsApp), and nothing else.

## Connect

Give your client the URL above. It opens Calypso's sign-in; you press Allow. No key to paste.

| Client | How |
|---|---|
| **Claude Code** | `claude mcp add --scope user --transport http remind-me https://reminders-mcp.calypso.so/reminders/mcp`, then in Claude Code run `/mcp`, choose `remind-me` and Authenticate |
| **Claude Desktop, Cursor, and others** | Add a remote (Streamable HTTP) server with the URL; the client finds sign-in on its own |
| **ChatGPT** | Add it as a custom connector with the URL (developer mode) |
| **Any MCP client** | Streamable HTTP + OAuth 2.1 with dynamic registration and PKCE |

Disconnect any time from **API Keys** in Calypso. The connection ends with the key.

## Tools

Two scopes, `reminders:read` and `reminders:write`, and seven tools. Connecting asks for both.

| Tool | What it does |
|---|---|
| `reminders-status` | Whether a WhatsApp number is linked and the time zone is confirmed, the current time where you are, this month's usage, and the next step when something is missing. Read-only |
| `reminders-connect` | The link that opens WhatsApp with the message already written, as text and as a QR code, with how long it is good for |
| `reminders-set-time-zone` | Shows the current time in a zone so you can confirm it, then saves it once you say yes |
| `reminders-create` | Sets a reminder from a text, a wall-clock time and an optional repeat; answers with when it is due and how long from now |
| `reminders-list` | Your upcoming reminders, or the recent ones, with local times and states. Read-only |
| `reminders-update` | Changes the text, time or repeat of a reminder that has not been sent |
| `reminders-cancel` | Cancels a reminder |

One prompt ships with it: `reminders-get-started`. It walks through linking WhatsApp and confirming the time zone, then offers three reminders to try.

## What it does not do

- It does not message anyone but you. There is no tool that takes another person's number.
- It does not read your WhatsApp chats, contacts or groups.
- It does not answer on WhatsApp. Replies there are fixed lines and buttons, never a conversation.
- It does not send attachments, voice notes or location reminders.
- It does not take a phone number or a code in the chat. The number is proved by the message you send.

## Limits

- A reminder is at least one minute and at most one year ahead.
- Its text is one line of up to 300 characters.
- Up to 50 reminders can be waiting at once (200 on Hourly, 500 on Nonstop).
- Free includes 10 reminders a month, with no card. The paid plans are named by how often you are reminded:

  | Plan | A month | Reminders a month |
  |---|---|---|
  | Free | $0 | 10 |
  | Daily | $7.99 | 100, about 3 a day |
  | Hourly | $37.99 | 500, about 16 a day |
  | Nonstop | $97.99 | 1,500, about 50 a day |

- The allowance counts each reminder you set in a calendar month, and each later time a repeating one comes back. `reminders-status` shows how many are used.

## Questions people ask

**Can ChatGPT or Claude remind me of things?** With this server, yes, and on your phone: you say
what and when in the chat, and the reminder arrives on WhatsApp at that time, even when the AI app
is closed.

**Is it a WhatsApp reminder bot?** It does the job of one without the chat. You set reminders from
your AI, one Calypso number sends them, and the only replies are the buttons and STOP or START.

**Do I need WhatsApp Business?** No. It sends to the WhatsApp you already have on your phone.

**Can it remind someone else, or a group?** No. It only messages you.

**Is it free?** 10 reminders a month are free, with no card. Past that, Daily is $7.99 a month for
100, Hourly $37.99 for 500 and Nonstop $97.99 for 1,500.

**What about time zones and clock changes?** A reminder keeps the clock time you said. 9:00 stays
9:00 when the clocks change, and when you travel you tell your AI the new city.

## How it works

```text
your AI client ──POST──▶ reminders-mcp.calypso.so/reminders/mcp        server/  (this repo)
   │                401 + WWW-Authenticate ─▶ /.well-known/oauth-protected-resource/reminders/mcp
   └──OAuth 2.1 (PKCE, dynamic registration)──▶ login.calypso.so/oauth/*     Calypso sign-in
                                                 consent mints a Calypso API key for reminders
server verifies the token, unseals the key ──▶ api.calypso.so/v1/reminders/*   Calypso API
                                                 the API schedules and sends ──▶ your WhatsApp
```

| Rule | What it means |
|---|---|
| **No state** | No database, no sessions. Every `POST` builds a fresh server for its caller |
| **The API decides** | Whose reminders these are, when one is due and whether it may be created are the Calypso API's. This server sends it your wall-clock time and never converts it |
| **Your time, not UTC** | A reminder is stored as the time you said in your zone, so 9:00 stays 9:00 across clock changes |
| **One key per connection** | Allowing access mints a Calypso key that can manage your reminders and nothing else |
| **Short, bound tokens** | ES256 JWT, 15 minutes, audience = this endpoint's URL |
| **Revocation is real** | Disconnect revokes the key. Calls fail within a minute |
| **Fair use** | 120 requests per minute per caller. Over that: `429` with `Retry-After` |

Authentication, the stateless endpoint, the rate limiter and the tool base classes come from
[`@calypsohq/elephant-mcp-server/kit`](https://github.com/calypso-so/elephant-mcp/tree/main/server#kit),
the kit Calypso's MCP servers share. This repo adds the seven tools and their wording.

## Privacy

A reminder's text is personal. It is stored only to send it to you, it is cleared 30 days after
the reminder is sent or cancelled, and it is not used for anything else.

## Run it locally

For working on the server. To use Remind Me on WhatsApp, connect to the hosted endpoint above.

Node 20 or later.

```bash
cd server && npm ci && npm run build && npm start
```

Or run the published package, [`@calypsohq/whatsapp-reminders-mcp-server`](https://www.npmjs.com/package/@calypsohq/whatsapp-reminders-mcp-server), without a checkout:

```bash
npx -y @calypsohq/whatsapp-reminders-mcp-server
```

It listens on `http://localhost:8080/reminders/mcp`. Sign-in with Calypso happens on the hosted
endpoint only; a local server takes a Calypso API key that can read and write reminders, sent as a
bearer token.

| Env | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | Listen port |
| `CALYPSO_API_BASE_URL` | `https://api.calypso.so/v1` | Calypso API |
| `REMINDERS_REQUESTS_PER_MINUTE` | `120` | Per-caller request budget |

Check a change before you send it:

```bash
npm run lint && npm run typecheck && npm test && npm run smoke
```

The tests and the smoke script run against a fake of the Calypso API; they call nothing outside your machine.

| Path | What it is |
|---|---|
| [`server/src/tools/`](server/src/tools/) | One class per tool: its name, its inputs, its hints and the route that answers it |
| [`server/src/api/RemindersApi.ts`](server/src/api/RemindersApi.ts) | Which Calypso API route each request goes to |
| [`server/src/accountStep.ts`](server/src/accountStep.ts) | What to say next when the set-up is not finished |
| [`server/src/refusals.ts`](server/src/refusals.ts) | One plain sentence for each refusal the API can give |
| [`server/src/preset.ts`](server/src/preset.ts) | The endpoint, its scopes, its tools and what every caller is told |
| [`server/src/server.ts`](server/src/server.ts) | Wiring: who may call, the endpoint, the HTTP router |

## License

[MIT](LICENSE).

Remind Me on WhatsApp by Calypso is an independent product. It is not made by, affiliated with or endorsed by WhatsApp or Meta.
