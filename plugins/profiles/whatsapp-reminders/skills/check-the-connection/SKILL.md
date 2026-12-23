---
name: check-the-connection
description: Use when the user asks whether Remind Me on WhatsApp is set up, wants to get reminders on their WhatsApp or move them to another number, needs to confirm or change their time zone, or says reminders stopped arriving. Reads the set-up with reminders-status, shows the WhatsApp message to send with reminders-connect, and confirms the zone with reminders-set-time-zone.
---

# Check the connection

Use this for the set-up: "is this ready", "connect my WhatsApp", "I moved to Madrid", "my reminders stopped arriving". A new user who asks for a reminder does not need it first: follow the `set-a-reminder` skill, which keeps their reminder and returns the one step left.

Nobody connects anything. The user sends one WhatsApp message so reminders know their number, and that is all it is: nothing reads their chats. Say it that way.

## Check it

Call `reminders-status` with no arguments. It reads and changes nothing. It returns:

- `linked` and `phone_last4`: whether the user's WhatsApp number is known, and its last four digits.
- `kept`: a reminder saved for a user whose number or time zone is still missing. It is set the moment that is in place.
- `on_card`: a card beside the answer holds the next step and updates by itself.
- `time_zone`, `time_zone_confirmed`, `suggested_time_zone`: the user's zone, whether they confirmed it, and a suggestion when there is one.
- `local_time_now` and `utc_offset`: the wall-clock time in that zone right now.
- `usage`: reminders created this month, and how many are included.
- `can_create` and `blocked_reason`: whether a reminder can be set now, and why not.
- `next_step`: what to tell the user. It is absent when everything is ready.

Say `next_step` as written. When it is absent, say that reminders are ready.

## The one message

When the number is not known and the user asks to get reminders on their WhatsApp without setting one, call `reminders-connect`.

- With `on_card: true` the card holds the step: its button writes the message and the card updates by itself. Say `next_step` as written and stop.
- Otherwise it returns a picture, `wa_link`, `valid_for_seconds` and `next_step`. Show the picture and the link, and say `next_step` as written.
- On a phone the user taps the link. On a computer they point the phone's camera at the picture. WhatsApp opens with a message already written. The user presses send, then taps the yes button in the reply.
- Pass `language` (`en`, `es` or `pt`) when the user writes in Spanish or Portuguese, so the message and the button are in their language.
- Nothing is typed into the chat. Do not ask for a phone number, and do not ask the user to write the message themselves. If the user offers a number, tell them it is not needed and give them the link.
- Give the link exactly as returned. Do not build or change it.
- When the user says they are done, call `reminders-status` once and say what it returns. Call a tool once per thing the user says, never on a timer.
- If the link ran out, call `reminders-connect` again when the user asks: it returns a link that works.

When a number is already known, `reminders-connect` says so and returns no link. Pass `change_number: true` only when the user asks to move their reminders to a different WhatsApp number.

## Confirm the time zone

A reminder is set only once the time zone is confirmed; until then it is kept. Where a card is drawn (`on_card: true`) the card shows the zone with the time there and the user confirms it with the card's button: do not ask. Elsewhere, a zone's name means little to a person, so confirm it with the time there.

- When `reminders-status` shows a zone or a suggestion, its `next_step` already asks the question, for example "I have you in Bogota (UTC−5), where it is 3:42 pm now. Is that right?"
- When there is no suggestion, ask which city the user is in. Then call `reminders-set-time-zone` with the IANA name for that city (for example `America/Mexico_City`) and `confirmed_by_user: false`. It saves nothing and returns the time there and the question to ask.
- When the user says yes, call `reminders-set-time-zone` with the same zone and `confirmed_by_user: true`. Send true only after the user agreed to the zone shown with its time. When a reminder was kept for them, this sets it, and `next_step` reads it back.
- When the user says no, ask for their city and show the time there again.
- If the user moves later, do the same. Pending reminders keep their clock time, and the tool returns how many moved (`reminders_moved`).

## When reminders stopped arriving

- `blocked_reason: stopped`: the user sent STOP on WhatsApp. Only they can turn reminders back on, by replying START in that WhatsApp chat.
- `blocked_reason: monthly_limit`: this month's reminders are used. The ones already set still arrive.
- `blocked_reason: service_paused` or `reminders_disabled`: reminders are paused on Calypso's side. Say `next_step` as written.

## Cite the set-up

Cite what the tool returned: the last four digits of the number, the zone and the time in `local_time_now`, and the usage counts. Say reminders are ready only when `reminders-status` returns no `next_step`.

## What Remind Me does not do

- It does not take a phone number. The number is known from the message the user sends.
- It does not turn reminders back on after STOP. The user replies START on WhatsApp.
- It does not send reminders to a number that belongs to someone else. The person holding the phone has to send the message and tap the button.
- It does not guess a time zone. The user confirms it.
