---
name: see-or-change-reminders
description: Use when the user asks what reminders they have, whether one was sent, or wants to move, reword or cancel a reminder. Lists them with reminders-list, changes one with reminders-update and cancels one with reminders-cancel, always by the id the list returned.
---

# See or change reminders

Use this for "what reminders do I have this week", "did I get the one about rent", "move the dentist reminder to 10:30", "cancel the report reminder".

## See them

Call `reminders-list`.

- With no `show`, or `show: "upcoming"`, it returns the reminders still to arrive, soonest first.
- With `show: "recent"`, it returns the ones sent, failed or cancelled in the last 30 days, newest first.

Each reminder has its `id`, `text`, `state`, `due_local` in `time_zone`, `repeat`, and `in` for the ones still to come. `acknowledged` is true when the user tapped Done on WhatsApp. A failed one has `failure_note`, which says why.

For "this week" or "today", list the upcoming ones and keep those whose `due_local` falls in the period, counted from `local_time_now` in the same answer.

When the list is empty, say so and offer to set one.

`summary` says in one sentence how many there are and which is next. With `on_card: true` a card beside the answer lists them by day, with the next one on top. Then say `summary` and stop: do not write the list again as text or as a table. The card's Change and Cancel buttons send the user's request as their next message; treat it like any other request to change or cancel.

## Change one

1. Find the reminder with `reminders-list` and take its `id`. Never guess an id.
2. If more than one reminder could be the one the user means, ask which.
3. Call `reminders-update` with the `id` and only what changes:
   - `text` for new words.
   - `due_local` for a new time, as the user's wall-clock time `YYYY-MM-DDTHH:MM`.
   - `repeat` for a new cycle, or `repeat: null` to make a repeating reminder a one-off.
4. Say what it is now: the text, the new `due_local` and `in`.

## Cancel one

1. Find the reminder with `reminders-list` and take its `id`.
2. If more than one could match, ask which. Cancelling cannot be undone.
3. Call `reminders-cancel` with the `id`.
4. Say which reminder was cancelled, by its text and time. For a repeating reminder, say that every future occurrence is cancelled.

## When it cannot be changed

A reminder that was already sent, is being sent, or failed cannot be changed or cancelled. Say so, and offer to set a new one with the `set-a-reminder` skill.

## Cite the reminders

Cite each reminder by its text and its `due_local` in the user's time zone, as returned. Quote `state` and `acknowledged` as they are: say a reminder was sent only when its state says so.

## What Remind Me does not do

- It does not show reminders older than 30 days.
- It does not bring back a cancelled reminder. The user sets it again.
- It does not show or change another person's reminders.
- It does not read what the user wrote on WhatsApp, only whether they tapped Done.
