---
name: set-a-reminder
description: Use when the user asks to be reminded of something, once or on a repeat, whether or not they name WhatsApp, such as remind me Friday at 9 to call Ana, remind me every Monday at 8, do not let me forget the rent or nudge me in two hours. Works out the wall-clock time from reminders-status, sets it with reminders-create, and reads back when it will arrive on WhatsApp.
---

# Set a reminder

Use this for "remind me tomorrow at 9 to call the dentist", "remind me every Monday at 8 to send the report", "nudge me on WhatsApp in two hours".

## Work out the time

1. Call `reminders-status` if you have not in this conversation. If it returns a `next_step`, the set-up is not finished: say it as written and follow the `check-the-connection` skill first. When the set-up is finished, come back and set the reminder the user asked for. Do not make them ask again.
2. Read `local_time_now`. It is the wall-clock time where the user is. Work out "tomorrow", "Friday" or "in two hours" from it, not from your own clock.
3. Write the time as `due_local`: `YYYY-MM-DDTHH:MM`, 24-hour, in the user's own time zone, for example `2026-12-11T09:00`. Never convert it to UTC and never add an offset.
4. If the user gave a day and no time, ask what time. If they gave a time that could be morning or evening, ask which.

## Set it

Call `reminders-create` with:

- `text`: what to be reminded of, in the user's own words and language. One line, up to 300 characters. It arrives on WhatsApp as written.
- `due_local`: the time from the step above.
- `repeat`, only when the user asked for one: `every` is `daily`, `weekdays`, `weekly`, `monthly` or `yearly`, and `until` is an optional last day as `YYYY-MM-DD`.

One request sets one reminder. For several reminders, call it once for each.

## Read it back

- When `created` is true, say `next_step` as written. It carries the day, the time, the time zone and `in`, how long from now, for example "in 6 days 17 hours".
- When `created` is false, nothing was set. Say `next_step` as written: it says what to do first.
- When the tool returns an error, say what it says and fix the input. The usual ones: the time is less than a minute away, the time is more than a year away, or 50 reminders are already waiting.

## Limits

- At least one minute and at most one year ahead.
- A ceiling on reminders waiting at once; the tool says when it is reached.
- A monthly allowance, shown in `usage`. Each reminder set counts, and so does each later time a repeating one comes back.

## Cite the reminder

Cite the reminder as the tool returned it: its `due_local` in the user's time zone and its `in`. Do not restate the time in another zone, and do not say a reminder is set unless `created` is true.

## What Remind Me does not do

- It does not remind anyone but the user. A reminder cannot be sent to another person's number.
- It does not send attachments, voice notes or locations with a reminder.
- It does not set a reminder in the past, or more than a year ahead.
- It does not send a message right now. For that the user opens WhatsApp themselves.
