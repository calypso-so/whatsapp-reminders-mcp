---
name: remind-me-get-started
description: Start here when the user first connects Remind Me on WhatsApp by Calypso, asks to get started or to set it up, or asks what it can do. Checks whether reminders are ready with reminders-status and offers a first reminder to try. A new user's first reminder is kept at once, with one step left: sending a WhatsApp message that is already written.
---

# Get started with Remind Me on WhatsApp

Remind Me on WhatsApp by Calypso sends the user the reminders they ask for, on their own WhatsApp, at the time they said, in their own time zone. Each reminder arrives with Done and Snooze buttons.

It only messages the user. It does not message anyone else, it does not read WhatsApp chats, and nothing on WhatsApp answers questions.

## First steps

1. Call `reminders-status`. It takes no input and changes nothing.
2. If it returns a `next_step`, say it as written. For a new user it asks for their first reminder: the reminder comes first. When they say what and when, follow the `set-a-reminder` skill. Their reminder is kept at once and one step is left: they send one WhatsApp message that is already written, so the number is known. Nothing connects to their WhatsApp.
3. When the user says a step is done, call `reminders-status` once and say what it returns. Call a tool once per thing the user says, never on a timer. Where a card is drawn (`on_card: true`) the card follows the step by itself.
4. When there is no `next_step`, reminders are ready. Say so in one or two sentences: the last four digits of the number reminders go to (`phone_last4`), the time zone, and how many of this month's reminders are used (`usage`). Then offer a first reminder to try, for example "Remind me tomorrow at 9 to call the dentist."
5. A reminder the user asked for before their number was known is kept, and is set by itself the moment the number is. Do not set it again.
6. To list, change or cancel reminders, follow the `see-or-change-reminders` skill.

## The tools

- `reminders-status` (Reminders status): whether the user's number is known and the time zone is confirmed, which reminder is kept, the time where the user is, and this month's usage.
- `reminders-connect` (Confirm your WhatsApp number): the one WhatsApp message the user sends so reminders know their number.
- `reminders-set-time-zone` (Confirm the time zone): the current time in a zone, and saving the zone once the user says yes.
- `reminders-create` (Set a reminder): a new reminder from a text, a time and an optional repeat. For a new user it is kept until their number is known.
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
- It does not take a phone number in the chat. The number is known from a message the user sends from their own phone.
- It does not answer general questions about the world.
