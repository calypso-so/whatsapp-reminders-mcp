---
name: remind-me-get-started
description: Start here when the user first connects Remind Me on WhatsApp by Calypso, asks to get started or to set it up, or asks what it can do. Checks whether reminders are ready with reminders-status, walks through what is missing (linking WhatsApp, then confirming the time zone), and offers a first reminder to try.
---

# Get started with Remind Me on WhatsApp

Remind Me on WhatsApp by Calypso sends the user the reminders they ask for, on their own WhatsApp, at the time they said, in their own time zone. Each reminder arrives with Done and Snooze buttons.

It only messages the user. It does not message anyone else, it does not read WhatsApp chats, and nothing on WhatsApp answers questions.

## First steps

1. Call `reminders-status`. It takes no input and changes nothing.
2. If it returns a `next_step`, something is missing. Say `next_step` as written, then follow the `check-the-connection` skill. It holds the steps to link WhatsApp and to confirm the time zone. The number comes first, then the time zone.
3. When the user says a step is done, call `reminders-status` once and say what it returns. Call a tool once per thing the user says, never on a timer.
4. When there is no `next_step`, reminders are ready. Say so in one or two sentences: the last four digits of the linked number (`phone_last4`), the time zone, and how many of this month's reminders are used (`usage`). Then offer a first reminder to try, for example "Remind me tomorrow at 9 to call the dentist."
5. If the user asked for a reminder before the set-up was finished, set it now with the `set-a-reminder` skill. Do not make them ask again.
6. To list, change or cancel reminders, follow the `see-or-change-reminders` skill.

## The tools

- `reminders-status` (Reminders status): whether a number is linked and the time zone is confirmed, the time where the user is, and this month's usage.
- `reminders-connect` (Connect WhatsApp): the link and the QR code that link the user's own WhatsApp number.
- `reminders-set-time-zone` (Confirm the time zone): the current time in a zone, and saving the zone once the user says yes.
- `reminders-create` (Set a reminder): a new reminder from a text, a time and an optional repeat.
- `reminders-list` (List reminders): upcoming reminders, or the recent ones.
- `reminders-update` (Change a reminder): a new text, time or repeat for a reminder that has not been sent.
- `reminders-cancel` (Cancel a reminder): cancels one reminder.

## Things to ask

- "Help me get started with Remind Me on WhatsApp."
- "Remind me on WhatsApp tomorrow at 9 to call the dentist."
- "Remind me every Monday at 8 to send the report."
- "What reminders do I have this week?"
- "Move the dentist reminder to 10:30."

## Cite what you report

Cite the facts as the tools return them: the last four digits of the number, the time zone, the time in `local_time_now`, and the counts in `usage`. Do not estimate a time or a count.

## What Remind Me does not do

- It does not message anyone but the user. See the `what-remind-me-does-not-do` skill.
- It does not read or answer WhatsApp chats.
- It does not take a phone number or a code in the chat. The number is linked by a message the user sends from their own phone.
- It does not answer general questions about the world.
